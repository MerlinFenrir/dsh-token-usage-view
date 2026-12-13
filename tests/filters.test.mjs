/**
 * 客户端筛选、数据合并与格式化的测试。
 *
 * `src/*.js` 是拼接进工厂闭包的模块，没有 `export`。因此这里按构建顺序把它们
 * 拼成一个脚本在 `vm` 里执行，再把需要的函数收集出来——测的是真实源码，
 * 不是一份可能脱节的副本。
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

/** 按依赖顺序拼接客户端模块。 */
const FILES = ['05-constants.js', '10-format.js', '15-unit.js', '20-usage.js', '25-source.js',
  '30-filters.js', '36-accounting-cache.js', '40-data.js', '42-tree.js'];

/** 把模块拼成脚本并取出被测函数。 */
function loadClient(localStorage = { getItem: () => null, setItem: () => {} }) {
  const code = FILES.map((name) => readFileSync(join(root, 'src', name), 'utf8')).join('\n\n');
  const exported = `
;globalThis.__api = {
  scopeSessionRow, matchesScopedFilters, enumerateModels, enumerateSources, mergeBilling, mergeRouteUsage, mergeDayUsage,
  windowOf, sourceLabelKey, formatAmount, formatCompact,
  treeOrder, sortRows, filtersDirty, freshFilters, resetFilters, normalizeFilters, loadFilters, saveFilters,
  readBuckets, totalOf, addUsage, cacheReadRate, clipDaysToWindow, projectRow, depthOf,
};`;
  const sandbox = {
    console, Date, Math, JSON, Intl, Set, Map, Array, Object, Number, String, Boolean, Symbol, RegExp,
    window: { localStorage },
  };
  sandbox.globalThis = sandbox;
  createContext(sandbox);
  runInContext(code + exported, sandbox);
  return sandbox.__api;
}

const api = loadClient();

/** 构造一个桶记录。 */
const tokens = (input, read, write, output) => ({
  uncachedInputTokens: input,
  cacheReadTokens: read,
  cacheWriteTokens: write,
  outputTokens: output,
});

const DAY_MS = 86400000;
const USAGE_DAY = 20711;
const USAGE_TIME = USAGE_DAY * DAY_MS;
const NOW = USAGE_TIME + DAY_MS;

/** 构造一个会话行。 */
function rowOf(overrides = {}) {
  const usage = tokens(1000, 500, 0, 100);
  const route = { provider: 'buddy-switch', model: 'wb-cn:flash', tokens: usage };
  const bill = { provider: route.provider, model: route.model, unit: 'credit', actual: 5.5, override: 0, estimate: 0,
    actualCount: 2, overrideCount: 0, estimateCount: 0, missing: 0 };
  return {
    id: 'a',
    title: 'Buddy 会话',
    cwd: '/x',
    updatedAt: USAGE_TIME,
    parentSession: null,
    archived: false,
    usage,
    routes: [route],
    dayUsage: { days: [{ day: USAGE_DAY, tokens: usage }] },
    routeDayUsage: { days: [{ day: USAGE_DAY, routes: [route] }] },
    billing: { total: [bill], days: [{ day: USAGE_DAY, billing: [bill] }], turns: {}, branched: false },
    ...overrides,
  };
}

const base = api.freshFilters();

/** 与面板使用相同的筛选顺序。 */
function matches(row, filters = base, now = NOW) {
  const window = api.windowOf(filters.range, now);
  return api.matchesScopedFilters(api.scopeSessionRow(row, filters, window), filters, window);
}

test('时间档位换算出正确窗口', () => {
  assert.equal(api.windowOf('all', NOW).from, null);
  assert.equal(api.windowOf('7d', NOW).from, NOW - 7 * DAY_MS);
  assert.equal(api.windowOf('30d', NOW).from, NOW - 30 * DAY_MS);
});

test('默认筛选能匹配任意会话', () => {
  assert.equal(matches(rowOf()), true);
});

test('按来源筛选只保留该来源', () => {
  const row = rowOf();
  assert.equal(matches(row, { ...base, source: 'buddy-switch' }), true);
  assert.equal(matches(row, { ...base, source: 'openai' }), false);
});

