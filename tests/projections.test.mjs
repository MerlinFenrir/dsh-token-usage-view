/**
 * 统计层的测试：事件折叠、重试去重、窗口裁剪、检查点兼容。
 *
 * 这些不变量决定「用量数字是否可信」，因此逐条断言。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createBillingStats } from '../lib/projections/billing.js';
import { createRouteNames } from '../lib/projections/names.js';
import { createUsageStats, internals } from '../lib/projections/usage.js';

const { makeDayOf, pruneDays } = internals;

/** 构造一个 assistant 结算事件。 */
function settlement({ turn = 0, step = 0, seq = 1, time = 1796491466473, provider = 'openai', model = 'gpt-6.2-sol', usage } = {}) {
  return {
    type: 'assistant/message',
    seq,
    time,
    data: {
      turn,
      step,
      message: { source: { provider, model } },
      usage: usage ?? { inputTokens: 1000, outputTokens: 100 },
    },
  };
}

/** 构造一个 request/header 事件。 */
function header(provider, model) {
  return { type: 'request/header', seq: 0, data: { header: { config: { provider, model } } } };
}

/** 把一串事件喂给一个单元。 */
function feed(unit, events, cut = 0) {
  let state = unit.init(undefined, cut);
  for (const event of events) state = unit.apply(state, event);
  return state;
}

/** 取出三个用量统计单元。 */
function usageUnits(config = {}) {
  return createUsageStats(config, createRouteNames());
}

test('按路由累计把一个请求记到对应路由', () => {
  const [routeUnit] = usageUnits();
  const state = feed(routeUnit, [settlement()]);
  const view = routeUnit.wire.view(state);
  assert.equal(view.routes.length, 1);
  assert.equal(view.routes[0].provider, 'openai');
  assert.equal(view.routes[0].model, 'gpt-6.2-sol');
  assert.equal(view.routes[0].tokens.uncachedInputTokens, 1000);
  assert.equal(view.routes[0].tokens.outputTokens, 100);
});

test('无效重试事件不会分割同一物理请求的重复结算', () => {
  const [routeUnit] = usageUnits();
  // 第一次结算 1000/100，修订后结算 2000/200：结果应是 2000/200。
  const events = [
    settlement({ seq: 1, usage: { inputTokens: 1000, outputTokens: 100 } }),
    { type: 'llm/retry-started', seq: 2, time: 1796491466474 },
    settlement({ seq: 3, usage: { inputTokens: 2000, outputTokens: 200 } }),
  ];
  const state = feed(routeUnit, events);
  const view = routeUnit.wire.view(state);
  assert.equal(view.routes.length, 1);
  assert.equal(view.routes[0].tokens.uncachedInputTokens, 2000);
  assert.equal(view.routes[0].tokens.outputTokens, 200);
});

test('不同轮次累加', () => {
  const [routeUnit] = usageUnits();
  const state = feed(routeUnit, [
    settlement({ turn: 0, step: 0, seq: 1, usage: { inputTokens: 100, outputTokens: 10 } }),
    settlement({ turn: 1, step: 0, seq: 2, usage: { inputTokens: 200, outputTokens: 20 } }),
  ]);
  const view = routeUnit.wire.view(state);
  assert.equal(view.routes[0].tokens.uncachedInputTokens, 300);
  assert.equal(view.routes[0].tokens.outputTokens, 30);
});

test('按日统计把用量记到正确日期', () => {
  const dayUnit = usageUnits({ utcOffsetMinutes: 480 })[1];
  const state = feed(dayUnit, [settlement({ time: Date.parse('2026-09-15T10:00:00+08:00') })]);
  const view = dayUnit.wire.view(state);
  assert.equal(view.days.length, 1);
  assert.equal(view.offsetMinutes, 480);
  assert.equal(view.first, Date.parse('2026-09-15T10:00:00+08:00'));
});

test('不同日期的用量分到不同日键', () => {
  const dayUnit = usageUnits({ utcOffsetMinutes: 480 })[1];
  const state = feed(dayUnit, [
    settlement({ turn: 0, seq: 1, time: Date.parse('2026-09-15T10:00:00+08:00') }),
    settlement({ turn: 1, seq: 2, time: Date.parse('2026-09-16T10:00:00+08:00') }),
  ]);
  const view = dayUnit.wire.view(state);
  assert.equal(view.days.length, 2);
});

test('按日 × 路由统计同时保留日期与路由两个维度', () => {
  const routeDayUnit = usageUnits({ utcOffsetMinutes: 480 })[2];
  const state = feed(routeDayUnit, [
    settlement({ seq: 1, time: Date.parse('2026-09-15T10:00:00+08:00'), provider: 'openai', model: 'gpt-6.2-sol' }),
    settlement({ turn: 1, seq: 2, time: Date.parse('2026-09-15T11:00:00+08:00'), provider: 'buddy-switch', model: 'wb-cn:x' }),
  ]);
  const view = routeDayUnit.wire.view(state);
  assert.equal(view.days.length, 1);
  assert.equal(view.days[0].routes.length, 2);
  assert.equal(Object.keys(view.names).length, 2);
});

