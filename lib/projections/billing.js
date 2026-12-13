/**
 * 按物理请求证据计费，依次采用可信实报、配置单价、参考价目表、缺失。
 * 每次结算或修订均直接使用该请求的时间与四桶计数，以便正确应用分时和长上下文价目表。
 * 按来源、完整模型标识、平台与单位分别统计。
 */
import { catalogRates } from '../pricing/catalog.js';
import { findOverride, priceBuckets, resolvePrice } from '../pricing/resolve.js';
import { resolveSourceUnit } from '../pricing/source.js';
import {
  KEYS, REQUEST_FOLD_VERSION, amountOK, countOK, objectOK, routeOK, bucketsFrom, receiptOf, namespaceOf,
  versionOf, schema, initContext, contextOK, advanceRequest, cutOK, cutView,
  offsetOf, retentionOf, makeDayOf, requestDay, pruneDays, maxDayOf,
} from './requests.js';

const unitOK = unit => typeof unit === 'string' && (/^[A-Z]{3}$/.test(unit) || ['credit', 'token', 'unknown'].includes(unit));
const normalizeUnit = unit => {
  const normalized = typeof unit === 'string' ? unit.trim() : '';
  return ['credit', 'token'].includes(normalized) ? normalized : /^[A-Z]{3}$/.test(normalized.toUpperCase()) ? normalized.toUpperCase() : null;
};
const rowOK = row => routeOK(row) && row.namespace === namespaceOf(row) && unitOK(row.unit) &&
  [row.actual, row.override, row.estimate].every(amountOK) &&
  [row.actualCount, row.overrideCount, row.estimateCount, row.missing].every(countOK);
export const rowsOK = rows => Array.isArray(rows) && rows.every(rowOK);
const turnsOK = value => objectOK(value) && Object.entries(value).every(([key, rows]) => /^(0|[1-9]\d*)$/.test(key) && rowsOK(rows));
const daysOK = value => objectOK(value) && Object.entries(value).every(([key, rows]) => Number.isSafeInteger(Number(key)) && rowsOK(rows));

