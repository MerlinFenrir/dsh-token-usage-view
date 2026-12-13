/**
 * 会话自有用量的路由、日期和日 × 路由统计。
 * 宿主原有 tokenUsage 保留其逻辑轮次统计。本模块按物理请求证据计入自有调用，
 * 包括有独立计量的压缩调用、重试尝试及继承边界后的结算。
 */
import {
  KEYS, REQUEST_FOLD_VERSION, DAY_MS, DAY_WINDOW_DEFAULT, BUCKET_FIELDS,
  countOK, objectOK, isBuckets, zeroBuckets, bucketsFrom, usageOf, namespaceOf,
  SPAN_EVENTS, eventTime, makeDayOf, offsetOf, retentionOf, versionOf, schema,
  initContext, advanceRequest, contextOK, cutView, cutOK, pruneDays, maxDayOf, requestDay,
} from './requests.js';

const UNKNOWN_ROUTE = 'unknown';
const ROUTE_DAY_WINDOW_DEFAULT = DAY_WINDOW_DEFAULT;
const totalOf = buckets => BUCKET_FIELDS.reduce((sum, field) => sum + buckets[field], 0);
const equalBuckets = (left, right) => BUCKET_FIELDS.every(field => left[field] === right[field]);
const isEmptyBuckets = buckets => BUCKET_FIELDS.every(field => buckets[field] === 0);
const routeKeyOf = route => JSON.stringify([route?.provider ?? UNKNOWN_ROUTE, route?.model ?? UNKNOWN_ROUTE]);
const routeOf = key => {
  const [provider, model] = JSON.parse(key);
  return { provider, model };
};
const emptyCounts = () => ({ tokens: zeroBuckets(), requestCount: 0, tokenCount: 0 });
const countsOK = value => objectOK(value) && isBuckets(value.tokens) && countOK(value.requestCount) &&
  countOK(value.tokenCount) && value.tokenCount <= value.requestCount;
function routeKeyOK(key) {
  try {
    const pair = JSON.parse(key);
    return Array.isArray(pair) && pair.length === 2 && pair.every(id => typeof id === 'string' && !!id);
  } catch {
    return false;
  }
}
const isRouteMap = value => objectOK(value) && Object.entries(value).every(([key, counts]) => routeKeyOK(key) && countsOK(counts));
const isDayMap = (value, valid) => objectOK(value) && Object.entries(value).every(([key, counts]) => Number.isSafeInteger(Number(key)) && valid(counts));
const isRouteRow = value => typeof value?.provider === 'string' && typeof value.model === 'string' &&
  value.namespace === namespaceOf(value) && countsOK(value);
const isNameTable = value => objectOK(value) && Object.values(value).every(entry => typeof entry?.providerName === 'string' && typeof entry.modelName === 'string');
const dayStateOK = value => contextOK(value?.context) && (value.maxDay === null || Number.isSafeInteger(value.maxDay));
const dayViewOK = value => cutOK(value) && Number.isInteger(value.offsetMinutes) && countOK(value.windowDays) &&
  value.windowDays > 0 && Array.isArray(value.days);
const ROUTE_STATE = schema(`${KEYS.route} state`, value => contextOK(value?.context) && isRouteMap(value.totals));
const DAY_STATE = schema(`${KEYS.day} state`, value => dayStateOK(value) && isDayMap(value.days, countsOK) &&
  (value.first === null || countOK(value.first)) && (value.lastTime === null || countOK(value.lastTime)));
const ROUTE_DAY_STATE = schema(`${KEYS.routeDay} state`, value => dayStateOK(value) && isDayMap(value.days, isRouteMap));
const ROUTE_VIEW = schema(`${KEYS.route} view`, value => cutOK(value) && isNameTable(value.names) && Array.isArray(value.routes) && value.routes.every(isRouteRow));
const DAY_VIEW = schema(`${KEYS.day} view`, value => dayViewOK(value) && value.days.every(day => Number.isSafeInteger(day?.day) && countsOK(day)));
const ROUTE_DAY_VIEW = schema(`${KEYS.routeDay} view`, value => dayViewOK(value) && isNameTable(value.names) &&
  value.days.every(day => Number.isSafeInteger(day?.day) && Array.isArray(day.routes) && day.routes.every(isRouteRow)));

/** 所有用量维度共用一次结算的替换与所有权规则。 */
function advanceUsage(state, event, dayOf) {
  const { context, sample, previous } = advanceRequest(state.context, event);
  const next = context === state.context ? state : { ...state, context };
  if (!sample?.owned) return { state: next, sample: null, previous: null };
  const itemOf = fact => ({ routeKey: routeKeyOf(fact), day: dayOf ? requestDay(fact, dayOf) : null, tokens: fact.tokens });
  return { state: next, sample: itemOf(sample), previous: previous?.owned ? itemOf(previous) : null };
}

// 请求数与有效计量数也参与减旧加新，显式零与缺失使用量因此在统计上可区分。
function adjust(map, key, item, sign) {
  if (key === null || !item) return map;
  const current = map[key];
  if (sign < 0 && current === undefined) return map; // 旧日期可能已被窗口裁剪。
  const counts = current ?? emptyCounts();
  const next = { ...map };
  const requestCount = counts.requestCount + sign;
  if (requestCount === 0) {
    delete next[key];
    return next;
  }
  const tokens = { ...counts.tokens };
  if (item.tokens !== null) {
    for (const field of BUCKET_FIELDS) tokens[field] = Math.max(0, tokens[field] + sign * item.tokens[field]);
  }
  next[key] = { tokens, requestCount, tokenCount: counts.tokenCount + (item.tokens === null ? 0 : sign) };
  return next;
}

