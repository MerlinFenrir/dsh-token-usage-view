// 使用真实 Host 统计注册表测试回放，不打开线上 profile 或用户会话。
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import * as plugin from '../lib/index.js';
import { KEYS } from '../lib/projections/requests.js';

const root = process.env.DSH_BILLING_TEST_ROOT || resolve(dirname(process.execPath), '../lib/node_modules/@deepseek-ai/dsh');
const requireFromDsh = createRequire(resolve(root, 'package.json'));
const load = name => import(pathToFileURL(requireFromDsh.resolve(name)).href);
const { Context } = await load('@deepseek-ai/cordis');
const { SessionProjectionRegistry } = await load('@deepseek-ai/dsh-session-projection');
// FiberState.Active 是 const enum，编译后的 JS 无运行时导出。
const ACTIVE = 2;
const projectionKeys = Object.values(KEYS).sort();
const summaryKeys = projectionKeys.filter(key => key !== KEYS.turns);
const route = { provider: 'openai', model: 'gpt-6.1-sol' };
const stamp = Date.parse('2026-12-01T13:00:00Z');
const header = { id: 'fixture', createdAt: stamp };
const firstUsage = { inputTokens: 1000, outputTokens: 200, cacheReadTokens: 500, cacheWriteTokens: 100 };
const secondUsage = { inputTokens: 500, outputTokens: 50 };
const events = [
  ['request/header', { header: { config: route } }],
  ['assistant/message', { turn: 1, step: 0, message: { source: route }, usage: firstUsage }],
  ['turn/end', { turn: 1 }],
  ['session/title', { title: 'manual', source: { kind: 'manual' } }],
  ['request/header', { header: { config: route } }],
  ['assistant/attempt', { turn: 1, step: 0, stream: [{ type: 'chunk', chunk: { type: 'usage', usage: secondUsage } }] }],
  ['turn/end', { turn: 1 }],
  ['session/title', { title: 'manual', source: { kind: 'manual' } }],
].map(([type, data], seq) => ({ type, data, seq, time: stamp + seq }));
const bucketRow = (tokens, requestCount) => ({ tokens, requestCount, tokenCount: requestCount });
const routeRow = (tokens, requestCount) => ({ ...route, namespace: route.provider, ...bucketRow(tokens, requestCount) });

function assertEstimate(rows, amount, count) {
  assert.equal(rows.length, 1);
  assert.deepEqual({ ...rows[0], estimate: amount }, {
    ...route, namespace: route.provider, unit: 'USD', actual: 0, override: 0, estimate: amount,
    actualCount: 0, overrideCount: 0, estimateCount: count, missing: 0,
  });
  assert.ok(Math.abs(rows[0].estimate - amount) < 1e-12);
}

function assertPrefix(values, cut, fullSeq, aggregateSeq) {
  for (const key of projectionKeys) {
    assert.equal(values[key].owned, true);
    assert.equal(values[key].inheritedEventCount, cut);
    assert.equal(values[key].asOfSeq, key === KEYS.cut ? fullSeq : aggregateSeq);
  }
}

