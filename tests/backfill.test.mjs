import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as yieldTurn, setTimeout as delay } from 'node:timers/promises';
import { backfillProjections, completeCache, projectionCache } from '../lib/projections/backfill.js';
import { KEYS } from '../lib/projections/requests.js';

const keys = Object.values(KEYS);
const pacing = {
  startupDelayMs: 0, itemDelayMs: 0, batchSize: 4, batchDelayMs: 0,
  retryDelayMs: 0, checkpointPollMs: 1, checkpointTimeoutMs: 50, maxUnconfirmed: 3,
};

function snapshot(endSeq, accountingSeq = endSeq, inheritedEventCount = 0) {
  return { asOfSeq: endSeq, values: Object.fromEntries(keys.map(key => [key, {
    owned: true, inheritedEventCount, asOfSeq: key === KEYS.cut ? endSeq : accountingSeq,
  }])) };
}

function row(id, createdAt, options = {}) {
  return {
    header: { id, createdAt, version: 4, isSeeded: false },
    formatStatus: 'current', revision: `${id}-0`, ...options,
  };
}

const log = length => Array.from({ length }, (_, seq) => ({ seq, time: seq, type: 'step/end', data: {} }));

test('RC1 整条写回保留其他已注册统计，拒绝残缺日志、失败状态和超前检查点', async () => {
  const { header } = row('branch', 1);
  const events = log(3);
  const states = { ...snapshot(2, 2, 1).values, other: { count: 3 } };
  const meta = Object.fromEntries(Object.keys(states).map(key => [key, { stateVersion: 2, seq: 2 }]));
  const existing = { other: { seq: 1, ver: 2, val: { count: 2 } } };
  const writes = [];
  const ctx = {
    sessionProjectionCache: {
      checkpointRowsForHeader: () => existing,
      async write(session) { writes.push(session); },
    },
    sessionProjections: { getProjectionsFromCache: () => snapshot(1) },
  };
  assert.equal(projectionCache(ctx), undefined);
  ctx.get = name => name === 'sessionData' && {
    getStates(view) {
      assert.equal(view.header, header);
      assert.equal(view.inheritedEventCount, 1);
      assert.equal(view.seq, 3);
      assert.deepEqual(view.snapshotEvents(1, 3), events.slice(1));
      assert.equal(view.eventAt(2), events[2]);
      return { states, meta };
    },
  };
  const cache = projectionCache(ctx);
  assert.deepEqual(cache.cachedSnapshot(header, keys), snapshot(1));
  const fold = () => cache.coldSnapshot(header, 1, events);
  await fold();
  assert.equal(writes[0].inheritedEventCount, 1);
  assert.deepEqual(writes[0].readonlyView().getStates(), { states, meta });
  assert.throws(() => cache.coldSnapshot(header, 1, [events[0], events[2]]), /non-contiguous/);
  existing.other.seq = 3;
  assert.throws(fold, /incomplete/);
  existing.other.seq = 1;
  meta.other.error = true;
  assert.throws(fold, /incomplete/);
  delete meta.other.error;
  delete meta[KEYS.turns].stateVersion;
  assert.throws(fold, /incomplete/);
  meta[KEYS.turns].stateVersion = 2;
  delete meta.other;
  assert.throws(fold, /incomplete/);
  assert.equal(writes.length, 1);
});

/** 只实现回填使用的公开接口，记录读取、切点与提交可见性。 */
function fixture(rows, options = {}) {
  const byId = new Map(rows.map(item => [item.header.id, item]));
  const events = new Map(rows.map(item => [item.header.id, log(item.eventCount ?? 4)]));
  const snapshots = new Map(options.snapshots ?? []);
  const live = new Set(options.live ?? []);
  const trace = { lists: 0, stats: [], opens: [], reads: [], closes: [], folds: [], maxHandles: 0 };
  let handles = 0;
  const cache = {
    cachedSnapshot(header, selection) {
      assert.deepEqual(selection, keys);
      return snapshots.get(header.id);
    },
    coldSnapshot(header, cut, exact) {
      const id = header.id;
      assert.equal(handles, 0);
      assert.strictEqual(header, byId.get(id).header);
      assert.strictEqual(exact, events.get(id));
      trace.folds.push({ id, cut, endSeq: exact.length - 1 });
      const value = snapshot(exact.length - 1, exact.length - 1, cut);
      // 写回异步落地，cachedSnapshot 在提交之后才可看到新值。
      if (!options.dropCommits) setImmediate(() => snapshots.set(id, value));
      return value;
    },
  };
  const persistence = {
    async list({ signal }) {
      signal.throwIfAborted();
      trace.lists++;
      return rows;
    },
    async stat(id, { signal }) {
      signal.throwIfAborted();
      trace.stats.push(id);
      return options.stat ? options.stat(id, byId, trace) : byId.get(id);
    },
    async open(id, access, { signal }) {
      signal.throwIfAborted();
      assert.equal(access, 'read');
      trace.opens.push(id);
      handles++;
      trace.maxHandles = Math.max(trace.maxHandles, handles);
      const item = byId.get(id);
      return {
        header: item.header,
        inheritedEventCount: item.header.isSeeded ? 2 : 0,
        async read(offset, length, readOptions) {
          assert.equal(offset, 0);
          assert.equal(length, undefined);
          assert.strictEqual(readOptions.signal, signal);
          trace.reads.push(id);
          await options.read?.(id, { signal, snapshots, live, byId, trace });
          signal.throwIfAborted();
          return { events: events.get(id) };
        },
        async close() {
          trace.closes.push(id);
          handles--;
        },
      };
    },
  };
  return { services: { persistence, cache, isLive: id => live.has(id) }, trace, snapshots, live, byId };
}

