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

// 0.3 把恢复交给 SessionData 提供方。测试只在内存中保存检查点，使用宿主的状态表和视图。
async function mountData(ctx) {
  if (typeof SessionProjectionRegistry.prototype.restore === 'function') return;
  const { SessionDataService, ReadonlyArraySessionData } = await load('@deepseek-ai/dsh-session-data');
  const fiber = ctx.plugin(class extends SessionDataService {
    replay(log, inheritedEventCount, rows) {
      const data = new ReadonlyArraySessionData({ header, events: log, inheritedEventCount }, this);
      this.states.restoreFromCheckpoint(data, rows);
      return data;
    }
    getStatesFromCache(_header, keys) {
      return this.states.decodeCheckpoint(this.rows, keys);
    }
  });
  await fiber.await();
  return fiber;
}

test('真实 Host 注册、精确分支继承及检查点回放，独立键与全切点', { timeout: 5000 }, async () => {
  const ctx = new Context();
  const dataFiber = await mountData(ctx);
  const registry = ctx.plugin(SessionProjectionRegistry);
  const active = ctx.plugin(plugin, { utcOffsetMinutes: 0 });
  try {
    await registry.await();
    await active.await();
    assert.equal(active.state, ACTIVE);
    const service = ctx.sessionProjections;
    function replay(cut, log = events, rows = {}) {
      if (!dataFiber) {
        const floor = service.restoreFloor(rows) ?? 0;
        return service.restore(rows, log.slice(floor), floor, header, cut);
      }
      const data = ctx.sessionData.replay(log, cut, rows);
      const snapshot = service.getProjections(data);
      assert.equal(snapshot.error, undefined);
      const { states, meta } = data.getStates();
      const checkpoint = Object.fromEntries(Object.entries(meta).map(([key, row]) =>
        [key, { ver: row.stateVersion, seq: row.seq, val: states[key] }]));
      return { snapshot, checkpoint };
    }
    function viewCheckpoint(rows, keys) {
      if (!dataFiber) return service.viewCheckpoint(rows, keys);
      ctx.sessionData.rows = rows;
      return service.getProjectionsFromCache(header, keys)?.values ?? {};
    }
    const full = replay(0);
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
    const inherited = replay(4, events.slice(0, 4));
    assert.deepEqual(inherited.snapshot.values[KEYS.billing].total, []);
    assertPrefix(inherited.snapshot.values, 4, 3, 2);
    const stored = JSON.parse(JSON.stringify(inherited.checkpoint));
    if (!dataFiber) assert.equal(service.restoreFloor(stored), 3);
    else assert.equal(stored[KEYS.cut].seq, 3);
    const branch = replay(4, events, stored);
    assert.equal(branch.snapshot.asOfSeq, 7);
    assert.deepEqual(branch, replay(4));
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
    // RC1 新增的两类事件只推进日志切点，不能重算恢复前的请求与费用。
    if (dataFiber) {
      const extra = ['action-cards/decision', 'workspace-root/change'].map((type, index) => ({
        type, data: {}, seq: events.length + index, time: stamp + events.length + index,
      }));
      const resumed = replay(4, [...events, ...extra], branch.checkpoint);
      assertPrefix(resumed.snapshot.values, 4, 9, 6);
      for (const key of projectionKeys) {
        if (key !== KEYS.cut) assert.deepEqual(resumed.snapshot.values[key], branchValues[key]);
      }
    }
    // 同一检查点的列表读取仅包含摘要键和小型切点。
    const compact = viewCheckpoint(branch.checkpoint, service.summaryKeys());
    assert.deepEqual(Object.keys(compact).sort(), summaryKeys);
    assert.equal(compact[KEYS.cut].asOfSeq, 7);
    for (const key of summaryKeys) assert.deepEqual(compact[key], branchValues[key]);
    // 版本不匹配必须重放；旧面板和原始 Token 的键从未被本插件覆盖。
    const stale = Object.fromEntries(projectionKeys.map(key => [key, { ver: 1, val: { old: true }, seq: 7 }]));
    stale.tokenUsageByRoute = { ver: 1, val: { old: true }, seq: 7 };
    stale.tokenUsage = { ver: 2, val: { old: true }, seq: 7 };
    assert.deepEqual(viewCheckpoint(stale), {});
    if (!dataFiber) assert.equal(service.restoreFloor(stale), 0);
    assert.deepEqual(replay(4, events, stale), branch);
    await active.dispose();
    assert.deepEqual(replay(0, events, full.checkpoint), {
      snapshot: { asOfSeq: 7, values: {}, ...(dataFiber ? { meta: {} } : {}) }, checkpoint: {},
    });
  } finally {
    await active.dispose();
    await registry.dispose();
    await dataFiber?.dispose();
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
