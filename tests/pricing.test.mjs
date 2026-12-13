/**
 * 定价决策链的测试。
 *
 * 四种结果（实报 / 覆盖 / 估算 / 缺失）的优先级是核心不变量。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { catalogRates, deepSeekTariff } from '../lib/pricing/catalog.js';
import { findOverride, priceBuckets, resolvePrice } from '../lib/pricing/resolve.js';

/** 构造一个桶记录。 */
const buckets = (input, read, write, output) => ({
  uncachedInputTokens: input,
  cacheReadTokens: read,
  cacheWriteTokens: write,
  outputTokens: output,
});

test('按每百万单价换算四个桶', () => {
  const priced = priceBuckets('USD', { uncachedInputTokens: 2, cacheReadTokens: 0.5, outputTokens: 10 }, buckets(1000000, 1000000, 0, 1000000));
  assert.ok(priced);
  assert.equal(priced.unit, 'USD');
  // 2 + 0.5 + 10 = 12.5
  assert.equal(priced.amount, 12.5);
});

test('有 token 却缺单价时返回 null，不当作免费', () => {
  const priced = priceBuckets('USD', { uncachedInputTokens: 2 }, buckets(1000, 0, 0, 500));
  assert.equal(priced, null);
});

test('缺单价但对应桶为零时可以定价', () => {
  const priced = priceBuckets('USD', { uncachedInputTokens: 2, outputTokens: 10 }, buckets(1000000, 0, 0, 1000000));
  assert.ok(priced);
  assert.equal(priced.amount, 12);
});

test('显式零单价表示免费，仍然可定价', () => {
  const priced = priceBuckets('USD', { uncachedInputTokens: 0, outputTokens: 0 }, buckets(5000, 0, 0, 5000));
  assert.ok(priced);
  assert.equal(priced.amount, 0);
});

test('负数或非有限单价被拒绝', () => {
  assert.equal(priceBuckets('USD', { uncachedInputTokens: -1 }, buckets(1, 0, 0, 0)), null);
  assert.equal(priceBuckets('USD', { uncachedInputTokens: Number.NaN }, buckets(1, 0, 0, 0)), null);
});

test('实报优先于一切', () => {
  const result = resolvePrice({ provider: 'openai', model: 'gpt-6.2-sol' }, buckets(1000000, 0, 0, 0), {
    reported: { unit: 'USD', amount: 99.5 },
    rules: [{ provider: 'openai', model: 'gpt-6.2-sol', unit: 'USD', perMillion: { uncachedInputTokens: 1 } }],
    sourceUnit: 'USD',
  });
  assert.deepEqual(result, { kind: 'actual', unit: 'USD', amount: 99.5 });
});

test('实报金额为零被采信，视为明确报告的零', () => {
  const result = resolvePrice({ provider: 'buddy-switch', model: 'wb-cn:x' }, buckets(100, 0, 0, 10), {
    reported: { unit: 'credit', amount: 0 },
    sourceUnit: 'credit',
  });
  assert.deepEqual(result, { kind: 'actual', unit: 'credit', amount: 0 });
});

test('无实报时用户覆盖生效', () => {
  const result = resolvePrice({ provider: 'my-relay', model: 'gpt-6.2-sol' }, buckets(1000000, 0, 0, 0), {
    rules: [{ provider: 'my-relay', model: 'gpt-6.2-sol', unit: 'CNY', perMillion: { uncachedInputTokens: 3, outputTokens: 12 } }],
    sourceUnit: 'CNY',
  });
  assert.equal(result.kind, 'override');
  assert.equal(result.unit, 'CNY');
  assert.equal(result.amount, 3);
});

test('无实报无覆盖时使用价目表估算', () => {
  // 输入 1M 超过长上下文阈值 272,000，因此按长档计价：输入 4。
  const result = resolvePrice({ provider: 'openai', model: 'gpt-6.2-sol' }, buckets(1000000, 0, 0, 0), {
    sourceUnit: 'USD',
  });
  assert.equal(result.kind, 'estimate');
  assert.equal(result.unit, 'USD');
  assert.equal(result.amount, 4);
});

test('未超过长上下文阈值时使用标准档', () => {
  const result = resolvePrice({ provider: 'openai', model: 'gpt-6.2-sol' }, buckets(1000, 0, 0, 0), { sourceUnit: 'USD' });
  assert.equal(result.kind, 'estimate');
  // 标准档输入单价 2 / 百万。
  assert.equal(result.amount, 0.002);
});

