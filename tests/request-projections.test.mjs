import test from 'node:test';
import assert from 'node:assert/strict';
import { createUsageStats } from '../lib/projections/usage.js';
import { createBillingStats } from '../lib/projections/billing.js';
import { createTurnStats, REQUEST_LIMIT } from '../lib/projections/turns.js';
import { createCutStats, KEYS, namespaceOf } from '../lib/projections/requests.js';

const DAY = 86_400_000;
const midnight = Date.parse('2026-12-02T00:00:00+08:00');
const wb = { provider: 'buddy-switch', model: 'wb-cn:deepseek-flash' };
const wbGlobal = { ...wb, model: 'wb-global:deepseek-flash' };
const router = { provider: 'openrouter', model: 'test/model' };
const gpt = { provider: 'openai', model: 'gpt-6.1-sol' };
const unknown = { provider: 'unknown', model: 'unknown' };
const usage = (inputTokens, outputTokens = 0, extra = {}) => ({ inputTokens, outputTokens, ...extra });
const credit = (amount, n) => usage(n, 2, { billing: { amount, unit: 'credit', source: 'workbuddy.usage.credit' } });
const usd = (amount, n) => usage(n, 3, { billing: { amount, unit: 'USD', source: 'openrouter.usage.cost' } });
const buckets = (uncachedInputTokens, outputTokens = 0, cacheReadTokens = 0, cacheWriteTokens = 0) =>
  ({ uncachedInputTokens, outputTokens, cacheReadTokens, cacheWriteTokens });
const ev = (type, data, time = midnight) => ({ type, data, time });
const header = (route, time) => ev('request/header', { header: { config: route, headers: { fixture: 'discard-header-marker' } } }, time);
const message = (turn, step, source, sample, time, stream) => ev('assistant/message', {
  turn, step, message: { source, content: [{ type: 'text', text: 'discard-content-marker' }] }, usage: sample, ...(stream ? { stream } : {}),
}, time);
const chunk = (value, time = midnight) => ({ type: 'chunk', time, chunk: value });
const attempt = (turn, step, stream, time) => ev('assistant/attempt', { turn, step, stream }, time);
const sampleChunk = (value, time) => chunk({ type: 'usage', usage: value }, time);
const finish = reason => chunk({ type: 'finish', reason: { kind: reason } });
const retry = (turn, step, retry, time) => ev('llm/retry-started', { retryId: `${turn}:${step}`, turn, step, retry }, time);
const row = (route, unit, values) => ({ ...route, namespace: namespaceOf(route), unit, actual: 0,
  actualCount: 0, override: 0, overrideCount: 0, estimate: 0, estimateCount: 0, missing: 0, ...values });
const routeRow = (route, tokens, requestCount = 1, tokenCount = requestCount) => ({ ...route, namespace: namespaceOf(route), tokens, requestCount, tokenCount });
const date = time => Math.floor((time + 480 * 60_000) / DAY);
const definitions = config => [...createUsageStats(config), createBillingStats(config), createTurnStats(config), createCutStats()];
const titleRequest = (route = gpt, messageSeqs = [0], titleProvider = 'fixture') => ev('session/title-llm-request', {
  route, messageSeqs, titleProvider, system: 'discard-system-marker', messages: [{ content: 'discard-content-marker' }],
});
const titleResult = (route = gpt, messageSeqs = [0], provider = 'fixture') => ev('session/title', {
  source: { kind: 'provider', provider, model: route }, messageSeqs, title: 'discard-title-marker',
});

function fold(events, { cut = 0, restoreAt, config = {}, session = { id: 'fixture' } } = {}) {
  return Object.fromEntries(definitions({ utcOffsetMinutes: 480, ...config }).map(def => {
    let state = def.init(session, cut);
    for (const [seq, event] of events.entries()) {
      if (restoreAt === seq) state = def.stateSchema.parse(JSON.parse(JSON.stringify(state)));
      state = def.apply(state, { ...event, seq });
    }
    const restored = def.stateSchema.parse(JSON.parse(JSON.stringify(state)));
    assert.doesNotMatch(JSON.stringify(restored), /discard-(?:header|content|title|error|system)-marker/);
    return [def.key, def.wire.viewSchema.parse(def.wire.view(state))];
  }));
}