const run = (services, options = {}, signal = new AbortController().signal) =>
  backfillProjections(services, signal, { ...pacing, ...options });

function assertAccounted(counts) {
  const { listed, ...statuses } = counts;
  assert.equal(Object.values(statuses).reduce((a, b) => a + b, 0), listed);
}

test('回填接受一致的空日志与较早的计量切点，拒绝不完整的一组统计', () => {
  assert.equal(completeCache(snapshot(-1)), true);
  assert.equal(completeCache(snapshot(8, -1)), true);
  assert.equal(completeCache(snapshot(8, 5, 3)), true);
  assert.equal(completeCache(undefined), false);
  const value = snapshot(8, 5, 3);
  delete value.values[KEYS.turns];
  assert.equal(completeCache(value), false);
  assert.equal(completeCache(snapshot(8, 9)), false);
  assert.equal(completeCache(snapshot(8, 5, 10)), false);
  const mixed = snapshot(8, 5);
  mixed.values[KEYS.routeDay].asOfSeq = 4;
  assert.equal(completeCache(mixed), false);
  mixed.values[KEYS.routeDay].asOfSeq = 5;
  mixed.asOfSeq = 7;
  assert.equal(completeCache(mixed), false);
  mixed.asOfSeq = 8;
  mixed.values[KEYS.billing].inheritedEventCount = 1;
  assert.equal(completeCache(mixed), false);
});

test('目录读取一次，串行补齐当前日志，跳过已有效缓存、空缓存、live 与待迁移记录', async () => {
  const branch = row('branch', 9, { header: { id: 'branch', createdAt: 9, version: 4, isSeeded: true } });
  const rows = [
    row('older', 1), row('blank-cached', 2, { eventCount: 0 }), row('cached', 3),
    row('live', 4), row('migration', 5, { formatStatus: 'migration-required' }),
    row('pending', 6, { formatStatus: undefined }), branch, row('empty-cold', 10, { eventCount: 0 }),
  ];
  const { services, trace } = fixture(rows, {
    snapshots: [['blank-cached', snapshot(-1)], ['cached', snapshot(3, 1)]], live: ['live'],
  });
  const counts = await run(services);
  assert.deepEqual(counts, { listed: 8, cached: 2, warmed: 3, live: 1, migration: 1, unavailable: 1, failed: 0, unconfirmed: 0, deferred: 0 });
  assert.equal(trace.lists, 1);
  assert.deepEqual(trace.opens, ['empty-cold', 'branch', 'older']);
  assert.deepEqual(trace.closes, trace.opens);
  assert.deepEqual(trace.folds, [
    { id: 'empty-cold', cut: 0, endSeq: -1 }, { id: 'branch', cut: 2, endSeq: 3 }, { id: 'older', cut: 0, endSeq: 3 },
  ]);
  assert.equal(trace.maxHandles, 1);
  const again = await run(services);
  assert.equal(again.cached, 5);
  assert.equal(again.warmed, 0);
  assert.equal(trace.opens.length, 3);
  assert.equal(trace.lists, 2);
});