test('按模型筛选只保留该模型', () => {
  const row = rowOf();
  assert.equal(matches(row, { ...base, model: 'wb-cn:flash' }), true);
  assert.equal(matches(row, { ...base, model: 'gpt-6.2-sol' }), false);
});

test('模型与来源需要命中同一路由', () => {
  const row = rowOf();
  row.routes.push({ provider: 'openai', model: 'gpt-6.2-sol', tokens: tokens(1, 0, 0, 0) });
  assert.equal(matches(row, { ...base, model: 'wb-cn:flash', source: 'buddy-switch' }), true);
  assert.equal(matches(row, { ...base, model: 'wb-cn:flash', source: 'openai' }), false);
});

test('按日筛选只保留该日有用量的会话', () => {
  const row = rowOf();
  assert.equal(matches(row, { ...base, day: USAGE_DAY }), true);
  assert.equal(matches(row, { ...base, day: USAGE_DAY + 1 }), false);
});

test('查询词不区分大小写，匹配标题和工作目录', () => {
  const row = rowOf({ cwd: '/Work/Usage' });
  assert.equal(matches(row, { ...base, query: 'buddy' }), true);
  assert.equal(matches(row, { ...base, query: '/work/usage' }), true);
  assert.equal(matches(row, { ...base, query: '不存在' }), false);
});

test('仅有用量筛选保留 Token 或计费记录', () => {
  const filters = { ...base, usedOnly: true };
  const empty = rowOf({ usage: tokens(0, 0, 0, 0), routes: [], dayUsage: undefined, routeDayUsage: undefined, billing: undefined });
  assert.equal(matches(empty, filters), false);
  assert.equal(matches(rowOf({ billing: undefined }), filters), true);
  assert.equal(matches({ ...empty, billing: rowOf().billing }, filters), true);
});

test('从旧存储读取 topLevelOnly 并保留其筛选和持久化行为', () => {
  const key = 'dsh-token-usage-view.filters.v1';
  const oldFilters = {
    topLevelOnly: true,
    cwd: '/x',
    trendDays: 30,
    showBuckets: true,
    columnWidths: { session: 280 },
    savedViews: [{ name: '旧视图', snapshot: { cwd: '/x', topLevelOnly: true } }],
  };
  const stored = new Map([[key, JSON.stringify(oldFilters)]]);
  const client = loadClient({
    getItem: storageKey => stored.get(storageKey) ?? null,
    setItem: (storageKey, value) => stored.set(storageKey, value),
  });
  const filters = client.loadFilters();
  const parent = rowOf({ id: 'p' });
  const child = rowOf({ id: 'c', parentSession: 'p' });
  assert.equal(filters.topLevelOnly, true);
  assert.equal(matches(parent, filters), true);
  assert.equal(matches(child, filters), false);
  assert.equal(matches(child), true);
  assert.equal(filters.cwd, '/x');
  assert.equal(filters.trendDays, 30);
  assert.equal(filters.showBuckets, true);
  assert.equal(filters.columnWidths.session, 280);
  assert.equal(filters.savedViews[0].snapshot.topLevelOnly, true);
  assert.equal(filters.savedViews[0].snapshot.cwd, '/x');
  client.saveFilters(filters);
  assert.deepEqual(client.loadFilters(), filters);
});

test('时间窗口按用量日裁剪会话', () => {
  const filters = { ...base, range: '7d' };
  const row = rowOf();
  assert.equal(matches(row, filters), true);
  const later = NOW + 7 * DAY_MS;
  assert.equal(matches({ ...row, updatedAt: later }, filters, later), false);
});

test('模型与来源从数据动态枚举，不预设清单', () => {
  const rows = [rowOf(), rowOf({ id: 'b', routes: [{ provider: 'openai', model: 'gpt-6.2-sol', tokens: tokens(1, 0, 0, 0) }] })];
  // 跨 vm 上下文的数组原型不同，先转成本上下文的普通数组再比较。
  assert.deepEqual(Array.from(api.enumerateModels(rows)), ['gpt-6.2-sol', 'wb-cn:flash']);
  assert.deepEqual(Array.from(api.enumerateSources(rows)), ['buddy-switch', 'openai']);
});