function assertAligned(values) {
  const detail = values[KEYS.turns];
  const billing = values[KEYS.billing];
  const routes = values[KEYS.route];
  assert.deepEqual(detail.total.billing, billing.total);
  assert.deepEqual(detail.auxiliary.billing, billing.auxiliary);
  for (const [turn, aggregate] of Object.entries(detail.turns)) assert.deepEqual(aggregate.billing, billing.turns[turn]);
  const sum = buckets(0);
  for (const route of routes.routes) for (const field of Object.keys(sum)) sum[field] += route.tokens[field];
  assert.deepEqual(sum, detail.total.tokens);
  assert.equal(routes.routes.reduce((sum, r) => sum + r.requestCount, 0), detail.total.requestCount);
  assert.equal(routes.routes.reduce((sum, r) => sum + r.tokenCount, 0), detail.total.tokenCount);
  for (const key of [KEYS.route, KEYS.day, KEYS.routeDay, KEYS.billing]) assert.equal(values[key].asOfSeq, detail.asOfSeq);
  assert.ok(values[KEYS.cut].asOfSeq >= detail.asOfSeq);
}

test('目录同名模型不使未知网关产生美元费用，保留 Token 及显式计价', () => {
  const relay = { provider: 'some-gateway', model: 'gpt-6.2-sol' };
  const events = [message(1, 0, relay, usage(1_000_000))];
  const values = fold(events);
  assertAligned(values);
  assert.deepEqual(values[KEYS.turns].total.tokens, buckets(1_000_000));
  assert.deepEqual(values[KEYS.billing].total, [row(relay, 'unknown', { missing: 1 })]);
  const configured = fold(events, { config: { sourceUnits: { 'some-gateway': 'USD' } } });
  assertAligned(configured);
  const [estimate] = configured[KEYS.billing].total;
  assert.equal(estimate.unit, 'USD');
  assert.equal(estimate.estimateCount, 1);
  assert.ok(estimate.estimate > 0);
  const priced = fold(events, { config: { billingRules: [
    { ...relay, unit: 'CNY', perMillion: { uncachedInputTokens: 7 } },
  ] } });
  assertAligned(priced);
  assert.deepEqual(priced[KEYS.billing].total, [row(relay, 'CNY', { override: 7, overrideCount: 1 })]);
});

test('精确继承边界切开同轮同一步的替换范围，保留真实重试及日期路由修订', () => {
  const events = [
    ev('turn/start', { turn: 4 }, midnight - 10), ev('step/start', { turn: 4, step: 0 }, midnight - 9),
    header(wb, midnight - 8), attempt(4, 0, [sampleChunk(credit(7, 12))], midnight - 7),
    message(4, 0, wb, credit(2, 15), midnight - 6),
    message(4, 0, wb, credit(.5, 4), midnight - 5),
    retry(99, 0, 1, midnight - 4),
    message(4, 0, router, usd(.125, 10), midnight + 1),
    retry(4, 0, 1, midnight + 2), header(wbGlobal, midnight + 3),
    attempt(4, 0, [sampleChunk(credit(9, 20)), sampleChunk(credit(.25, 6)), finish('error')], midnight + 4),
    message(4, 0, wbGlobal, undefined, midnight + 5), ev('turn/end', { turn: 4 }, midnight + 6),
  ];
  const values = fold(events, { cut: 5 });
  assert.deepEqual(fold(events, { cut: 5, restoreAt: 5 }), values);
  assert.deepEqual(fold(events, { cut: 5, restoreAt: 8 }), values);
  assertAligned(values);
  const detail = values[KEYS.turns];
  assert.equal(detail.inheritedEventCount, 5);
  assert.equal(detail.asOfSeq, events.length - 1);
  assert.equal(detail.total.requestCount, 2);
  assert.deepEqual(detail.total.tokens, buckets(16, 5));
  assert.deepEqual(detail.total.billing, [row(router, 'USD', { actual: .125, actualCount: 1 }), row(wbGlobal, 'credit', { actual: .25, actualCount: 1 })]);
  assert.deepEqual(detail.turns[4].tokens, buckets(31, 7));
  assert.equal(detail.turns[4].inherited, true);
  assert.equal(detail.turns[4].inheritedRequestCount, 1);
  assert.equal(detail.turns[4].ownedRequestCount, 2);
  assert.deepEqual(detail.requests.map(r => [r.eventSeq, r.seq, r.owned, r.provider, r.namespace, r.retry]), [
    [3, 4, false, wb.provider, 'wb-cn', 0], [5, 7, true, router.provider, 'openrouter', null], [10, 11, true, wbGlobal.provider, 'wb-global', 1],
  ]);
  assert.equal(detail.requests[2].anchorSeq, 8);
  assert.equal(detail.requests[2].startedAt, midnight + 2);
  assert.equal(detail.requests[2].endedAt, midnight + 5);
  assert.deepEqual(values[KEYS.day].days, [{ day: date(midnight), tokens: buckets(16, 5), requestCount: 2, tokenCount: 2 }]);
  assert.deepEqual(values[KEYS.route].routes, [routeRow(router, buckets(10, 3)), routeRow(wbGlobal, buckets(6, 2))]);
  assert.deepEqual(values[KEYS.routeDay].days, [{ day: date(midnight), routes: values[KEYS.route].routes }]);
  assert.deepEqual(values[KEYS.billing].days, [{ day: date(midnight), billing: detail.total.billing }]);
  assert.equal(values[KEYS.day].first, midnight - 5);
  assert.equal(values[KEYS.day].last, midnight + 6);
});