test('目录里没有的模型返回缺失', () => {
  const result = resolvePrice({ provider: 'openai', model: 'unknown-model-xyz' }, buckets(1000, 0, 0, 100), { sourceUnit: 'USD' });
  assert.equal(result.kind, 'missing');
});

test('来源未知时即使目录有价也不估算', () => {
  const result = resolvePrice({ provider: 'some-gateway', model: 'gpt-6.2-sol' }, buckets(1000000, 0, 0, 0), {
    sourceUnit: 'unknown',
  });
  assert.equal(result.kind, 'missing');
  assert.equal(result.unit, 'unknown');
});

test('重复的价格覆盖视为配置错误，回退到价目表', () => {
  const rules = [
    { provider: 'openai', model: 'gpt-6.2-sol', unit: 'USD', perMillion: { uncachedInputTokens: 1 } },
    { provider: 'openai', model: 'gpt-6.2-sol', unit: 'USD', perMillion: { uncachedInputTokens: 9 } },
  ];
  assert.equal(findOverride(rules, 'openai', 'gpt-6.2-sol'), null);
  const result = resolvePrice({ provider: 'openai', model: 'gpt-6.2-sol' }, buckets(1000000, 0, 0, 0), { rules, sourceUnit: 'USD' });
  assert.equal(result.kind, 'estimate');
});

test('路由非法时返回缺失', () => {
  assert.equal(resolvePrice(null, buckets(1, 0, 0, 0), {}).kind, 'missing');
  assert.equal(resolvePrice({ provider: '', model: 'x' }, buckets(1, 0, 0, 0), {}).kind, 'missing');
});

test('长上下文超过阈值时按长档计价', () => {
  // gpt-6.2-sol：标准档 输入 2 / 输出 10；长档 输入 4 / 输出 15。
  // 短请求：1000×2/1e6 + 1e6×10/1e6 = 0.002 + 10 = 10.002
  const short = resolvePrice({ provider: 'openai', model: 'gpt-6.2-sol' }, buckets(1000, 0, 0, 1000000), { sourceUnit: 'USD' });
  assert.equal(short.amount, 10.002);
  // 长请求：300000×4/1e6 + 1e6×15/1e6 = 1.2 + 15 = 16.2
  const long = resolvePrice({ provider: 'openai', model: 'gpt-6.2-sol' }, buckets(300000, 0, 0, 1000000), { sourceUnit: 'USD' });
  assert.equal(long.amount, 16.2);
});

test('DeepSeek 峰谷定价按北京时间判断', () => {
  // 2026-09-15 是周二。北京时间 10:00 为峰时，20:00 为谷时。
  const peak = Date.parse('2026-09-15T10:00:00+08:00');
  const offPeak = Date.parse('2026-09-15T20:00:00+08:00');
  assert.equal(deepSeekTariff('deepseek-v4-flash', peak), deepSeekTariff('deepseek-v4-flash', peak));
  assert.notEqual(deepSeekTariff('deepseek-v4-flash', peak), deepSeekTariff('deepseek-v4-flash', offPeak));
});

test('DeepSeek 周末全为谷时', () => {
  // 2026-09-19 是周六（day=6），10:00 仍属谷时；
  // 2026-09-15 是周二（day=2），10:00 属峰时。两者单价必须不同。
  const saturday = Date.parse('2026-09-19T10:00:00+08:00');
  const weekday = Date.parse('2026-09-15T10:00:00+08:00');
  const weekend = deepSeekTariff('deepseek-v4-flash', saturday);
  const peak = deepSeekTariff('deepseek-v4-flash', weekday);
  assert.notEqual(weekend, peak);
  // 周六应与工作日的谷时（如 20:00）同价。
  const weekdayOffPeak = deepSeekTariff('deepseek-v4-flash', Date.parse('2026-09-15T20:00:00+08:00'));
  assert.deepEqual(weekend, weekdayOffPeak);
});

test('定价生效前的请求不适用该价目表', () => {
  const before = Date.parse('2026-09-01T10:00:00+08:00');
  assert.equal(deepSeekTariff('deepseek-v4-flash', before), null);
});

test('目录里没有的 DeepSeek 模型返回 null', () => {
  const time = Date.parse('2026-09-15T10:00:00+08:00');
  assert.equal(deepSeekTariff('deepseek-unknown', time), null);
});

test('目录返回档位表而非单一单价', () => {
  const entry = catalogRates('openai', 'gpt-6.2-sol', Date.now());
  assert.equal(entry.unit, 'USD');
  assert.ok(entry.standard);
  assert.ok(entry.long);
});