// 计价合同或内置价目表有变化时提高该版本，已有历史计费将重新折叠。
const PRICING_VERSION = 2;

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (objectOK(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
export const fingerprint = value => versionOf(canonical(value));

/** 从插件配置中复制价格配置，保持折叠与 stateVersion 一致。 */
export function pricingConfigOf(config) {
  return canonical({
    billingRules: Array.isArray(config?.billingRules) ? config.billingRules : [],
    sourceUnits: objectOK(config?.sourceUnits) ? config.sourceUnits : {},
  });
}
export const pricingVersionOf = config => versionOf(PRICING_VERSION, pricingConfigOf(config));

/** 实报只来自已验证回执，其余使用本次有证据的计数进行定价。 */
export function chargeFor(fact, config = {}) {
  const route = { provider: fact.provider, model: fact.model, namespace: fact.namespace ?? namespaceOf(fact) };
  if (fact.receipt) return { ...route, kind: 'actual', unit: fact.receipt.unit, amount: fact.receipt.amount };

  const rule = findOverride(config.billingRules, fact.provider, fact.model);
  const ruleUnit = normalizeUnit(rule?.unit);
  const source = resolveSourceUnit(fact.provider, { overrides: config.sourceUnits });
  const unit = source.origin === 'configured' ? source.unit : ruleUnit ?? source.unit;
  const missing = { ...route, kind: 'missing', unit, amount: 0 };
  if (fact.tokens === null || unit === 'unknown' || unit === 'token') return missing;

  if (ruleUnit === unit) {
    const override = priceBuckets(unit, rule.perMillion, fact.tokens);
    if (override) return { ...route, ...override, kind: 'override' };
  }
  const entry = fact.provider === 'buddy-switch' ? null : catalogRates(fact.provider, fact.model, fact.time);
  if (entry?.unit === unit) {
    return { ...route, ...resolvePrice(route, fact.tokens, { time: fact.time, sourceUnit: unit }) };
  }
  return missing;
}

/** 单次原生 usage 的兼容入口，回执验证与计数规范化均使用相同规则。 */
export function classify(route, usage, time, config) {
  const validRoute = routeOK(route) ? route : { provider: 'unknown', model: 'unknown' };
  const { kind, unit, amount } = chargeFor({
    ...validRoute, time, tokens: bucketsFrom(usage), receipt: receiptOf(validRoute, usage),
  }, pricingConfigOf(config));
  return { kind, unit, amount };
}

export function adjustBilling(rows, charge, sign) {
  const index = rows.findIndex(row => row.provider === charge.provider && row.model === charge.model &&
    row.namespace === charge.namespace && row.unit === charge.unit);
  if (index < 0 && sign < 0) return rows;
  const row = index < 0 ? {
    provider: charge.provider, model: charge.model, namespace: charge.namespace, unit: charge.unit,
    actual: 0, override: 0, estimate: 0, actualCount: 0, overrideCount: 0, estimateCount: 0, missing: 0,
  } : { ...rows[index] };
  if (charge.kind === 'missing') row.missing += sign;
  else {
    const countField = `${charge.kind}Count`;
    row[countField] += sign;
    row[charge.kind] = row[countField] === 0 ? 0 : Math.max(0, row[charge.kind] + sign * charge.amount);
  }
  const next = rows.slice();
  if (index < 0) next.push(row);
  else if (row.actualCount + row.overrideCount + row.estimateCount + row.missing === 0) next.splice(index, 1);
  else next[index] = row;
  return next;
}

export function createBillingStats(config) {
  const pricing = pricingConfigOf(config);
  const offsetMinutes = offsetOf(config);
  const windowDays = retentionOf(config);
  const dayOf = makeDayOf(offsetMinutes);
  const stateVersion = versionOf(KEYS.billing, REQUEST_FOLD_VERSION, pricingVersionOf(pricing), offsetMinutes, windowDays, 1);
  const stateOK = value => contextOK(value?.context) && rowsOK(value.total) && rowsOK(value.auxiliary) &&
    turnsOK(value.turns) && daysOK(value.days) && (value.maxDay === null || Number.isSafeInteger(value.maxDay));
  const viewOK = value => cutOK(value) && typeof value.branched === 'boolean' && rowsOK(value.total) &&
    rowsOK(value.auxiliary) && turnsOK(value.turns) && Number.isInteger(value.offsetMinutes) && countOK(value.windowDays) &&
    Array.isArray(value.days) && value.days.every(day => Number.isSafeInteger(day.day) && rowsOK(day.billing));

  function change(state, fact, sign) {
    const charge = chargeFor(fact, pricing);
    const total = fact.owned ? adjustBilling(state.total, charge, sign) : state.total;
    const auxiliary = fact.turn === null ? adjustBilling(state.auxiliary, charge, sign) : state.auxiliary;
    let turns = state.turns;
    if (fact.turn !== null) {
      const rows = adjustBilling(turns[fact.turn] ?? [], charge, sign);
      turns = { ...turns, [fact.turn]: rows };
      if (rows.length === 0) delete turns[fact.turn];
    }
    let { days, maxDay } = state;
    const day = fact.owned ? requestDay(fact, dayOf) : null;
    if (day !== null) {
      const rows = adjustBilling(days[day] ?? [], charge, sign);
      days = { ...days, [day]: rows };
      if (rows.length === 0) delete days[day];
      maxDay = maxDayOf(maxDay, day);
      days = pruneDays(days, maxDay, windowDays);
    }
    return { ...state, total, auxiliary, turns, days, maxDay };
  }

  return {
    key: KEYS.billing, stateVersion,
    stateSchema: schema(`${KEYS.billing} state`, stateOK),
    init(header, cut) {
      return { context: initContext(header, cut), total: [], auxiliary: [], turns: {}, days: {}, maxDay: null };
    },
    apply(state, event) {
      const { context, sample, previous } = advanceRequest(state.context, event);
      if (context === state.context) return state;
      let next = { ...state, context };
      if (!sample) return next;
      if (previous) next = change(next, previous, -1);
      return change(next, sample, 1);
    },
    wire: {
      viewSchema: schema(`${KEYS.billing} view`, viewOK),
      view: state => ({
        ...cutView(state.context), branched: state.context.cut > 0,
        offsetMinutes, windowDays,
        total: state.total, turns: state.turns, auxiliary: state.auxiliary,
        days: Object.entries(state.days).map(([day, billing]) => ({ day: Number(day), billing })).sort((a, b) => a.day - b.day),
      }),
    },
  };
}