test('独立处理四桶计数、实报零、失败结算和路由矛盾', () => {
  const events = [
    header(wb), message(1, 0, wb, credit(4, 10)), message(1, 0, wb, credit(0, 8)),
    message(1, 0, gpt, undefined),
    header(wbGlobal), attempt(1, 1, [sampleChunk(usage(0, 0)), finish('error')]),
    attempt(1, 2, [sampleChunk({ ...usage(0), billing: { amount: 0, unit: 'credit', source: 'workbuddy.usage.credit' } }), finish('aborted')]),
    message(1, 3, gpt, usage(0)),
    header(gpt), attempt(1, 4, [sampleChunk(usage(42, 1)), finish('error')]),
    message(1, 5, router, usage(3, 1), midnight, [sampleChunk(usd(.02, 99))]),
    message(1, 6, router, usd(.5, 7)), message(1, 6, wb, { billing: { amount: 8, unit: 'credit', source: 'workbuddy.usage.credit' } }),
    header(undefined), attempt(1, 7, []),
  ];
  const values = fold(events, { restoreAt: 7 });
  const { total, requests } = values[KEYS.turns];
  assertAligned(values);
  assert.equal(total.requestCount, 8);
  assert.equal(total.tokenCount, 5);
  assert.deepEqual(total.tokens, buckets(53, 4));
  assert.deepEqual(requests[0].billing, [row(wb, 'credit', { actualCount: 1 })]);
  assert.deepEqual(requests[0].tokens, buckets(8, 2));
  assert.equal(requests[0].reason, 'route-correction-without-usage');
  assert.equal(requests[1].status, 'failed');
  assert.equal(requests[1].tokens, null);
  assert.equal(requests[2].status, 'aborted');
  assert.deepEqual(requests[2].tokens, buckets(0));
  assert.deepEqual(requests[2].billing, [row(wbGlobal, 'credit', { actualCount: 1 })]);
  assert.equal(requests[3].status, 'complete');
  assert.deepEqual(requests[3].tokens, buckets(0));
  assert.equal(requests[4].status, 'failed');
  assert.equal(requests[4].billing[0].estimateCount, 1);
  assert.deepEqual(requests[5].tokens, buckets(3, 1));
  assert.deepEqual(requests[5].billing, [row(router, 'USD', { actual: .02, actualCount: 1 })]);
  assert.equal(requests[6].tokens, null);
  assert.deepEqual(requests[6].billing, [row(wb, 'credit', { actual: 8, actualCount: 1 })]);
  assert.equal(requests[6].reason, 'route-correction-without-usage');
  assert.deepEqual(requests[7].billing, [row(unknown, 'unknown', { missing: 1 })]);
  assert.equal(requests[7].tokens, null);
});

