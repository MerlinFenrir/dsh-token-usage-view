import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Exercise the actual concatenated client fragments without a browser or RPC server.
const files = ['05-constants.js', '10-format.js', '15-unit.js', '20-usage.js', '25-source.js',
  '36-accounting-cache.js', '40-data.js', '43-accounting-merge.js', '75-details.js', '80-panel.js', '85-chat.js'];
const { AccountingClient, sameAccountingRevision, accountingNamespace, projectRow, readProjections,
    catalogSessions, findSession, listProjectionValues, currentSummaryReady, CatalogProjectionRefresh, useSessionRows, useChatStatistics,
  mergeAccountingSummary, mergeAccountingTurn, accountingInputForRow, turnAccountingInput, scopeSessionRow,
  totalOf, mergeBilling, mergeDayUsage, mergeRouteUsage, knownTokens, installChatBilling } = runInNewContext(
  files.map(file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')).join('\n\n') + `\n({
    AccountingClient, sameAccountingRevision, accountingNamespace, projectRow, readProjections,
    catalogSessions, findSession, listProjectionValues, currentSummaryReady, CatalogProjectionRefresh, useSessionRows, useChatStatistics,
    mergeAccountingSummary, mergeAccountingTurn, accountingInputForRow, turnAccountingInput, scopeSessionRow,
    totalOf, mergeBilling, mergeDayUsage, mergeRouteUsage, knownTokens, installChatBilling,
  })`, {
    AbortController, queueMicrotask, setInterval, clearInterval, setTimeout, clearTimeout,
    react: { useSyncExternalStore: (_subscribe, get) => get(), useCallback: fn => fn, useMemo: fn => fn(), useRef: value => ({ current: value }) },
    h: (component, props, ...children) => ({ component, props, children }),
  });
const plain = value => JSON.parse(JSON.stringify(value));
const tick = () => new Promise(resolve => setImmediate(resolve));
const revision = (n = 1, epoch = 'db-a') => ({ version: 1, epoch, revision: n });

function makeClient(t, options = {}) {
  const calls = [];
  const client = new AccountingClient((method, input, signal) => new Promise(resolve => {
    calls.push({ method, input: plain(input), signal, resolve: value => resolve({ ok: true, value }) });
  }), { pollMs: 600_000, ...options });
  t.after(() => client.dispose());
  return { client, calls };
}
function respond(call, records, version = revision(), metadata = {}) {
  call.resolve({ ...version, type: call.input.type, page: call.input.page,
    total: records.length, hasMore: false, records, ...metadata });
}

// Multiple subscribers and concurrent catalog queries share the RPC within a cut.
test('summary batches compatible sessions, deduplicates seats, and isolates two cuts of the same session', async t => {
  const { client, calls } = makeClient(t);
  const watch = input => {
    const snapshots = [];
    client.subscribe(input, snapshot => snapshots.push(snapshot));
    return snapshots;
  };
  const a = watch({ sessionId: 'a', asOfSeq: 8 });
  const again = watch({ sessionId: 'a', asOfSeq: 8 });
  const b = watch({ sessionId: 'b', asOfSeq: -1 });
  const later = watch({ sessionId: 'a', asOfSeq: 12 });
  const filtered = watch({ sessionId: 'c', asOfSeq: 8, model: 'm' });
  assert.equal(calls[0].method, 'usage.accountingRevision.v1');
  calls[0].resolve(revision());
  await tick();
  assert.equal(calls.length, 4);
  assert.deepEqual(calls.slice(1).map(call => call.input.sessionIds), [['a', 'b'], ['a'], ['c']]);
  assert.deepEqual(calls.slice(1).map(call => call.input.asOfSeq), [{ a: 8, b: -1 }, { a: 12 }, { c: 8 }]);
  respond(calls[1], [{ sessionId: 'b', asOfSeq: -1 }, { sessionId: 'a', asOfSeq: 8 }]);
  respond(calls[2], [{ sessionId: 'a', asOfSeq: 12 }]);
  respond(calls[3], [{ sessionId: 'c', asOfSeq: 8 }]);
  await tick();
  assert.equal(a.at(-1).row.asOfSeq, 8);
  assert.equal(a.at(-1), again.at(-1));
  assert.equal(b.at(-1).row.sessionId, 'b');
  assert.equal(later.at(-1).row.asOfSeq, 12);
  assert.equal(filtered.at(-1).row.sessionId, 'c');
});

test('revision changes cancel and fence old responses across all active seats', async t => {
  const { client, calls } = makeClient(t);
  const states = [];
  client.subscribe({ sessionId: 'a', asOfSeq: 5 }, state => states.push(state));
  calls[0].resolve(revision());
  await tick();
  const old = calls[1];
  const poll = client.pollRevision();
  calls[2].resolve(revision(2));
  await poll;
  await tick();
  assert.equal(old.signal.aborted, true);
  assert.equal(calls[3].input.revision, 2);
  respond(old, [{ sessionId: 'a', asOfSeq: 5, obsolete: true }]);
  respond(calls[3], [{ sessionId: 'a', asOfSeq: 5 }], revision(2));
  await tick();
  assert.equal(states.at(-1).revision, 2);
  assert.ok(states.every(state => !state.row?.obsolete));
  // A changed response must retry using its returned epoch and revision.
  const pageStates = [];
  client.subscribe({ sessionId: 'a', type: 'bills', asOfSeq: 5 }, state => pageStates.push(state));
  await tick();
  respond(calls[4], [], revision(0, 'db-b'), { changed: true });
  await tick();
  assert.equal(calls[5].input.epoch, 'db-b');
  assert.equal(calls[6].input.epoch, 'db-b');
  assert.equal(states.at(-1).state, 'loading');
  assert.equal(pageStates.at(-1).state, 'loading');
  assert.equal(sameAccountingRevision({ state: 'loading' }, { state: 'loading' }), false);
});

test('a cancelled page cannot publish and scoped bill pages retain inherited or unresolved rows', async t => {
  const { client, calls } = makeClient(t);
  const summary = client.subscribe({ sessionId: 'fork', asOfSeq: 10 }, () => {});
  const states = [];
  const dispose = client.subscribe({ sessionId: 'fork', type: 'bills', asOfSeq: 10, turn: null, page: 2 }, state => states.push(state));
  calls[0].resolve(revision());
  await tick();
  const bill = calls.find(call => call.input.type === 'bills');
  assert.equal(bill.input.turn, null);
  assert.equal(bill.input.page, 2);
  dispose();
  assert.equal(bill.signal.aborted, true);
  const records = [{ id: 'inherited', sessionId: 'parent' }, { id: 'unmatched', status: 'unmatched' }];
  respond(bill, records);
  await tick();
  assert.equal(states.at(-1).state, 'loading');
  const current = [];
  const unsubscribe = client.subscribe({ sessionId: 'fork', type: 'bills', asOfSeq: 10, turn: null, page: 2 }, state => current.push(state));
  await tick();
  respond(calls.at(-1), records, revision(), { total: 50, hasMore: true });
  await tick();
  assert.deepEqual(plain(current.at(-1).records), records);
  assert.equal(current.at(-1).hasMore, true);
  assert.equal(current.at(-1).total, 50);
  unsubscribe();
  summary();
  assert.equal(client.entries.size, 0);
  assert.equal(client.jobs.size, 0);
});

const tokens = n => ({ uncachedInputTokens: n, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 });
const nativeTokens = n => ({ inputTokens: n, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 });
const buddy = { provider: 'buddy-switch', model: 'wb-cn:model', namespace: 'wb-cn' };
const ordinary = { provider: 'other', model: 'm' };
const day = 20500;
const date = new Date(day * 86400000).toISOString().slice(0, 10);
const count = (n, requests = 1) => ({ tokens: tokens(n), requestCount: requests, tokenCount: requests });
const bill = (route, unit, actual, extra = {}) => ({ ...route, unit, actual, actualCount: 1, ...extra });
const eventRoutes = [{ ...buddy, ...count(120) }, { ...ordinary, ...count(40) }];
const eventBills = [bill(buddy, 'credit', 4), bill(ordinary, 'USD', 0.2)];
const owned = { owned: true, inheritedEventCount: 0, asOfSeq: 10, offsetMinutes: 0 };
const projections = {
  tokenUsageViewByRoute: { ...owned, routes: eventRoutes },
  tokenUsageViewByDay: { ...owned, days: [{ day, ...count(160, 2) }] },
  tokenUsageViewByRouteByDay: { ...owned, days: [{ day, routes: eventRoutes }] },
  tokenUsageViewBilling: { ...owned, total: eventBills, days: [{ day, billing: eventBills }] },
  tokenUsageViewCut: { ...owned, asOfSeq: 17 },
};
const row = () => projectRow({ id: 'a' }, projections);
const ledgerBill = bill(buddy, 'credit', 7, { unallocated: 3 });
function ledger(coverage = { complete: true }) {
  const own = { requestCount: 2, tokenCount: 1, tokens: nativeTokens(80), billing: [ledgerBill] };
  return { sessionId: 'a', asOfSeq: 17, own, coverage,
    inclusive: { ...own, tokens: nativeTokens(200), requestCount: 5 },
    byRoute: [{ ...buddy, ...own }], byDay: [{ date, ...own }], byRouteDay: [{ ...buddy, date, ...own }] };
}

test('independent projection cuts remain coherent and legacy branch counters do not become owned totals', () => {
  assert.equal(row().asOfSeq, 17);
  const legacy = { tokenUsageByRoute: { routes: eventRoutes } };
  const branch = projectRow({ id: 'f', parentSessionId: 'a' }, legacy);
  assert.equal(totalOf(branch.usage), 0);
  assert.equal(branch.ownershipUnknown, true);
  assert.equal(branch.eventReference.routes.length, 2);
  assert.equal(readProjections({ ...legacy, tokenUsageViewCut: owned }).route, undefined);
  const lag = projectRow({ id: 'a' }, { ...projections, tokenUsageViewByDay: { ...owned, asOfSeq: 9 } });
  assert.equal(accountingInputForRow(lag), undefined);
  const turnLag = projectRow({ id: 'a' }, { ...projections, tokenUsageViewTurns: { ...owned, asOfSeq: 9 } });
  assert.equal(turnAccountingInput(turnLag), undefined);
  assert.equal(accountingNamespace({ model: 'trae-cn/model' }), 'trae-cn');
});

test('RC5 catalog uses ids, preserves lineage and excludes retained-only children from global totals', () => {
  const base = { id: 'a', displayTitle: 'Current title', title: 'Raw title', cwd: '/workspace',
    updatedAt: 123, projectionValues: projections };
  const branch = { id: 'fork', displayTitle: 'Fork', parentId: 'a', origin: 'fork',
    projectionValues: { tokenUsageByRoute: { routes: eventRoutes } } };
  const retained = { id: 'child', displayTitle: 'Retained subagent', parentId: 'a', origin: 'subagent', projectionValues: projections };
  const snapshot = {
    ids: ['a', 'fork', 'empty', 'missing'], phase: 'ready',
    byId: { a: base, fork: branch, child: retained, empty: { id: 'empty', blank: true } },
    projectionsBySession: { a: { state: 'idle', values: projections }, child: { state: 'ready', values: projections } },
    items: [retained], // authoritative ids must take precedence even if present
  };
  const sessionList = { getSnapshot: () => snapshot, subscribe: () => () => {} };
  const result = useSessionRows({ sessionList });
  assert.deepEqual(plain(result.rows.map(row => row.id)), ['a', 'fork']);
  assert.equal(result.loading, false);
  assert.equal(result.rows[0].title, 'Current title');
  assert.equal(result.rows[0].asOfSeq, 17);
  assert.equal(result.rows[1].parentSession, 'a');
  assert.equal(result.rows[1].ownershipUnknown, true);
  assert.equal(result.rows.reduce((sum, row) => sum + totalOf(row.usage), 0), 160);
  assert.equal(findSession(snapshot, 'child'), retained);
  const child = useChatStatistics({ sessionId: 'child', sessionList, useProjection: key => projections[key] });
  assert.equal(child.parentSession, 'a');
  assert.equal(child.origin, 'subagent');
  assert.equal(totalOf(child.usage), 160);
  assert.deepEqual(plain(catalogSessions({ items: [base, branch] }).map(row => row.id)), ['a', 'fork']);
  assert.equal(findSession({ items: [base, branch] }, 'fork'), branch);
  assert.deepEqual(plain(catalogSessions({ ids: [], byId: snapshot.byId })), []);
  assert.equal(useSessionRows({ sessionList: { getSnapshot: () => ({ ids: [], byId: {}, phase: 'pending' }) } }).loading, true);
});

test('catalog projection progress requires a coherent current summary and ignores billing completeness', () => {
  assert.equal(currentSummaryReady(projections), true);
  assert.equal(currentSummaryReady({ ...projections, tokenUsageViewCut: undefined }), false);
  assert.equal(currentSummaryReady({ ...projections, tokenUsageViewBilling: { ...owned, asOfSeq: 9 } }), false);
  assert.equal(currentSummaryReady({ ...projections, tokenUsageViewByDay: { ...owned, inheritedEventCount: 1 } }), false);
  assert.equal(currentSummaryReady({ ...projections, tokenUsageViewCut: { ...owned, asOfSeq: 8 } }), false);
  assert.equal(currentSummaryReady({ ...projections, tokenUsageViewCut: { ...owned, owned: false } }), false);
  const snapshot = { phase: 'ready', ids: ['ready', 'pending', 'migration', 'blank'], byId: {
    ready: { id: 'ready', projectionValues: projections },
    pending: { id: 'pending', projectionValues: { tokenUsageByRoute: { routes: eventRoutes } } },
    migration: { id: 'migration', formatStatus: 'migration-required' },
    blank: { id: 'blank', blank: true },
    retained: { id: 'retained' },
  } };
  assert.deepEqual(plain(useSessionRows({ sessionList: { getSnapshot: () => snapshot } }).projectionCoverage), { total: 3, ready: 1, pending: 1 });
  snapshot.projectionsBySession = { ready: { values: {} } };
  assert.deepEqual(plain(useSessionRows({ sessionList: { getSnapshot: () => snapshot } }).projectionCoverage), { total: 3, ready: 0, pending: 2 });
});

test('catalog refresh backs off, coalesces reads, stops after no progress, and permits manual retry', async t => {
  const states = [];
  let resolve, reject, reads = 0;
  const controller = new CatalogProjectionRefresh(() => {
    reads++;
    return new Promise((ok, fail) => { resolve = ok; reject = fail; });
  }, state => states.push(state), [600000, 1200000]);
  t.after(() => controller.dispose());
  const coverage = { total: 5, ready: 1, pending: 4 };
  controller.update(coverage);
  assert.notEqual(controller.timer, undefined);
  const first = controller.run();
  assert.equal(controller.running, true);
  assert.equal(controller.timer, undefined);
  await controller.run(true);
  assert.equal(reads, 1);
  resolve();
  await first;
  assert.equal(controller.attempt, 1);
  const timer = controller.timer;
  controller.update({ ...coverage });
  assert.equal(controller.timer, timer);
  const second = controller.run();
  reject(new Error('offline'));
  await second;
  assert.equal(states.at(-1).failed, true);
  assert.equal(states.at(-1).paused, true);
  assert.equal(controller.timer, undefined);
  await controller.run();
  assert.equal(reads, 2);
  const manual = controller.run(true);
  assert.equal(reads, 3);
  controller.update({ total: 5, ready: 3, pending: 2 });
  resolve();
  await manual;
  assert.equal(controller.attempt, 0);
  assert.notEqual(controller.timer, undefined);
  controller.update({ total: 5, ready: 5, pending: 0 });
  assert.equal(controller.timer, undefined);
  assert.equal(states.at(-1).paused, false);
  const final = controller.run(true);
  controller.dispose();
  const before = states.length;
  resolve();
  await final;
  assert.equal(states.length, before);
  assert.equal(controller.timer, undefined);
});

test('catalog refresh has an absolute poll budget even when membership changes', async t => {
  let calls = 0;
  const controller = new CatalogProjectionRefresh(async () => { calls++; }, () => {}, [600000]);
  t.after(() => controller.dispose());
  for (let i = 1; i <= 42; i++) {
    controller.update({ total: 100 + i, ready: i, pending: 100 });
    await controller.run();
  }
  assert.equal(calls, 40);
  assert.equal(controller.timer, undefined);
});

test('RC5 full projection store supplies a coherent detail without reviving missing summary keys', () => {
  const base = { id: 'a', projectionValues: projections };
  const full = { ...projections, tokenUsageViewTurns: { ...owned, total: count(160, 2), turns: {} } };
  const snapshot = { projectionsBySession: { a: { state: 'ready', values: full } } };
  const initial = projectRow(base, listProjectionValues(null, base));
  const refreshed = projectRow(base, listProjectionValues(snapshot, base), initial);
  assert.equal(initial.eventTurns, undefined);
  assert.equal(refreshed.eventTurns, full.tokenUsageViewTurns);
  assert.equal(turnAccountingInput(refreshed).asOfSeq, 17);
  assert.equal(projectRow(base, listProjectionValues(snapshot, base), refreshed), refreshed);
  const { tokenUsageViewByDay, ...incomplete } = full;
  const pending = { projectionsBySession: { a: { state: 'loading', values: incomplete } } };
  const partial = projectRow(base, listProjectionValues(pending, base));
  assert.equal(partial.sources.day, undefined);
  assert.equal(accountingInputForRow(partial), undefined);
  const chat = useChatStatistics({ sessionId: 'a', sessionList: { getSnapshot: () => ({ byId: { a: base }, ...snapshot }) },
    useProjection: key => incomplete[key] });
  assert.equal(chat.sources.day, undefined);
  assert.equal(accountingInputForRow(chat), undefined);
});

test('summary replaces Buddy owned counters, never includes children, and keeps currency and credits separate', () => {
  const merged = mergeAccountingSummary(row(), ledger());
  assert.equal(totalOf(merged.usage), 120);
  assert.equal(merged.requestCount, 3);
  assert.equal(merged.tokenCount, 2);
  assert.equal(merged.accountingCoverage.complete, false); // ordinary events are partial
  assert.equal(totalOf(mergeDayUsage([merged])[0].tokens), 120);
  assert.equal(mergeRouteUsage([merged]).find(route => route.model === buddy.model).billing.length, 1);
  const amounts = mergeBilling([merged]);
  assert.equal(amounts.find(bucket => bucket.unit === 'USD').actual, 0.2);
  assert.equal(amounts.find(bucket => bucket.key === 'credit:wb-cn').actual, 7);
  assert.equal(amounts.find(bucket => bucket.key === 'credit:wb-cn').unallocated, 3);
  const scoped = scopeSessionRow(merged, { day, model: buddy.model, source: '' }, { from: null, to: Infinity });
  assert.equal(totalOf(scoped.usage), 80);
  assert.equal(scoped.requestCount, 2);
  assert.equal(scoped.lifetime, merged);
  assert.equal(mergeBilling([scoped])[0].actual, 7);
});

test('partial, ambiguous, stale and missing ledgers retain conservative event references', () => {
  const partial = mergeAccountingSummary(row(), ledger({ complete: false, reason: 'history-incomplete' }));
  assert.equal(totalOf(partial.usage), 120);
  assert.equal(totalOf(partial.eventReference.routes[0].tokens), 120);
  const ambiguous = mergeAccountingSummary(row(), ledger({ complete: false, reason: 'replacement-ambiguous' }));
  assert.equal(totalOf(ambiguous.usage), 80);
  assert.equal(ambiguous.billing.total.length, 1);
  assert.ok(ambiguous.eventReference);
  const stale = mergeAccountingSummary(row(), { ...ledger(), asOfSeq: 16 });
  assert.equal(totalOf(stale.usage), 160);
  assert.equal(stale.accountingState, 'unavailable');
  const noFacts = ledger({ complete: false });
  noFacts.own = { requestCount: 0, tokenCount: 0, tokens: nativeTokens(0), billing: [] };
  assert.equal(totalOf(mergeAccountingSummary(row(), noFacts).usage), 160);
  assert.equal(knownTokens({ tokens: nativeTokens(0), tokenCount: 0 }), undefined);
  assert.equal(totalOf(knownTokens({ tokens: nativeTokens(0), tokenCount: 1 })), 0);
});

test('turn merges preserve inherited history when ledger lineage coverage is incomplete', () => {
  const event = { ...count(160, 2), byRoute: eventRoutes, billing: eventBills, inherited: true,
    coverage: { complete: false, reason: 'event-log-partial' } };
  const partial = { ...ledger().own, coverage: { complete: false, reason: 'fork-owner-unresolved' }, children: [] };
  const merged = mergeAccountingTurn(event, partial, event.billing, { complete: true });
  assert.equal(totalOf(merged.tokens), 120);
  assert.equal(merged.coverage.complete, false);
  assert.equal(totalOf(merged.eventReference.tokens), 160);
  assert.equal(merged.inherited, true);
  const empty = { ...partial, requestCount: 0, tokenCount: 0, tokens: nativeTokens(0), billing: [] };
  assert.equal(totalOf(mergeAccountingTurn(event, empty, event.billing, { complete: true }).tokens), 160);
  assert.equal(totalOf(mergeAccountingTurn(event, undefined, event.billing, { complete: true }).tokens), 160);
});

test('RC5 and RC1 client activates with stock slots and optional accounting RPC', async () => {
  let plugin;
  const window = { __ModuleLoader__: { load: ({ factory }) => {
    plugin = factory(name => {
      assert.ok(['react', 'react-dom'].includes(name));
      return {};
    });
  } } };
  runInNewContext(readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8'), {
    window, AbortController, setTimeout, clearTimeout, setInterval, clearInterval,
  });
  const calls = [];
  const rpc = { call: async (...args) => { calls.push(args); return { ok: true, value: revision() }; } };
  for (const connection of [{}, { rpc }]) {
    const entries = new Map();
    const stock = ['main', 'sidebar.panellist', 'conversation.composer.dock', 'conversation.chat.turnTail'];
    const slots = {
      inject(name, register) { if (stock.includes(name)) register(); },
      register(options) { entries.set(options.name, options); },
    };
    const opened = [];
    const sessions = { list: {} };
    const services = { slots, sessions, connection, locale: {}, uiWorkspace: { openSession: id => opened.push(id) } };
    assert.ok(plugin.inject.every(name => name in services));
    plugin.apply({ ...services, get: name => name === 'configForms' ? {} : services[name], effect() {} });
    assert.deepEqual([...entries.keys()].sort(), stock.sort());
    assert.equal(entries.get('main').key, entries.get('sidebar.panellist').id);
    const panel = entries.get('main').inject();
    assert.equal(panel.sessionService, sessions);
    assert.equal(panel.sessionList, sessions.list);
    panel.openSession('test-session');
    assert.deepEqual(opened, ['test-session']);
    for (const slot of ['conversation.composer.dock', 'conversation.chat.turnTail']) {
      const chat = entries.get(slot).inject();
      assert.equal(chat.sessionList, sessions.list);
      assert.equal(chat.accountingClient, panel.accountingClient);
    }
    if (!connection.rpc) {
      assert.equal(panel.accountingClient, undefined);
      continue;
    }
    const { signal } = new AbortController();
    const value = await panel.accountingClient.rpc('usage.accountingRevision.v1', {}, signal);
    assert.deepEqual(value, revision());
    assert.deepEqual(calls, [['/buddy-switch', 'usage.accountingRevision.v1', {}, signal]]);
    panel.accountingClient.dispose();
  }
});

test('chat fallback keeps native usage and follows the elected independent bridge with visible native tokens', () => {
  const entries = new Map();
  let elected = [];
  const composer = 'conversation.composer.usage.details';
  const dock = 'conversation.composer.dock';
  const slots = {
    inject: (_name, register) => register(),
    subscribe: () => () => {}, getVersion: () => 1,
    entriesOfSlot: name => name === composer ? elected : [],
    register: (options, component) => entries.set(options.name, { options, component }),
  };
  installChatBilling({ slots, sessions: { list: {} } });
  const bridge = entries.get(composer);
  const stock = entries.get(dock);
  assert.equal(stock.options.id, 'dsh-token-usage-view/billing');
  assert.equal(bridge.options.id, stock.options.id);
  const props = { useProjection: () => tokens(5) };
  assert.ok(stock.component(props));
  elected = [{ options: { id: 'another-plugin' } }];
  assert.ok(stock.component(props));
  elected = [bridge];
  assert.equal(stock.component(props), null);
  assert.ok(stock.component({ useProjection: () => tokens(0) }));
  assert.ok(stock.component({ useProjection: () => undefined }));
});
