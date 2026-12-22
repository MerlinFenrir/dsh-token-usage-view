// 在临时目录挂载真实 JSONL / SQLite、存储域、统计注册表与缓存。
// 所有数据均为合成数据，不读取已安装 profile 的任何会话或缓存。
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import * as plugin from '../lib/index.js';
import { backfillProjections, completeCache, projectionCache } from '../lib/projections/backfill.js';
import { KEYS } from '../lib/projections/requests.js';

const dshRoot = process.env.DSH_BILLING_TEST_ROOT || resolve(dirname(process.execPath), '../lib/node_modules/@deepseek-ai/dsh');
const requireFromDsh = createRequire(resolve(dshRoot, 'package.json'));
const load = name => import(pathToFileURL(requireFromDsh.resolve(name)).href);
const [
  { Context }, { default: LegacyStore, SESSION_FORMAT_VERSION }, { SessionProjectionRegistry },
  { default: Storage }, storageJson, storageDomain, persistenceJsonl, { SessionProjectionCache },
] = await Promise.all([
  '@deepseek-ai/cordis', '@deepseek-ai/dsh-session', '@deepseek-ai/dsh-session-projection',
  '@deepseek-ai/dsh-storage', '@deepseek-ai/dsh-storage-json', '@deepseek-ai/dsh-storage-domain',
  '@deepseek-ai/dsh-session-persistence-jsonl', '@deepseek-ai/dsh-session-projection-cache',
].map(load));

const SessionStore = LegacyStore ?? (await load('@deepseek-ai/dsh-session-store')).SessionStore;
const SessionData = LegacyStore ? null : (await load('@deepseek-ai/dsh-session-data-persisted')).PersistedSessionDataService;
const keys = Object.values(KEYS);
const cacheOptions = { writeEveryEvents: 200, writeIntervalMs: 5000 };
const stamp = Date.parse('2026-12-01T13:00:00Z');
const route = { provider: 'openai', model: 'gpt-6.1-sol' };
const ownUsage = { inputTokens: 500, outputTokens: 50 };
const inheritedUsage = { inputTokens: 1000, outputTokens: 200 };

function eventsOf(entries) {
  return entries.map(([type, data], seq) => ({ type, data, seq, time: stamp + seq }));
}

function settlement(usage, turn = 1, closed = false) {
  const events = [
    ['turn/start', { turn }],
    ['request/context', route],
    ['step/start', { turn, step: 1 }],
    ['assistant/attempt', { turn, step: 1, stream: [{ type: 'chunk', time: stamp, chunk: { type: 'usage', usage } }] }],
  ];
  if (closed) events.push(['step/end', { turn, step: 1 }], ['turn/end', { turn, reason: { kind: 'completed' } }]);
  return events;
}

async function waitForCache(cache, headers) {
  const deadline = Date.now() + 6000;
  do {
    const snapshots = headers.map(meta => cache.cachedSnapshot(meta, keys));
    if (snapshots.every(completeCache)) return snapshots;
    await delay(25);
  } while (Date.now() < deadline);
  assert.fail(`真实缓存未在期限内提交全部独立统计: ${JSON.stringify(headers.map(meta => {
    const snap = cache.cachedSnapshot(meta, keys);
    return { id: meta.id, asOfSeq: snap?.asOfSeq, keys: Object.keys(snap?.values ?? {}) };
  }))}`);
}

const providers = [['JSONL', persistenceJsonl]];
if (SessionData) providers.push(['SQLite', await load('@deepseek-ai/dsh-session-persistence-sqlite')]);
for (const [name, provider] of providers) {
  test(`真实 Host ${name} 后台补齐空日志、精确分支与未闭合日志，缓存跨服务重载保留`,
    { timeout: 12_000 }, () => verifyBackfill(provider));
}