test('四级价格按请求计算，未验证实报和未知计数不会产生实际金额', () => {
  const events = [
    message(0, 0, wb, credit(.125, 100)),
    message(0, 1, wb, usage(100, 2, { billing: { amount: 99, unit: 'credit' } })),
    message(0, 2, wbGlobal, usage(50, 10, { billing: { amount: 99, unit: 'USD', source: 'openrouter.usage.cost' } })),
    message(0, 3, gpt, usage(1_000_000)),
    message(0, 4, gpt, usage(0, 0)),
    message(0, 5, gpt, usage(-1, 0)),
    message(0, 6, gpt, usage(3, 1, { cacheReadTokens: null })),
    message(0, 7, { ...wb, model: 'trae-cn:gpt-6.1-sol' }, credit(99, 100)),
  ];
  const config = { billingRules: [{ ...wb, unit: 'credit', perMillion: { uncachedInputTokens: 1000, outputTokens: 0 } }] };
  const values = fold(events, { config });
  assertAligned(values);
  const detail = values[KEYS.turns];
  const wbRow = detail.total.billing.find(r => r.namespace === 'wb-cn');
  assert.deepEqual(wbRow, row(wb, 'credit', { actual: .125, actualCount: 1, override: .1, overrideCount: 1 }));
  assert.deepEqual(detail.requests[2].billing, [row(wbGlobal, 'credit', { missing: 1 })]);
  assert.equal(detail.requests[3].billing[0].estimate, 4); // 请求输入量越过长上下文档位
  assert.equal(detail.requests[4].billing[0].estimateCount, 1);
  assert.equal(detail.requests[5].tokens, null);
  assert.equal(detail.requests[6].tokens, null);
  assert.equal(detail.requests[7].billing[0].actualCount, 0);
  assert.equal(detail.requests[7].billing[0].estimateCount, 0);
  assert.equal(detail.requests[7].namespace, 'trae-cn');
  const withTokenSource = fold([message(0, 0, gpt, usage(1000))], { config: { sourceUnits: { openai: 'token' } } });
  assert.deepEqual(withTokenSource[KEYS.billing].total, [row(gpt, 'token', { missing: 1 })]);
  const zeroOverride = fold([message(0, 0, gpt, usage(1000))], { config: { billingRules: [{ ...gpt, unit: 'USD', perMillion: { uncachedInputTokens: 0 } }] } });
  assert.deepEqual(zeroOverride[KEYS.billing].total, [row(gpt, 'USD', { overrideCount: 1 })]);
});

test('辅助调用按实际结算事件计入，压缩计量和子会话归属保留', () => {
  const events = [
    titleRequest(), titleResult(),
    ev('compaction/start', { compactionId: 'manual', turn: null }),
    ev('compaction/summary', { ...wb, compactionId: 'manual', llmStreamCall: true, usage: credit(.75, 11), shadowedTokenCount: 99999 }),
    ev('compaction/end', { compactionId: 'manual', turn: null }),
    ev('compaction/start', { compactionId: 'auto', turn: 3 }),
    ev('compaction/summary', { ...gpt, compactionId: 'auto', llmStreamCall: true, usage: usage(7, 2, { cacheReadTokens: 10, cacheWriteTokens: 3 }) }),
    ev('compaction/end', { compactionId: 'auto', turn: 3 }),
    ev('compaction/summary', { ...gpt, compactionId: 'remote', usage: usage(1, 1) }),
    ev('compaction/start', { compactionId: 'failed', turn: 3 }),
    ev('compaction/end', { compactionId: 'failed', turn: 3, error: 'discard-error-marker' }),
    ev('compaction/summary', { ...gpt, compactionId: 'unproved', shadowedTokenCount: 9999 }),
    ev('compaction/prune', { shadowedTokenCount: 10000000 }),
    header(gpt), message(3, 0, gpt, usage(100, 4)),
  ];
  const values = fold(events, { restoreAt: 1, session: { id: 'child', origin: 'subagent', parentSession: 'parent' } });
  assert.deepEqual(fold(events, { restoreAt: 6, session: { id: 'child', origin: 'subagent', parentSession: 'parent' } }), values);
  const detail = values[KEYS.turns];
  assertAligned(values);
  assert.equal(detail.origin, 'subagent');
  assert.equal(detail.parentSessionId, 'parent');
  assert.equal(detail.coverage.complete, false);
  assert.equal(detail.coverage.childrenExcluded, true);
  assert.equal(detail.coverage.titleUsageUnavailable, true);
  assert.equal(detail.total.requestCount, 5);
  assert.equal(detail.total.tokenCount, 4);
  assert.deepEqual(detail.total.tokens, buckets(119, 9, 10, 3));
  assert.equal(detail.auxiliary.requestCount, 3);
  assert.deepEqual(detail.auxiliary.tokens, buckets(12, 3));
  assert.equal(detail.turns[3].requestCount, 2);
  assert.deepEqual(detail.turns[3].tokens, buckets(107, 6, 10, 3));
  assert.deepEqual(detail.requests.map(r => [r.purpose, r.turn, r.status, r.anchorSeq, r.eventSeq]), [
    ['title', null, 'complete', 0, 1], ['compaction', null, 'complete', 2, 3],
    ['compaction', 3, 'complete', 5, 6], ['compaction', null, 'complete', null, 8], ['chat', 3, 'complete', null, 14],
  ]);
  assert.equal(detail.requests[3].reason, 'compaction-call-unverified');
  assert.doesNotMatch(JSON.stringify(values), /discard-(?:header|content|title|error|system)-marker/);
  const parent = fold([], { session: { id: 'parent' } })[KEYS.turns];
  assert.deepEqual(parent.total.tokens, buckets(0));
  assert.equal(parent.total.requestCount, 0);
});