test('计费按单位分桶，积分与金额分成两行', () => {
  const rows = [
    rowOf(),
    rowOf({
      id: 'b',
      billing: {
        total: [{ provider: 'openai', model: 'gpt-6.2-sol', unit: 'USD', actual: 0, override: 0, estimate: 1.25, actualCount: 0, overrideCount: 0, estimateCount: 3, missing: 0 }],
        turns: {},
        branched: false,
      },
    }),
  ];
  const buckets = api.mergeBilling(rows);
  assert.equal(buckets.length, 2);
  const credit = buckets.find((bucket) => bucket.unit === 'credit');
  const usd = buckets.find((bucket) => bucket.unit === 'USD');
  assert.equal(credit.actual, 5.5);
  assert.equal(usd.estimate, 1.25);
  assert.equal(credit.actualCount, 2);
  assert.equal(usd.estimateCount, 3);
});

test('实际汇总路径按币种和积分区域隔离，未分配积分只计一次', () => {
  const charge = (unit, actual, fields) => ({ unit, actual, actualCount: 1, ...fields });
  const rows = [
    { billing: { total: [charge('USD', 1), charge('CNY', 2), charge('credit', 3, { model: 'wb-cn:x' })] } },
    { billing: { total: [charge('USD', 4), charge('credit', 5, { namespace: 'wb-global' }),
      charge('credit', 6, { namespace: 'trae-cn', unallocated: 6 }), charge('credit', 7, { namespace: 'wb-cn' })] } },
  ];
  const totals = input => Object.fromEntries(api.mergeBilling(input).map(b => [b.key, [b.actual, b.actualCount, b.unallocated]]));
  const expected = {
    USD: [5, 2, 0], CNY: [2, 1, 0], 'credit:wb-cn': [10, 2, 0],
    'credit:wb-global': [5, 1, 0], 'credit:trae-cn': [6, 1, 6],
  };
  assert.deepEqual(totals(rows), expected);
  assert.deepEqual(totals(rows.toReversed()), expected);
});

test('非法或无计数的金额不冒充实报零', () => {
  const total = [NaN, Infinity, -1, undefined, '0'].map(actual => ({ unit: 'CNY', actual, actualCount: 1 }));
  total.push({ unit: 'CNY', actual: 9, actualCount: 0 });
  const read = () => api.mergeBilling([{ billing: { total } }])[0];
  assert.equal(read().actualCount, 0);
  total.push({ unit: 'CNY', actual: 0, actualCount: 1 });
  assert.equal(read().actualCount, 1);
  assert.equal(read().actual, 0);
});

test('同单位的多会话合计相加', () => {
  const rows = [rowOf(), rowOf({ id: 'b' })];
  const buckets = api.mergeBilling(rows);
  assert.equal(buckets.length, 1);
  assert.equal(buckets[0].actual, 11);
});

test('来源标签键区分三类', () => {
  assert.equal(api.sourceLabelKey('credit'), 'source.credit');
  assert.equal(api.sourceLabelKey('unknown'), 'source.tokenOnly');
  assert.equal(api.sourceLabelKey('USD'), 'source.money');
});

test('金额格式化按量级自适应精度', () => {
  assert.equal(api.formatAmount(5.5, 'credit'), '5.50 积分');
  assert.equal(api.formatAmount(12.3456, 'USD'), 'USD 12.35');
  assert.equal(api.formatAmount(0.001234, 'USD'), 'USD 0.001234');
});

test('紧凑数字格式化', () => {
  assert.equal(api.formatCompact(999), '999');
  assert.equal(api.formatCompact(1500), '1.5K');
  assert.equal(api.formatCompact(1200000), '1.20M');
});

