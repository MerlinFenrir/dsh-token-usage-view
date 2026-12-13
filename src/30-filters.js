/**
 * 筛选：三个正交维度 + 持久化。
 *
 *   时间   all / 7d / 30d
 *   模型   从统计里动态枚举，空串表示全部
 *   来源   从统计里动态枚举，空串表示全部
 *
 * 日历自身另有按日/月/年的导航，那是**视图游标**而不是筛选：
 * 翻月不应改变统计范围，否则用户会以为数字在跳动。
 */

/**
 * 一份完整可用的筛选集：默认值加一张空的列宽表。
 *
 * `columnWidths` 需要自己的空对象，而不是共享 `DEFAULT_FILTERS` 里的引用——
 * 把拖动后的宽度写进去绝不能改动下一次读取用的默认值。
 * @returns 新的筛选对象。
 */
function freshFilters() {
  return { ...DEFAULT_FILTERS, columnWidths: {}, savedViews: [] };
}

/**
 * 读取列宽表，丢弃未知列与非数值宽度。
 * @param value - 候选映射。
 * @returns 新的列宽表，或 undefined 表示不是合法映射。
 */
function readColumnWidths(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const next = {};
  const known = new Set(COLUMNS.map((column) => column.key));
  for (const [key, width] of Object.entries(value)) {
    if (!known.has(key)) continue;
    if (typeof width !== 'number' || !Number.isFinite(width)) continue;
    next[key] = clampColumnWidth(Math.round(width));
  }
  return next;
}

/**
 * 把列宽夹到允许范围。
 * @param width - 像素宽度。
 * @returns 夹取后的宽度。
 */
function clampColumnWidth(width) {
  return Math.min(COLUMN_WIDTH_LIMITS.max, Math.max(COLUMN_WIDTH_LIMITS.min, width));
}

/**
 * 规范化视图名：去空白后 1–32 字符。
 * @param value - 原始输入。
 * @returns 合法名称，或 undefined。
 */
function normalizeViewName(value) {
  if (typeof value !== 'string') return undefined;
  const name = value.trim();
  if (name.length < 1 || name.length > SAVED_VIEW_NAME_MAX) return undefined;
  return name;
}

/**
 * 规范化一份已保存的视图。
 * @param value - 候选值。
 * @returns 规范化后的视图，或 undefined。
 */
function readSavedView(value) {
  if (value === null || typeof value !== 'object') return undefined;
  const name = normalizeViewName(value.name);
  if (name === undefined) return undefined;
  const snapshot = value.snapshot;
  if (snapshot === null || typeof snapshot !== 'object') return undefined;
  const widths = readColumnWidths(snapshot.columnWidths);
  return {
    name,
    snapshot: {
      range: RANGES.includes(snapshot.range) ? snapshot.range : DEFAULT_FILTERS.range,
      cwd: typeof snapshot.cwd === 'string' ? snapshot.cwd : '',
      sortKey: SORT_KEYS.includes(snapshot.sortKey) ? snapshot.sortKey : DEFAULT_FILTERS.sortKey,
      sortDesc: typeof snapshot.sortDesc === 'boolean' ? snapshot.sortDesc : DEFAULT_FILTERS.sortDesc,
      topLevelOnly: snapshot.topLevelOnly === true,
      usedOnly: snapshot.usedOnly === true,
      model: typeof snapshot.model === 'string' ? snapshot.model : '',
      source: typeof snapshot.source === 'string' ? snapshot.source : '',
      day: Number.isSafeInteger(snapshot.day) ? snapshot.day : null,
      columnWidths: widths ?? {},
    },
  };
}

/**
 * 读取已保存视图数组，丢弃非法项并截到上限。
 * @param value - 候选数组。
 * @returns 视图数组。
 */
function readSavedViews(value) {
  if (!Array.isArray(value)) return [];
  const views = [];
  for (const entry of value) {
    const view = readSavedView(entry);
    if (view === undefined) continue;
    // 同名视图只保留最后一个，避免恢复时出现歧义。
    const existing = views.findIndex((candidate) => candidate.name === view.name);
    if (existing >= 0) views.splice(existing, 1);
    views.push(view);
    if (views.length >= SAVED_VIEW_LIMIT) break;
  }
  return views;
}

/**
 * 规范化任意来源的筛选值。
 *
 * 逐字段校验并回退到默认值：一个被手工编辑过的 localStorage 值不应让面板白屏。
 * @param value - 候选值。
 * @returns 可用的筛选对象，或 undefined 表示完全不可用。
 */
function normalizeFilters(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const next = freshFilters();
  if (typeof value.query === 'string') next.query = value.query;
  // `today` 是旧版本的档位，已并入 7d。
  const range = value.range === 'today' ? '7d' : value.range;
  if (RANGES.includes(range)) next.range = range;
  if (typeof value.cwd === 'string') next.cwd = value.cwd;
  if (SORT_KEYS.includes(value.sortKey)) next.sortKey = value.sortKey;
  if (typeof value.sortDesc === 'boolean') next.sortDesc = value.sortDesc;
  if (typeof value.topLevelOnly === 'boolean') next.topLevelOnly = value.topLevelOnly;
  if (typeof value.usedOnly === 'boolean') next.usedOnly = value.usedOnly;
  if (typeof value.model === 'string') next.model = value.model;
  if (typeof value.source === 'string') next.source = value.source;
  if (Number.isSafeInteger(value.day)) next.day = value.day;
  if (VIEWS.includes(value.view)) next.view = value.view;
  if (TREND_RANGES.includes(value.trendDays)) next.trendDays = value.trendDays;
  if (typeof value.showBuckets === 'boolean') next.showBuckets = value.showBuckets;
  const widths = readColumnWidths(value.columnWidths);
  if (widths !== undefined) next.columnWidths = widths;
  next.savedViews = readSavedViews(value.savedViews);
  return next;
}