test('标题派发、匹配失败、歧义和跨继承边界只提供未结算证据', () => {
  const prefix = [titleRequest(wb, [1, 2])];
  const pending = fold(prefix);
  assert.equal(pending[KEYS.turns].total.requestCount, 0);
  assert.equal(pending[KEYS.turns].coverage.unsettledTitleRequests, 1);
  assert.deepEqual(pending[KEYS.route].routes, []);
  assert.deepEqual(pending[KEYS.billing].total, []);
  const done = fold([...prefix,
    titleResult(wb, [2, 1]), // 输入序号顺序不一致
    titleResult(wbGlobal, [1, 2]),
    titleResult(wb, [1, 2], 'different-title-provider'),
    titleResult(wb, [1, 2]),
    titleResult(wb, [1, 2]), // 重复结果缺少新的派发证据
  ]);
  assertAligned(done);
  assert.equal(done[KEYS.turns].total.requestCount, 1);
  assert.equal(done[KEYS.turns].requests[0].eventSeq, 4);
  assert.equal(done[KEYS.turns].requests[0].anchorSeq, 0);
  assert.equal(done[KEYS.turns].requests[0].tokens, null);
  assert.equal(done[KEYS.turns].coverage.unsettledTitleRequests, 0);
  assert.equal(done[KEYS.turns].asOfSeq, 4);
  assert.equal(done[KEYS.cut].asOfSeq, 5);
  const ambiguous = fold([titleRequest(), titleRequest(), titleResult(), titleResult()]);
  assert.equal(ambiguous[KEYS.turns].total.requestCount, 0);
  assert.equal(ambiguous[KEYS.turns].coverage.unsettledTitleRequests, 2);
  const branch = fold([titleRequest(), titleResult(), titleRequest(), titleResult()], { cut: 1, restoreAt: 1 });
  assert.equal(branch[KEYS.turns].total.requestCount, 1);
  assert.equal(branch[KEYS.turns].requests[0].anchorSeq, 2);
  assert.equal(branch[KEYS.turns].requests[0].eventSeq, 3);
  const overflow = fold([...Array.from({ length: 129 }, (_, i) => titleRequest(gpt, [i])), titleResult(gpt, [1])]);
  assert.equal(overflow[KEYS.turns].total.requestCount, 0);
  assert.equal(overflow[KEYS.turns].coverage.titleRequestTrackingIncomplete, true);
  assert.equal(overflow[KEYS.turns].coverage.unsettledTitleRequests, 128);
});