test('真实 Host 注册、精确分支继承及检查点回放，独立键与全切点', { timeout: 5000 }, async () => {
  const ctx = new Context();
  const registry = ctx.plugin(SessionProjectionRegistry);
  const active = ctx.plugin(plugin, { utcOffsetMinutes: 0 });
  try {
    await registry.await();
    await active.await();
    assert.equal(active.state, ACTIVE);
    const service = ctx.sessionProjections;
    const full = service.restore({}, events, 0, header, 0);
    const { asOfSeq, values } = full.snapshot;
    assert.equal(asOfSeq, 7);
    assert.deepEqual(Object.keys(values).sort(), projectionKeys);
    assert.deepEqual([...service.summaryKeys()].sort(), summaryKeys);
    assertPrefix(values, 0, 7, 6);
    assert.equal(values[KEYS.turns].total.requestCount, 1);
    const ownTokens = { uncachedInputTokens: 500, outputTokens: 50, cacheReadTokens: 0, cacheWriteTokens: 0 };
    const day = Math.floor(stamp / 86_400_000);
    assert.deepEqual(values[KEYS.turns].total.tokens, ownTokens);
    assertEstimate(values[KEYS.billing].total, .0015, 1);

    // 相同轮次和步骤横跨 inheritedEventCount，只能在自身归属内替换。
    const inherited = service.restore({}, events.slice(0, 4), 0, header, 4);
    assert.deepEqual(inherited.snapshot.values[KEYS.billing].total, []);
    assertPrefix(inherited.snapshot.values, 4, 3, 2);
    const stored = JSON.parse(JSON.stringify(inherited.checkpoint));
    assert.equal(service.restoreFloor(stored), 3);
    const branch = service.restore(stored, events.slice(3), 3, header, 4);
    assert.equal(branch.snapshot.asOfSeq, 7);
    assert.deepEqual(branch, service.restore({}, events, 0, header, 4));
    const branchValues = branch.snapshot.values;
    assertPrefix(branchValues, 4, 7, 6);
    assert.deepEqual(branchValues[KEYS.route].routes, [routeRow(ownTokens, 1)]);
    assert.deepEqual(branchValues[KEYS.day].days, [{ day, ...bucketRow(ownTokens, 1) }]);
    assert.deepEqual(branchValues[KEYS.routeDay].days, [{ day, routes: [routeRow(ownTokens, 1)] }]);
    assert.equal(branchValues[KEYS.day].first, events[4].time);
    const branchBill = branchValues[KEYS.billing];
    assert.equal(branchBill.branched, true);
    assertEstimate(branchBill.total, .0015, 1);
    assertEstimate(branchBill.turns[1], .0058, 2);
    assert.deepEqual(branchBill.days, [{ day, billing: branchBill.total }]);
    const detail = branchValues[KEYS.turns];
    assert.deepEqual(detail.total.tokens, ownTokens);
    assert.equal(detail.turns[1].inherited, true);
    assert.equal(detail.turns[1].ownedRequestCount, 1);
    assert.equal(detail.turns[1].inheritedRequestCount, 1);
    assert.deepEqual(detail.turns[1].billing, branchBill.turns[1]);
    assert.deepEqual(detail.requests.map(item => item.owned), [false, true]);
    assert.deepEqual(detail.total.billing, branchBill.total);
    // 同一检查点的列表读取仅包含摘要键和小型切点。
    const compact = service.viewCheckpoint(branch.checkpoint, service.summaryKeys());
    assert.deepEqual(Object.keys(compact).sort(), summaryKeys);
    assert.equal(compact[KEYS.cut].asOfSeq, 7);
    for (const key of summaryKeys) assert.deepEqual(compact[key], branchValues[key]);
    // 版本不匹配必须重放；旧面板和原始 Token 的键从未被本插件覆盖。
    const stale = Object.fromEntries(projectionKeys.map(key => [key, { ver: 1, val: { old: true }, seq: 7 }]));
    stale.tokenUsageByRoute = { ver: 1, val: { old: true }, seq: 7 };
    stale.tokenUsage = { ver: 2, val: { old: true }, seq: 7 };
    assert.deepEqual(service.viewCheckpoint(stale), {});
    assert.equal(service.restoreFloor(stale), 0);
    assert.deepEqual(service.restore(stale, events, 0, header, 4), branch);
    await active.dispose();
    assert.deepEqual(service.restore(full.checkpoint, events, 0, header, 0), {
      snapshot: { asOfSeq: 7, values: {} }, checkpoint: {},
    });
  } finally {
    await active.dispose();
    await registry.dispose();
  }
});

test('Host 缺少可选服务时仍能加载', { timeout: 5000 }, async () => {
  const ctx = new Context();
  const active = ctx.plugin(plugin);
  try {
    await active.await();
    assert.equal(active.state, ACTIVE);
  } finally {
    await active.dispose();
  }
});
