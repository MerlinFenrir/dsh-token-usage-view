/**
 * 定价决策：为一次请求算出金额或积分，并说明这个数字有多可信。
 *
 * 决策顺序（先命中先返回）：
 *
 *   1. 网关实报         → `actual`      网关回执里的真实扣费，唯一的事实。
 *   2. 用户价格覆盖     → `override`    用户在 `config.billingRules` 里声明的单价。
 *   3. 内置价目表       → `estimate`    参考价估算，可能过期。
 *   4. 无法定价         → `missing`     只知道 token，不编造金额。
 *
 * 四种结果都带 `unit` 与 `origin`，界面据此渲染标记。**任何非实报的数字都必须
 * 带标记**，否则用户无法分辨哪些是账单、哪些是猜测。
 *
 * @module dsh-token-usage-view/pricing/resolve
 */

import { LONG_CONTEXT_THRESHOLD, catalogRates } from './catalog.js';

/** 金额单位：三字母大写 ISO 4217 代码。 */
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

/**
 * 把单位值规范化。
 * @param value - 原始值。
 * @returns 规范化后的单位，或 null。
 */
function normalizeUnit(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === 'credit' || trimmed === 'token') return trimmed;
  const upper = trimmed.toUpperCase();
  return CURRENCY_PATTERN.test(upper) ? upper : null;
}

/** token 的四个互斥桶。 */
const PRICE_BUCKETS = ['uncachedInputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens'];

/** 每百万 token 的除数。 */
const MILLION = 1000000;

/**
 * 按单价把四个桶换算成金额。
 *
 * 某个桶有 token 却没有单价时返回 null：缺价不能当作免费，
 * 否则估算会系统性地偏低。
 *
 * @param unit - 金额单位。
 * @param rates - 每百万 token 的单价，可缺某些桶。
 * @param buckets - 四个桶的计数。
 * @returns `{ unit, amount }`，或 null 表示无法定价。
 */
function priceBuckets(unit, rates, buckets) {
  if (!rates || typeof rates !== 'object') return null;
  let amount = 0;
  let priced = false;
  for (const key of PRICE_BUCKETS) {
    const count = buckets[key];
    if (!Number.isFinite(count) || count < 0) return null;
    const rate = Object.hasOwn(rates, key) ? rates[key] : undefined;
    if (rate === undefined) {
      // 有 token 却没有价：这个请求无法完整定价。
      if (count > 0) return null;
      continue;
    }
    if (!Number.isFinite(rate) || rate < 0) return null;
    priced = true;
    amount += (count / MILLION) * rate;
  }
  return priced && Number.isFinite(amount) ? { unit, amount } : null;
}

/**
 * 在用户配置的价格覆盖里查找匹配项。
 *
 * 同一路由出现多条规则视为配置错误，返回 null 由调用方回退到价目表，
 * 而不是取第一条——静默选一条会让用户以为规则没生效。
 *
 * @param rules - `config.billingRules`。
 * @param provider - provider 键。
 * @param model - 模型 id。
 * @returns 匹配的规则，或 null。
 */
function findOverride(rules, provider, model) {
  if (!Array.isArray(rules)) return null;
  let found = null;
  for (const rule of rules) {
    if (rule === null || typeof rule !== 'object') continue;
    if (rule.provider !== provider || rule.model !== model) continue;
    if (found !== null) return null;
    found = rule;
  }
  return found;
}

/**
 * 为一次请求定价。
 *
 * @param route - `{ provider, model }`。
 * @param buckets - 四个 token 桶的计数。
 * @param options - 定价上下文。
 * @param options.time - 事件时间戳，用于峰谷定价。
 * @param options.rules - 用户价格覆盖。
 * @param options.reported - 网关实报 `{ unit, amount }`（若有）。
 * @param options.sourceUnit - 该来源解析出的单位，`unknown` 表示不定价。
 * @returns `{ kind, unit, amount }`，`kind` 为 `actual`/`override`/`estimate`/`missing`。
 */
function resolvePrice(route, buckets, options = {}) {
  const { time, rules = [], reported, sourceUnit } = options;
  const missing = { kind: 'missing', unit: sourceUnit ?? 'unknown', amount: 0 };

  if (route === null || typeof route !== 'object') return missing;
  const { provider, model } = route;
  if (typeof provider !== 'string' || provider === '') return missing;
  if (typeof model !== 'string' || model === '') return missing;

  // 1. 网关实报是唯一事实，其他一切都只是参考。
  if (reported !== null && reported !== undefined && typeof reported === 'object') {
    if (Number.isFinite(reported.amount) && reported.amount >= 0) {
      const unit = normalizeUnit(reported.unit);
      if (unit !== null) return { kind: 'actual', unit, amount: reported.amount };
    }
  }

  // 来源未识别时不估算：只记 token。
  if (sourceUnit === 'unknown') return missing;

  // 2. 用户价格覆盖。
  const override = findOverride(rules, provider, model);
  if (override !== null) {
    const unit = normalizeUnit(override.unit);
    const priced = unit === null ? null : priceBuckets(unit, override.perMillion, buckets);
    if (priced !== null) return { kind: 'override', unit: priced.unit, amount: priced.amount };
  }

  // 3. 内置价目表。
  const entry = catalogRates(provider, model, time);
  if (entry !== null) {
    // 长上下文档位按整个请求的输入总量选择，不是按超出部分。
    const inputTotal = buckets.uncachedInputTokens + buckets.cacheReadTokens + buckets.cacheWriteTokens;
    const rates = entry.long !== undefined && inputTotal > LONG_CONTEXT_THRESHOLD ? entry.long : entry.standard;
    const priced = priceBuckets(entry.unit, rates, buckets);
    if (priced !== null) return { kind: 'estimate', unit: priced.unit, amount: priced.amount };
  }

  // 4. 无法定价：明确返回缺失，而不是零。
  return missing;
}

export { PRICE_BUCKETS, findOverride, priceBuckets, resolvePrice };