test('实际重试步进和重复重试记录保留每次物理结算，request/context 提供路由', () => {
  const events = [
    ev('step/start', { turn: 1, step: 0 }), ev('request/context', wb),
    attempt(1, 0, [sampleChunk(credit(1, 3)), finish('error')]),
    retry(1, 0, 1), ev('request/context', wbGlobal),
    attempt(1, 0, [sampleChunk(credit(2, 4)), finish('error')]),
    retry(1, 0, 1), message(1, 0, wbGlobal, credit(3, 5)),
    ev('llm/retry-started', { turn: 1, step: 0 }),
    message(1, 0, wbGlobal, credit(4, 6)),
  ];
  const values = fold(events);
  assertAligned(values);
  const detail = values[KEYS.turns];
  assert.equal(detail.total.requestCount, 2);
  assert.deepEqual(detail.total.tokens, buckets(9, 4));
  assert.deepEqual(detail.requests.map(r => [r.namespace, r.eventSeq, r.seq, r.retry, r.billing[0].actual]), [
    ['wb-cn', 2, 2, 0, 1], ['wb-global', 5, 9, 1, 4],
  ]);
});

test('明细尾部和日窗口有界，早期轮次与全局统计保持完整', () => {
  const events = Array.from({ length: 370 }, (_, turn) => message(turn, 0, gpt, usage(10, 1), midnight + turn * DAY));
  events.push(message(369, 0, gpt, usage(20, 3), midnight));
  const values = fold(events, { restoreAt: 367, config: { retentionDays: 366 } });
  assertAligned(values);
  const detail = values[KEYS.turns];
  assert.equal(detail.total.requestCount, 370);
  assert.equal(detail.total.tokenCount, 370);
  assert.deepEqual(detail.total.tokens, buckets(3710, 372));
  assert.deepEqual(detail.turns[0].tokens, buckets(10, 1));
  assert.equal(detail.requests.length, REQUEST_LIMIT);
  assert.equal(detail.requests[0].eventSeq, 370 - REQUEST_LIMIT);
  assert.equal(detail.requests.at(-1).eventSeq, 369);
  assert.equal(detail.requests.at(-1).seq, 370);
  assert.equal(detail.coverage.truncated, true);
  assert.equal(detail.coverage.requestCount, 370);
  assert.equal(values[KEYS.day].windowDays, 366);
  assert.equal(values[KEYS.day].days.length, 365);
  assert.equal(values[KEYS.day].days[0].day, date(midnight) + 4);
  assert.equal(values[KEYS.billing].days.length, 365);
  assert.equal(values[KEYS.routeDay].days.length, 365);
});

test('检查点版本只受相关配置影响，全切点与大统计的前缀保持一致', () => {
  const versions = config => Object.fromEntries(definitions(config).map(d => [d.key, d.stateVersion]));
  const base = versions({ utcOffsetMinutes: 0 });
  const offset = versions({ utcOffsetMinutes: 480 });
  const retention = versions({ utcOffsetMinutes: 0, retentionDays: 366 });
  const pricing = versions({ utcOffsetMinutes: 0, sourceUnits: { openai: 'token' } });
  for (const key of Object.values(KEYS)) {
    const dateDependent = [KEYS.day, KEYS.routeDay, KEYS.billing].includes(key);
    assert.equal(base[key] !== offset[key], dateDependent);
    assert.equal(base[key] !== retention[key], dateDependent);
    assert.equal(base[key] !== pricing[key], [KEYS.billing, KEYS.turns].includes(key));
  }
  assert.deepEqual(versions({ sourceUnits: { a: 'USD', b: 'CNY' } }), versions({ sourceUnits: { b: 'CNY', a: 'USD' } }));
  for (const unit of definitions({})) {
    const state = unit.apply(unit.init({ id: 'x' }, 0), { ...message(0, 0, gpt, usage(100)), seq: 0 });
    const unrelated = unit.apply(state, { ...ev('session/title', { title: 'manual', source: { kind: 'manual' } }), seq: 1 });
    const view = unit.wire.view(unrelated);
    if (unit.key === KEYS.cut) assert.equal(view.asOfSeq, 1);
    else {
      assert.equal(unrelated, state);
      assert.equal(view.asOfSeq, 0);
    }
  }
});