/**
 * 读取持久化的筛选，或默认值。
 * @returns 筛选对象。
 */
function loadFilters() {
  try {
    const raw = window.localStorage.getItem(FILTER_KEY);
    if (raw === null) return freshFilters();
    return normalizeFilters(JSON.parse(raw)) ?? freshFilters();
  } catch {
    return freshFilters();
  }
}

/**
 * 持久化筛选。失败只丢失偏好，不影响使用。
 * @param filters - 筛选对象。
 */
function saveFilters(filters) {
  try {
    window.localStorage.setItem(FILTER_KEY, JSON.stringify(filters));
  } catch {
    /* 隐私模式或配额用尽：面板继续工作，只是不记住偏好 */
  }
}

/**
 * 是否有任何**筛选**偏离默认值。
 *
 * 列宽、视图、动画等展示偏好不计入：重置按钮只应清除筛选。
 * @param filters - 筛选对象。
 * @returns 有偏离时为真。
 */
function filtersDirty(filters) {
  return (
    filters.query !== DEFAULT_FILTERS.query ||
    filters.range !== DEFAULT_FILTERS.range ||
    filters.cwd !== DEFAULT_FILTERS.cwd ||
    filters.topLevelOnly !== DEFAULT_FILTERS.topLevelOnly ||
    filters.usedOnly !== DEFAULT_FILTERS.usedOnly ||
    filters.model !== DEFAULT_FILTERS.model ||
    filters.source !== DEFAULT_FILTERS.source ||
    filters.day !== DEFAULT_FILTERS.day
  );
}

/**
 * 重置筛选，保留展示偏好。
 * @param filters - 当前筛选。
 * @returns 重置后的筛选。
 */
function resetFilters(filters) {
  return {
    ...freshFilters(),
    columnWidths: { ...filters.columnWidths },
    savedViews: filters.savedViews,
    view: filters.view,
    trendDays: filters.trendDays,
    showBuckets: filters.showBuckets,
  };
}

/**
 * 时间窗口的起止时刻。
 *
 * `all` 不设下界，由调用方自行决定用生命周期总量还是全部日统计。
 * @param range - 时间档位。
 * @param now - 当前时刻，便于测试注入。
 * @returns `{ from, to }`，`from` 为 null 表示不限。
 */
function windowOf(range, now = Date.now()) {
  const to = now;
  if (range === '7d') return { from: to - 7 * DAY_MS, to };
  if (range === '30d') return { from: to - 30 * DAY_MS, to };
  return { from: null, to };
}

/** 筛选已按日及路由截取的会话，确保表格与概览采用同一份统计。 */
function matchesScopedFilters(row, filters, window) {
  if (filters.topLevelOnly && row.parentSession !== null) return false;
  if ((filters.usedOnly || filters.day !== null || filters.model || filters.source || window.from !== null) && !rowHasFacts(row)) return false;
  if (filters.query && !`${row.title ?? ''} ${row.cwd ?? ''}`.toLowerCase().includes(filters.query.toLowerCase())) return false;
  return true;
}

/**
 * 按排序键比较两个会话行。
 * @param left - 左行。
 * @param right - 右行。
 * @param key - 排序键。
 * @returns 比较结果。
 */
function compareRows(left, right, key) {
  if (key === 'title') return (left.title ?? '').localeCompare(right.title ?? '');
  if (key === 'recent') return (left.updatedAt ?? 0) - (right.updatedAt ?? 0);
  if (key === 'cacheReadRate') return (cacheReadRate(left.usage) ?? -1) - (cacheReadRate(right.usage) ?? -1);
  if (key === 'input') return left.usage.uncachedInputTokens - right.usage.uncachedInputTokens;
  if (key === 'cacheRead') return left.usage.cacheReadTokens - right.usage.cacheReadTokens;
  if (key === 'cacheWrite') return left.usage.cacheWriteTokens - right.usage.cacheWriteTokens;
  if (key === 'output') return left.usage.outputTokens - right.usage.outputTokens;
  return totalOf(left.usage) - totalOf(right.usage);
}

/**
 * 对会话行排序。
 * @param rows - 行数组。
 * @param filters - 筛选（读取 `sortKey` 与 `sortDesc`）。
 * @returns 新的已排序数组。
 */
function sortRows(rows, filters) {
  const direction = filters.sortDesc ? -1 : 1;
  return [...rows].sort((left, right) => compareRows(left, right, filters.sortKey) * direction);
}

/**
 * 从行集合里动态枚举出现过的模型。
 *
 * 不预设清单：模型来自实际数据，这样新接的模型自动出现。
 * @param rows - 会话行。
 * @returns 模型 id 的升序数组。
 */
function enumerateModels(rows) {
  const models = new Set();
  for (const row of rows) {
    if (row.routes === undefined) continue;
    for (const route of row.routes) models.add(route.model);
  }
  return [...models].sort((left, right) => left.localeCompare(right));
}

/**
 * 从行集合里动态枚举出现过的来源。
 * @param rows - 会话行。
 * @returns provider 键的升序数组。
 */
function enumerateSources(rows) {
  const sources = new Set();
  for (const row of rows) {
    if (row.routes === undefined) continue;
    for (const route of row.routes) sources.add(route.provider);
  }
  return [...sources].sort((left, right) => left.localeCompare(right));
}