test('桶读取对缺失字段补零', () => {
  const plain = (value) => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(api.readBuckets({ uncachedInputTokens: 5 })), tokens(5, 0, 0, 0));
  assert.deepEqual(plain(api.readBuckets(null)), tokens(0, 0, 0, 0));
  assert.deepEqual(plain(api.readBuckets({ uncachedInputTokens: -5 })), tokens(0, 0, 0, 0));
});

test('合计与相加', () => {
  assert.equal(api.totalOf(tokens(1, 2, 3, 4)), 10);
  assert.deepEqual(JSON.parse(JSON.stringify(api.addUsage(tokens(1, 0, 0, 0), tokens(0, 2, 0, 0)))), tokens(1, 2, 0, 0));
});

test('缓存命中率排除缓存写', () => {
  // 读 500 / (输入 1000 + 读 500) = 1/3
  assert.equal(api.cacheReadRate(tokens(1000, 500, 0, 0)), 500 / 1500);
  assert.equal(api.cacheReadRate(tokens(0, 0, 0, 0)), null);
});

test('筛选脏检查只认筛选字段', () => {
  assert.equal(api.filtersDirty(api.freshFilters()), false);
  assert.equal(api.filtersDirty({ ...api.freshFilters(), source: 'openai' }), true);
  assert.equal(api.filtersDirty({ ...api.freshFilters(), view: 'sessions' }), false);
});

test('重置筛选保留展示偏好', () => {
  const dirty = { ...api.freshFilters(), source: 'openai', view: 'sessions', trendDays: 30 };
  const reset = api.resetFilters(dirty);
  assert.equal(reset.source, '');
  assert.equal(reset.view, 'sessions');
  assert.equal(reset.trendDays, 30);
});

test('规范化筛选拒绝非法值并回退默认', () => {
  const normalized = api.normalizeFilters({ range: 'bogus', sortKey: 'nope', model: 42, source: null, day: 'x' });
  assert.equal(normalized.range, 'all');
  assert.equal(normalized.sortKey, 'total');
  assert.equal(normalized.model, '');
  assert.equal(normalized.source, '');
  assert.equal(normalized.day, null);
});

test('规范化筛选迁移旧档位 today', () => {
  assert.equal(api.normalizeFilters({ range: 'today' }).range, '7d');
});

test('规范化筛选丢弃非对象输入', () => {
  assert.equal(api.normalizeFilters(null), undefined);
  assert.equal(api.normalizeFilters([]), undefined);
});

test('会话树顺序把子会话排在父之后', () => {
  const parent = rowOf({ id: 'p', title: 'Parent', parentSession: null });
  const child = rowOf({ id: 'c', title: 'Child', parentSession: 'p' });
  const ordered = api.treeOrder([child, parent], base);
  assert.deepEqual(Array.from(ordered, (row) => row.id), ['p', 'c']);
});

test('会话树深度计算', () => {
  const parent = rowOf({ id: 'p', parentSession: null });
  const child = rowOf({ id: 'c', parentSession: 'p' });
  const grandchild = rowOf({ id: 'g', parentSession: 'c' });
  const depths = api.depthOf([parent, child, grandchild]);
  assert.equal(depths.get('p'), 0);
  assert.equal(depths.get('c'), 1);
  assert.equal(depths.get('g'), 2);
});

test('会话树对环不无限循环', () => {
  const a = rowOf({ id: 'a', parentSession: 'b' });
  const b = rowOf({ id: 'b', parentSession: 'a' });
  const ordered = api.treeOrder([a, b], base);
  assert.equal(ordered.length, 2);
});

test('排序按合计降序', () => {
  const small = rowOf({ id: 's', usage: tokens(1, 0, 0, 0), routes: [{ provider: 'x', model: 'y', tokens: tokens(1, 0, 0, 0) }] });
  const large = rowOf({ id: 'l', usage: tokens(100, 0, 0, 0), routes: [{ provider: 'x', model: 'y', tokens: tokens(100, 0, 0, 0) }] });
  assert.deepEqual(Array.from(api.sortRows([small, large], base), (row) => row.id), ['l', 's']);
});