async function verifyBackfill(provider) {
  const parent = resolve(tmpdir());
  const prefix = join(parent, 'dsh-token-view-backfill-');
  const directory = await mkdtemp(prefix);
  assert.equal(dirname(directory), parent);
  assert.ok(directory.startsWith(prefix));
  const ctx = new Context();
  const fibers = [];
  async function mount(definition, config) {
    const fiber = ctx.plugin(definition, config);
    fibers.push(fiber);
    await fiber.await();
    return fiber;
  }
  try {
    if (SessionData) await mount(SessionData);
    await mount(SessionStore);
    await mount(SessionProjectionRegistry);
    await mount(Storage);
    await mount(storageJson, { root: join(directory, 'storage') });
    await mount(storageDomain, { backend: 'json' });
    await mount(provider, { root: join(directory, 'sessions'), compression: 'none' });
    const cache = await mount(SessionProjectionCache, cacheOptions);
    const persistence = ctx.sessionPersistence;
    const inherited = settlement(inheritedUsage, 1, true);
    const logs = [
      ['cold', eventsOf(settlement(ownUsage)), 0],
      ['branch', eventsOf([...inherited, ['session/end-seed', { inherited: true }], ...settlement(ownUsage, 2)]), inherited.length],
      ['blank', [], 0],
    ];
    const headers = [];
    for (const [id, events, cut] of logs) {
      const header = { id, version: SESSION_FORMAT_VERSION, createdAt: stamp, isSeeded: cut > 0 };
      const handle = await persistence.create(header, cut ? { inheritedEventCount: cut } : undefined);
      try {
        if (events.length) await handle.append(events);
        await handle.flush();
      } finally {
        await handle.close();
      }
      headers.push(header);
    }
    for (const [id, events, cut] of logs) {
      const reader = await persistence.open(id, 'read');
      try {
        assert.equal(reader.inheritedEventCount, cut);
        assert.deepEqual((await reader.read()).events, events);
      } finally {
        await reader.close();
      }
    }
    const revisions = (await persistence.list()).map(row => [row.header.id, row.revision]).sort();
    assert.equal(revisions.length, 3);
    assert.equal(ctx.sessions.list().length, 0);
    for (const header of headers) assert.equal(projectionCache(ctx).cachedSnapshot(header, keys), undefined);

    let liveAttached = 0;
    const offCreated = ctx.on('session/created', () => { liveAttached++; });
    const active = await mount(plugin, { utcOffsetMinutes: 0 });
    const snapshots = await waitForCache(projectionCache(ctx), headers);
    assert.equal(active.state, 2);
    assert.equal(liveAttached, 0);
    assert.equal(ctx.sessions.list().length, 0);
    await offCreated();
    const expectedTokens = { uncachedInputTokens: 500, outputTokens: 50, cacheReadTokens: 0, cacheWriteTokens: 0 };
    for (const [i, snap] of snapshots.entries()) {
      const [, events, cut] = logs[i];
      const { values } = snap;
      assert.equal(snap.asOfSeq, events.length - 1);
      assert.equal(values[KEYS.cut].inheritedEventCount, cut);
      assert.equal(values[KEYS.cut].asOfSeq, events.length - 1);
      assert.equal(values[KEYS.turns].total.requestCount, events.length ? 1 : 0);
      if (events.length) assert.deepEqual(values[KEYS.turns].total.tokens, expectedTokens);
      assert.deepEqual(values[KEYS.turns].requests.map(request => request.owned), i === 1 ? [false, true] : i === 0 ? [true] : []);
      const summary = projectionCache(ctx).cachedSnapshot(headers[i], ctx.sessionProjections.summaryKeys());
      assert.deepEqual(Object.keys(summary.values).sort(), keys.filter(key => key !== KEYS.turns).sort());
    }
    // 回填只刷新派生数据，物理日志未增加任何生命周期或恢复事件。
    assert.deepEqual((await persistence.list()).map(row => [row.header.id, row.revision]).sort(), revisions);
    await active.dispose();
    await cache.dispose();
    await mount(SessionProjectionCache, cacheOptions);
    const activeAgain = await mount(plugin, { utcOffsetMinutes: 0 });
    const restored = headers.map(header => projectionCache(ctx).cachedSnapshot(header, keys));
    assert.deepEqual(restored, snapshots);
    // 重启后的有效缓存全部命中；即便是空日志也无需打开任何 read handle。
    const counts = await backfillProjections({
      persistence: { list: (...args) => persistence.list(...args), stat: () => assert.fail('unexpected stat'), open: () => assert.fail('unexpected open') },
      cache: projectionCache(ctx), isLive: id => ctx.sessions.get(id) !== undefined,
    }, new AbortController().signal, { startupDelayMs: 0 });
    assert.equal(counts.cached, 3);
    assert.equal(counts.warmed, 0);
    assert.equal(counts.failed, 0);
    await activeAgain.dispose();
  } finally {
    try {
      for (const fiber of fibers.reverse()) await fiber.dispose();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
