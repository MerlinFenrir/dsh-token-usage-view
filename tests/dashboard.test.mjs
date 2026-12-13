import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// Only exercise pure functions from the client fragments, without mounting any UI.
const files = ['05-constants', '10-format', '15-unit', '20-usage', '25-source', '30-filters',
  '36-accounting-cache', '40-data', '55-locales', '60-atoms', '65-charts', '70-table', '75-details'];
const source = files.map(name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).join('\n');
const api = runInNewContext(`${source}\n;({ statDayAt, formatMonthLong, formatStatDay, dayInWindow, windowOf,
  clipDaysToWindow, dayIndexOfDate, mergeDayUsage, measuredTotal, calendarUsage, monthSummary, trendSeries, scopeSessionRow,
  panelBand, visibleColumns, billingParts, billingText, bucketBilling, zh, en })`);
const translate = dict => (key, vars) => dict[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
const zh = translate(api.zh);
const en = translate(api.en);
const entry = (day, value) => ({ day, tokenCount: 1, requestCount: 1,
  tokens: { uncachedInputTokens: value, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 } });

test('UTC day indices round-trip across month and year boundaries regardless of browser timezone', () => {
  const instant = Date.parse('2025-12-31T16:00:00Z');
  assert.equal(api.formatStatDay(api.statDayAt(instant, 480)), '2026-01-01');
  assert.equal(api.formatStatDay(api.statDayAt(instant - 1, 480), true), '12-31');
  assert.equal(api.formatStatDay(api.statDayAt(instant, -480)), '2025-12-31');
  assert.equal(api.formatMonthLong(2026, 1), new Intl.DateTimeFormat(undefined,
    { timeZone: 'UTC', year: 'numeric', month: 'long' }).format(Date.UTC(2026, 0, 1)));
});

test('rolling windows select the same dates in calendar, trend and session across leap day', () => {
  const end = api.dayIndexOfDate(2024, 3, 2);
  for (const offset of [-480, 0, 330, 480]) {
    for (const delta of [0, 1, 86399999]) {
      const window = api.windowOf('7d', Date.UTC(2024, 2, 2) - offset * 60000 + delta);
      const days = Array.from({ length: 10 }, (_, n) => entry(end - 8 + n, n));
      const calendar = days.filter(d => api.dayInWindow(d.day, window, offset));
      assert.deepEqual(calendar, days.slice(1, 9));
      assert.deepEqual(api.clipDaysToWindow(days, window, offset), calendar);
      const row = { routes: [], dayUsage: { days }, offsetMinutes: offset };
      const scoped = api.scopeSessionRow(row, { day: null }, window);
      assert.deepEqual(scoped.dayUsage.days, calendar);
      assert.equal(api.measuredTotal(scoped), 36);
    }
  }
});

test('saved day expires on leaving range; invalid or future selections are rejected', () => {
  const now = Date.UTC(2026, 5, 10);
  const day = api.statDayAt(now, 0) - 7;
  assert.equal(api.dayInWindow(day, api.windowOf('7d', now), 0), true);
  assert.equal(api.dayInWindow(day, api.windowOf('7d', now + 86400000), 0), false);
  assert.equal(api.dayInWindow(day, api.windowOf('30d', now + 86400000), 0), true);
  for (const candidate of [null, day + 8, day + 0.5, Number.MAX_SAFE_INTEGER]) {
    assert.equal(api.dayInWindow(candidate, api.windowOf('all', now), 0), false);
  }
});

test('calendar labels distinguish missing, zero and unknown usage without rounding monthly totals', () => {
  const first = api.dayIndexOfDate(2026, 12, 1);
  const byDay = new Map([[first, 0], [first + 1, undefined], [first + 2, 1234567]]);
  assert.equal(api.calendarUsage(byDay, first - 1), '');
  assert.equal(api.calendarUsage(byDay, first), '0');
  assert.equal(api.calendarUsage(byDay, first + 1), '?');
  assert.equal(api.calendarUsage(byDay, first + 2), '1.23M');
  assert.equal(api.monthSummary(byDay, 2026, 12, zh), '1,234,567 Token · 部分未知');
});

test('narrow calendar shortens long decimals without dropping precision from short labels', () => {
  for (const [value, text] of [[undefined, '?'], [0, '0'], [999, '999'], [1234, '1.2K'], [12345, '12K'],
    [123456, '123K'], [1234567, '1.2M'], [9990000, '10M'], [12345678900, '12B']]) {
    assert.equal(api.calendarUsage(new Map([[1, value]]), 1, true), text);
  }
});

test('calendar labels fit a five-character budget and promote rounded units', () => {
  const label = value => api.calendarUsage(new Map([[1, value]]), 1);
  for (const [value, text] of [[999, '999'], [1000, '1K'], [12345, '12.3K'], [999499, '999K'],
    [999500, '1M'], [999999999, '1B'], [12345678900, '12.3B'], [1000000000000, '1T']]) {
    assert.equal(label(value), text);
  }
  for (const value of [Number.MAX_SAFE_INTEGER, ...Array.from({ length: 15 }, (_, i) => 10 ** (i + 1))]) {
    for (const n of [value - 1, value, Math.round(value / 3)]) assert.ok(label(n).length <= 5, label(n));
  }
});

test('monthly totals distinguish measured zero, absent day, bill-only day and partial month', () => {
  const day = api.dayIndexOfDate(2024, 2, 29);
  const days = api.mergeDayUsage([{ dayUsage: { days: [entry(day, 0), entry(day + 2, 1001)] },
    billing: { days: [{ day: day + 1, billing: [{ unit: 'USD', actual: 1, actualCount: 1 }] }] } }]);
  const totals = new Map(days.map(d => [d.day, api.measuredTotal(d)]));
  assert.equal(api.monthSummary(totals, 2024, 1, zh), '无记录');
  assert.equal(api.monthSummary(totals, 2024, 2, zh), '0 Token');
  assert.equal(api.monthSummary(totals, 2024, 3, zh), '1,001 Token · 部分未知');
  totals.delete(day + 2);
  assert.equal(api.monthSummary(totals, 2024, 3, en), 'Unknown tokens');
});

test('trend clips outside peaks, retains zero and breaks across absent and unknown days', () => {
  const days = [entry(0, 100), entry(1, 0), entry(2, 12), { day: 3 }, entry(4, 6), entry(6, 3), entry(7, 200)];
  const series = api.trendSeries(days, 1, 6);
  assert.equal(series.path, 'M0,100L20,0M60,50M100,75');
  assert.equal(series.peak.day, 2);
  assert.equal(series.ceiling, 12);
  assert.equal(api.trendSeries(days, 1, 1).path, 'M50,100');
  assert.equal(api.trendSeries(days, 3, 3).peak, undefined);
});

test('charge lines preserve evidence, currency and credit namespace in both languages', () => {
  const buckets = api.bucketBilling([
    { unit: 'USD', actual: 0, actualCount: 1, override: 3, overrideCount: 1, estimate: 4, estimateCount: 1 },
    { unit: 'CNY', missing: 1 }, { unit: 'credit', namespace: 'wb-cn', pending: 2 },
    { unit: 'credit', namespace: 'wb-global', actual: 7, actualCount: 1, unallocated: 1 },
  ]);
  const parts = Object.fromEntries(buckets.map(b => [b.key, [...api.billingParts(b, zh)]]));
  assert.deepEqual(parts.USD, ['实报 USD 0.00', '配置价 USD 3.00', '估算 USD 4.00']);
  assert.deepEqual(parts.CNY, ['CNY 缺失 1 笔']);
  assert.deepEqual(parts['credit:wb-cn'], ['wb-cn 积分 待结算 2 笔']);
  const global = buckets.find(b => b.namespace === 'wb-global');
  assert.equal(api.billingText(global, en), 'Reported 7.00 wb-global credits · Includes 1.00 wb-global credits unallocated to turns');
});

test('session columns follow panel width and restore bucket preference after narrowing', () => {
  const columns = (width, showBuckets = true) => Array.from(api.visibleColumns({ showBuckets }, api.panelBand(width)), c => c.key);
  const core = ['session', 'total', 'source', 'cost', 'updated'];
  for (const width of [0, 320, 390, 430, 599.99]) assert.deepEqual(columns(width), ['session']);
  for (const width of [600, 768, 999.99]) assert.deepEqual(columns(width), core);
  for (const width of [1000, 1366, 1600, 1920, 2560, 3840]) {
    assert.deepEqual(columns(width, false), core);
    assert.deepEqual(columns(width), [...core, 'share', 'input', 'cacheRead', 'cacheWrite', 'output']);
  }
});