test('按日合并多会话', () => {
  const rows = [rowOf(), rowOf({ id: 'b' })];
  const merged = api.mergeDayUsage(rows);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].day, 20711);
  assert.equal(api.totalOf(merged[0].tokens), 3200);
});

test('按路由合并多会话', () => {
  const rows = [rowOf(), rowOf({ id: 'b' })];
  const merged = api.mergeRouteUsage(rows);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].provider, 'buddy-switch');
});

test('窗口裁剪按日索引过滤', () => {
  const days = [
    { day: 100, tokens: tokens(1, 0, 0, 0) },
    { day: 200, tokens: tokens(1, 0, 0, 0) },
  ];
  const clipped = api.clipDaysToWindow(days, { from: 150 * 86400000, to: 300 * 86400000 }, 0);
  assert.equal(clipped.length, 1);
  assert.equal(clipped[0].day, 200);
});

test('行映射在依赖未变时复用对象', () => {
  const session = { id: 's', title: 'T', cwd: '/x', updatedAt: 1, projections: {} };
  const first = api.projectRow(session, {}, undefined);
  const second = api.projectRow(session, {}, first);
  assert.equal(second, first);
});

test('行映射在统计变化时重建', () => {
  const session = { id: 's', title: 'T', cwd: '/x', updatedAt: 1, projections: {} };
  const first = api.projectRow(session, {}, undefined);
  const changed = { ...session, updatedAt: 2 };
  const second = api.projectRow(changed, {}, first);
  assert.notEqual(second, first);
});

test('计费行缺失 override 字段时补零，不产生 NaN', () => {
  // 旧版计费统计只有 actual/estimate，没有 override。若下游直接相加，
  // undefined 会让结果变成 NaN，界面显示占位符而不是金额。
  const row = rowOf({
    billing: {
      total: [{ provider: 'openai', model: 'gpt-6.2-sol', unit: 'USD', actual: 0, estimate: 2.5, actualCount: 0, estimateCount: 3, missing: 0 }],
      turns: {},
      branched: false,
    },
  });
  const buckets = api.mergeBilling([row]);
  assert.equal(buckets.length, 1);
  assert.equal(buckets[0].override, 0);
  assert.equal(buckets[0].estimate, 2.5);
  // 三态相加必须是有限数。
  assert.ok(Number.isFinite(buckets[0].actual + buckets[0].override + buckets[0].estimate));
});

test('只有缺失计数的行不产生金额', () => {
  const row = rowOf({
    billing: {
      total: [{ provider: 'x', model: 'y', unit: 'money', actual: 0, override: 0, estimate: 0, actualCount: 0, overrideCount: 0, estimateCount: 0, missing: 5 }],
      turns: {},
      branched: false,
    },
  });
  const buckets = api.mergeBilling([row]);
  // 行仍在（用于显示缺失计数），但没有任何金额计数。
  assert.equal(buckets.length, 1);
  assert.equal(buckets[0].actualCount + buckets[0].overrideCount + buckets[0].estimateCount, 0);
  assert.equal(buckets[0].missing, 5);
});

test('计费行对非法数值补零', () => {
  const row = rowOf({
    billing: {
      total: [{ provider: 'x', model: 'y', unit: 'USD', actual: Number.NaN, override: -1, estimate: 3, actualCount: 1, overrideCount: 1, estimateCount: 1, missing: 0 }],
      turns: {},
      branched: false,
    },
  });
  const buckets = api.mergeBilling([row]);
  assert.equal(buckets[0].actual, 0);
  assert.equal(buckets[0].override, 0);
  assert.equal(buckets[0].estimate, 3);
});

test('计费行缺少 unit 时归入 unknown，而不是静默丢弃', () => {
  const row = rowOf({
    billing: { total: [{ provider: 'x', model: 'y', actual: 1, estimate: 0 }], turns: {}, branched: false },
  });
  const buckets = api.mergeBilling([row]);
  // 归入 unknown 而不是丢弃：丢弃会让一笔已知金额凭空消失。
  assert.equal(buckets.length, 1);
  assert.equal(buckets[0].unit, 'unknown');
});