test('三个单元的 token 合计彼此相等', () => {
  const units = usageUnits({ utcOffsetMinutes: 480 });
  const [routeUnit, dayUnit, routeDayUnit] = units;
  const events = [
    settlement({ turn: 0, seq: 1, time: Date.parse('2026-09-15T10:00:00+08:00'), usage: { inputTokens: 111, outputTokens: 22, cacheReadTokens: 33, cacheWriteTokens: 44 } }),
    settlement({ turn: 1, seq: 2, time: Date.parse('2026-09-16T10:00:00+08:00'), usage: { inputTokens: 555, outputTokens: 66, cacheReadTokens: 77, cacheWriteTokens: 88 } }),
  ];
  const routeView = routeUnit.wire.view(feed(routeUnit, events));
  const dayView = dayUnit.wire.view(feed(dayUnit, events));
  const routeDayView = routeDayUnit.wire.view(feed(routeDayUnit, events));

  const routeTotal = routeView.routes.reduce((sum, row) => sum + internals.totalOf(row.tokens), 0);
  const dayTotal = dayView.days.reduce((sum, row) => sum + internals.totalOf(row.tokens), 0);
  const routeDayTotal = routeDayView.days.reduce(
    (sum, day) => sum + day.routes.reduce((inner, row) => inner + internals.totalOf(row.tokens), 0),
    0,
  );
  assert.equal(routeTotal, dayTotal);
  assert.equal(routeTotal, routeDayTotal);
});

test('request/header 提供流式事件缺失的路由', () => {
  const [routeUnit] = usageUnits();
  const state = feed(routeUnit, [
    header('openai', 'gpt-6.2-sol'),
    // 这个结算事件不带 source，只能靠 header 的路由。
    { type: 'assistant/message', seq: 1, time: 1796491466473, data: { turn: 0, step: 0, usage: { inputTokens: 500, outputTokens: 50 } } },
  ]);
  const view = routeUnit.wire.view(state);
  assert.equal(view.routes.length, 1);
  assert.equal(view.routes[0].provider, 'openai');
  assert.equal(view.routes[0].tokens.uncachedInputTokens, 500);
});

test('无关事件返回同一状态引用', () => {
  const [routeUnit] = usageUnits();
  const initial = routeUnit.init(undefined, 0);
  const next = routeUnit.apply(initial, { type: 'session/title', seq: 1, data: {} });
  assert.equal(next, initial);
});

test('窗口裁剪只删除越界日键', () => {
  const days = { '100': { a: 1 }, '200': { a: 2 }, '300': { a: 3 } };
  const pruned = pruneDays(days, 300, 100);
  // floor = 300 - 100 + 1 = 201，因此 100 与 200 被删。
  assert.deepEqual(Object.keys(pruned), ['300']);
});

test('窗口内的日键全部保留且返回原引用', () => {
  const days = { '290': { a: 1 }, '300': { a: 3 } };
  const pruned = pruneDays(days, 300, 100);
  assert.equal(pruned, days);
});

test('无当前日时不做裁剪', () => {
  const days = { '1': { a: 1 } };
  assert.equal(pruneDays(days, null, 10), days);
});

test('retentionDays 配置生效', () => {
  const dayUnit = usageUnits({ utcOffsetMinutes: 480, retentionDays: 2 })[1];
  // 三个相隔一天的请求，窗口 2 天只应保留最后两天。
  const state = feed(dayUnit, [
    settlement({ turn: 0, seq: 1, time: Date.parse('2026-09-15T10:00:00+08:00') }),
    settlement({ turn: 1, seq: 2, time: Date.parse('2026-09-16T10:00:00+08:00') }),
    settlement({ turn: 2, seq: 3, time: Date.parse('2026-09-17T10:00:00+08:00') }),
  ]);
  const view = dayUnit.wire.view(state);
  assert.equal(view.days.length, 2);
});

test('默认保留窗口为 3 年', () => {
  assert.equal(internals.ROUTE_DAY_WINDOW_DEFAULT, 1095);
});

test('日索引换算跨时区稳定', () => {
  // 同一时刻在相同时区必须得到相同日索引。
  const at = Date.parse('2026-09-15T10:00:00+08:00');
  assert.equal(makeDayOf(480)(at), makeDayOf(480)(at));
  // 跨日时刻验证时区确实影响结果：北京时间 00:30 是 UTC 前一日 16:30。
  const midnightish = Date.parse('2026-09-15T00:30:00+08:00');
  assert.notEqual(makeDayOf(480)(midnightish), makeDayOf(0)(midnightish));
});