test('版本变化仅重试一次，读取中发布的会话不写回，较新的缓存不被覆盖', async () => {
  const rows = ['changed', 'live-race', 'stale-cache', 'exact-cache', 'newer-cache'].map((id, i) => row(id, i));
  const { services, trace } = fixture(rows, {
    async read(id, { live, snapshots, byId, trace }) {
      switch (id) {
        case 'changed':
          if (trace.reads.filter(item => item === id).length === 1) {
            byId.set(id, { ...byId.get(id), revision: 'changed-1' });
          }
          break;
        case 'live-race': live.add(id); break;
        case 'stale-cache': snapshots.set(id, snapshot(1)); break;
        case 'exact-cache': snapshots.set(id, snapshot(3)); break;
        case 'newer-cache': snapshots.set(id, snapshot(6)); break;
      }
    },
  });
  const counts = await run(services);
  assert.equal(trace.lists, 1);
  assert.deepEqual(trace.folds.map(item => item.id), ['stale-cache', 'changed']);
  assert.equal(trace.reads.filter(item => item === 'changed').length, 2);
  assert.equal(trace.reads.filter(item => item === 'live-race').length, 1);
  assert.equal(trace.reads.filter(item => item === 'newer-cache').length, 1);
  assert.deepEqual(trace.closes, trace.opens);
  assert.equal(counts.live, 1);
  assert.equal(counts.cached, 2);
  assert.equal(counts.warmed, 2);
  assertAccounted(counts);
});

test('瞬时读取失败有界重试，损坏日志与确定折叠失败相互隔离并关闭句柄', async () => {
  const rows = ['transient', 'persistent', 'corrupt', 'invalid-fold', 'healthy'].map((id, i) => row(id, i));
  const { services, trace } = fixture(rows, {
    async read(id, { trace }) {
      if (id === 'corrupt') throw Object.assign(new Error('fixture corruption'), { name: 'SessionPersistenceCorruptionError' });
      if (id === 'persistent' || id === 'transient' && trace.reads.filter(item => item === id).length === 1) throw new Error('fixture read failure');
    },
  });
  const fold = services.cache.coldSnapshot;
  services.cache.coldSnapshot = (header, ...args) => {
    if (header.id === 'invalid-fold') throw new Error('fixture fold failure');
    return fold(header, ...args);
  };
  const counts = await run(services);
  assert.deepEqual(counts, { listed: 5, cached: 0, warmed: 2, live: 0, migration: 0, unavailable: 0, failed: 3, unconfirmed: 0, deferred: 0 });
  assert.equal(trace.lists, 1);
  assert.equal(trace.reads.filter(id => id === 'persistent').length, 2);
  assert.equal(trace.reads.filter(id => id === 'transient').length, 2);
  assert.equal(trace.reads.filter(id => id === 'corrupt').length, 1);
  assert.equal(trace.reads.filter(id => id === 'invalid-fold').length, 1);
  assert.deepEqual(trace.closes, trace.opens);
});

test('提交不可见时限制未确认写入数量并推迟其余行', async () => {
  const { services, trace } = fixture(Array.from({ length: 7 }, (_, i) => row(`row-${i}`, i)), { dropCommits: true });
  const counts = await run(services, { checkpointTimeoutMs: 5, maxUnconfirmed: 2 });
  assert.equal(trace.folds.length, 2);
  assert.equal(trace.opens.length, 2);
  assert.equal(counts.unconfirmed, 2);
  assert.equal(counts.deferred, 5);
  assert.equal(counts.warmed, 0);
  assertAccounted(counts);
});

test('取消进行中的日志读取时等待句柄关闭，停止后续折叠', async () => {
  let started;
  const entered = new Promise(resolve => { started = resolve; });
  const { services, trace } = fixture([row('one', 1), row('two', 2)], {
    async read(_id, { signal }) {
      started();
      await delay(60_000, undefined, { signal });
    },
  });
  const controller = new AbortController();
  const task = run(services, {}, controller.signal);
  const rejection = assert.rejects(task, { name: 'AbortError' });
  await entered;
  controller.abort();
  await rejection;
  assert.deepEqual(trace.opens, ['two']);
  assert.deepEqual(trace.closes, ['two']);
  assert.deepEqual(trace.folds, []);
});

test('取消等待未确认检查点后不再读取下一个会话', async () => {
  const { services, trace } = fixture([row('one', 1), row('two', 2)], { dropCommits: true });
  let issued;
  const entered = new Promise(resolve => { issued = resolve; });
  const fold = services.cache.coldSnapshot;
  services.cache.coldSnapshot = (...args) => {
    const value = fold(...args);
    issued();
    return value;
  };
  const controller = new AbortController();
  const task = run(services, { checkpointTimeoutMs: 60_000, checkpointPollMs: 1000 }, controller.signal);
  const rejection = assert.rejects(task, { name: 'AbortError' });
  await entered;
  await yieldTurn();
  controller.abort();
  await rejection;
  assert.deepEqual(trace.opens, ['two']);
  assert.deepEqual(trace.closes, trace.opens);
  assert.equal(trace.folds.length, 1);
});