function applySample(map, advanced, keyOf) {
  const { previous, sample } = advanced;
  let next = map;
  if (previous) next = adjust(next, keyOf(previous), previous, -1);
  return adjust(next, keyOf(sample), sample, 1);
}

function applySampleByDay(days, advanced) {
  function change(current, item, sign) {
    if (!item || item.day === null) return current;
    const before = current[item.day] ?? {};
    const after = adjust(before, item.routeKey, item, sign);
    if (before === after) return current;
    const next = { ...current };
    if (Object.keys(after).length === 0) delete next[item.day];
    else next[item.day] = after;
    return next;
  }
  return change(change(days, advanced.previous, -1), advanced.sample, 1);
}

export function createUsageStats(config, names) {
  const offsetMinutes = offsetOf(config);
  const windowDays = retentionOf(config);
  const dayOf = makeDayOf(offsetMinutes);
  const dayMeta = state => ({ ...cutView(state.context), offsetMinutes, windowDays });
  const initDays = (header, cut) => ({ context: initContext(header, cut), days: {}, maxDay: null });

  function nameTable(keys) {
    return Object.fromEntries(Array.from(keys, key => {
      const { provider, model } = routeOf(key);
      return [`${provider}/${model}`, {
        providerName: names?.providerName(provider) ?? provider,
        modelName: names?.modelName(provider, model) ?? model,
      }];
    }));
  }
  function routeRows(totals) {
    return Object.entries(totals).map(([key, counts]) => {
      const route = routeOf(key);
      return { ...route, namespace: namespaceOf(route), ...counts };
    }).sort((a, b) => totalOf(b.tokens) - totalOf(a.tokens) || a.model.localeCompare(b.model) || a.provider.localeCompare(b.provider));
  }
  const dayRows = (days, toEntry) => Object.entries(days).map(([key, value]) => ({ day: Number(key), ...toEntry(value) })).sort((a, b) => a.day - b.day);

  const routeTotals = {
    key: KEYS.route,
    stateVersion: versionOf(KEYS.route, REQUEST_FOLD_VERSION, 1),
    stateSchema: ROUTE_STATE,
    init: (header, cut) => ({ context: initContext(header, cut), totals: {} }),
    apply(state, event) {
      const advanced = advanceUsage(state, event, null);
      if (!advanced.sample) return advanced.state;
      return { ...advanced.state, totals: applySample(advanced.state.totals, advanced, item => item.routeKey) };
    },
    wire: {
      viewSchema: ROUTE_VIEW,
      view: state => ({ ...cutView(state.context), names: nameTable(Object.keys(state.totals)), routes: routeRows(state.totals) }),
    },
  };

  const dayTotals = {
    key: KEYS.day,
    // 调整时区或窗口时重新读取日志。窗口扩大后可恢复曾被裁剪的日期。
    stateVersion: versionOf(KEYS.day, REQUEST_FOLD_VERSION, 1, offsetMinutes, windowDays),
    stateSchema: DAY_STATE,
    init: (header, cut) => ({ ...initDays(header, cut), first: null, lastTime: null }),
    apply(state, event) {
      const advanced = advanceUsage(state, event, dayOf);
      let next = advanced.state;
      const time = eventTime(event);
      if (event?.seq >= state.context.cut && time !== null && (SPAN_EVENTS.has(event.type) || advanced.sample)) {
        next = {
          ...next,
          first: next.first === null ? time : Math.min(next.first, time),
          lastTime: next.lastTime === null ? time : Math.max(next.lastTime, time),
        };
      }
      if (!advanced.sample) return next;
      const maxDay = maxDayOf(next.maxDay, advanced.sample.day);
      const days = applySample(next.days, advanced, item => item.day === null ? null : String(item.day));
      return { ...next, maxDay, days: pruneDays(days, maxDay, windowDays) };
    },
    wire: {
      viewSchema: DAY_VIEW,
      view: state => ({ ...dayMeta(state), days: dayRows(state.days, counts => counts), first: state.first, last: state.lastTime }),
    },
  };

  const routeDayTotals = {
    key: KEYS.routeDay,
    stateVersion: versionOf(KEYS.routeDay, REQUEST_FOLD_VERSION, 1, offsetMinutes, windowDays),
    stateSchema: ROUTE_DAY_STATE,
    init: initDays,
    apply(state, event) {
      const advanced = advanceUsage(state, event, dayOf);
      if (!advanced.sample) return advanced.state;
      const maxDay = maxDayOf(advanced.state.maxDay, advanced.sample.day);
      return { ...advanced.state, maxDay, days: pruneDays(applySampleByDay(advanced.state.days, advanced), maxDay, windowDays) };
    },
    wire: {
      viewSchema: ROUTE_DAY_VIEW,
      view: state => ({
        ...dayMeta(state),
        names: nameTable(new Set(Object.values(state.days).flatMap(Object.keys))),
        days: dayRows(state.days, routes => ({ routes: routeRows(routes) })),
      }),
    },
  };
  return [routeTotals, dayTotals, routeDayTotals];
}

/** 供纯统计测试使用。 */
export const internals = {
  BUCKET_FIELDS, UNKNOWN_ROUTE, DAY_MS, DAY_WINDOW_DEFAULT, ROUTE_DAY_WINDOW_DEFAULT, advanceUsage, bucketsFrom,
  equalBuckets, eventTime, isEmptyBuckets, makeDayOf, pruneDays, routeKeyOf, totalOf, usageOf, zeroBuckets,
  ROUTE_STATE, DAY_STATE, ROUTE_DAY_STATE, ROUTE_VIEW, DAY_VIEW, ROUTE_DAY_VIEW,
};