test('检查点携带的 cut 之后的轮次才算本分支用量', () => {
  const [routeUnit] = usageUnits();
  const state = feed(routeUnit, [settlement({ turn: 0, step: 0, seq: 5, usage: { inputTokens: 100, outputTokens: 10 } })], 3);
  // seq 5 >= cut 3，属于本分支。
  const view = routeUnit.wire.view(state);
  assert.equal(view.routes[0].tokens.uncachedInputTokens, 100);
});

test('计费统计对实报金额给出 actual', () => {
  const unit = createBillingStats({});
  const state = feed(unit, [
    settlement({
      provider: 'buddy-switch',
      model: 'wb-cn:deepseek-v4.1-flash',
      usage: { inputTokens: 3065, outputTokens: 148, billing: { amount: 0.25, unit: 'credit', source: 'workbuddy.usage.credit' } },
    }),
  ]);
  const view = unit.wire.view(state);
  const row = view.total.find((entry) => entry.unit === 'credit');
  assert.ok(row);
  assert.equal(row.actual, 0.25);
  assert.equal(row.actualCount, 1);
});

test('计费统计对目录命中给出 estimate', () => {
  const unit = createBillingStats({});
  const state = feed(unit, [
    settlement({ provider: 'openai', model: 'gpt-6.2-sol', usage: { inputTokens: 1000000, outputTokens: 0 } }),
  ]);
  const view = unit.wire.view(state);
  const row = view.total.find((entry) => entry.unit === 'USD');
  assert.ok(row);
  assert.equal(row.estimateCount, 1);
  assert.ok(row.estimate > 0);
});

test('未知来源只记缺失，不产出金额', () => {
  const unit = createBillingStats({});
  const state = feed(unit, [
    settlement({ provider: 'some-custom-gateway', model: 'mystery-model', usage: { inputTokens: 5000, outputTokens: 500 } }),
  ]);
  const view = unit.wire.view(state);
  const moneyRows = view.total.filter((entry) => entry.unit !== 'unknown');
  assert.equal(moneyRows.length, 0, '未知来源不应产出任何金额行');
  const unknownRow = view.total.find((entry) => entry.unit === 'unknown');
  assert.ok(unknownRow);
  assert.equal(unknownRow.missing, 1);
});

test('积分与金额在计费统计里分成两行', () => {
  const unit = createBillingStats({});
  const state = feed(unit, [
    settlement({ turn: 0, seq: 1, provider: 'buddy-switch', model: 'wb-cn:x', usage: { inputTokens: 100, outputTokens: 10, billing: { amount: 3, unit: 'credit' } } }),
    settlement({ turn: 1, seq: 2, provider: 'openai', model: 'gpt-6.2-sol', usage: { inputTokens: 1000, outputTokens: 100 } }),
  ]);
  const view = unit.wire.view(state);
  const units = new Set(view.total.map((entry) => entry.unit));
  assert.ok(units.has('credit'));
  assert.ok(units.has('USD'));
  assert.equal(units.size, 2);
});

test('计费统计按轮次分组', () => {
  const unit = createBillingStats({});
  const state = feed(unit, [
    settlement({ turn: 0, step: 0, seq: 1, usage: { inputTokens: 100, outputTokens: 10 } }),
    settlement({ turn: 1, step: 0, seq: 2, usage: { inputTokens: 200, outputTokens: 20 } }),
  ]);
  const view = unit.wire.view(state);
  assert.deepEqual(Object.keys(view.turns).sort(), ['0', '1']);
});

test('计费统计的 stateVersion 随价格规则变化', () => {
  const plain = createBillingStats({});
  const withRules = createBillingStats({
    billingRules: [{ provider: 'x', model: 'y', unit: 'USD', perMillion: { uncachedInputTokens: 1 } }],
  });
  assert.notEqual(plain.stateVersion, withRules.stateVersion);
});

test('计费统计的 stateVersion 对相同配置稳定', () => {
  const config = { billingRules: [{ provider: 'x', model: 'y', unit: 'USD', perMillion: { uncachedInputTokens: 1 } }] };
  assert.equal(createBillingStats(config).stateVersion, createBillingStats(config).stateVersion);
});

test('来源名缓存在注册表缺失时回退到原始 id', async () => {
  const names = createRouteNames();
  assert.equal(names.providerName('openai'), 'openai');
  assert.equal(names.modelName('openai', 'gpt-6.2-sol'), 'gpt-6.2-sol');
});

test('来源名缓存读取注册表后使用显示名', async () => {
  const names = createRouteNames();
  const llm = {
    listProviders: () => [{ id: 'openai', name: 'OpenAI' }],
    listModels: async () => [{ id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' }],
  };
  const count = await names.resolve(llm);
  assert.equal(count, 1);
  assert.equal(names.providerName('openai'), 'OpenAI');
  assert.equal(names.modelName('openai', 'gpt-6.2-sol'), 'GPT-6.2 Sol');
});

test('来源名缓存对抛错的注册表返回 0 而不抛错', async () => {
  const names = createRouteNames();
  const llm = {
    listProviders: () => {
      throw new Error('boom');
    },
  };
  assert.equal(await names.resolve(llm), 0);
});
