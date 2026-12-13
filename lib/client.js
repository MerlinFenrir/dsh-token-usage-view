// 生成文件 —— 请勿编辑。
// 源码：src/*.js。重新生成：node scripts/build.mjs
// 产物一致性由 scripts/verify.mjs 检查。
window.__ModuleLoader__.load({
	id: "dsh-token-usage-view",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		/**
		 * 模块引导：本产物允许解析的模块表。
		 *
		 * 这些请求是 shell 冻结模块表里的平台种子词（React 与静态 UI 库），
		 * 因此本包不声明 `dsh.client.external`——声明它需要一条 boot-graph 记录，
		 * 而种子模块由基线表本身应答。
		 */
		const react = require('react');
		const { createPortal } = require('react-dom');

		/** 简写：本产物全程用它构造元素。 */
		const h = react.createElement;

		/**
		 * 插件级常量。
		 *
		 * 所有持久化键都带包名前缀，因此本插件与旧插件 `dsh-token-usage-panel`
		 * 可以同时安装而不会互相覆盖用户偏好。
		 */

		/** 本插件拥有的语言资源命名空间。 */
		const NS = 'tokenUsageView';

		/** 侧栏入口与主面板共用的 id。 */
		const PANEL_ID = 'token-usage-view';

		/** 每页会话数。 */
		const PAGE_SIZE = 20;

		/** 一天的毫秒数。 */
		const DAY_MS = 86400000;

		/** 筛选支持的时间档位。日历自身另有日/月/年导航，不在此列。 */
		const RANGES = ['all', '7d', '30d'];

		/** 顶部时间档位按钮的展示顺序。 */
		const HEADER_RANGES = ['7d', '30d', 'all'];

		/** 两个视图。 */
		const VIEWS = ['overview', 'sessions'];

		/** 趋势图可选的天数。 */
		const TREND_RANGES = [7, 30];

		/** 表格可排序的字段。 */
		const SORT_KEYS = ['total', 'input', 'cacheRead', 'cacheWrite', 'output', 'title', 'recent'];

		/** 表格中属于 token 桶的列。 */
		const BUCKET_COLUMN_KEYS = new Set(['share', 'input', 'cacheRead', 'cacheWrite', 'output']);

		/** 表格列定义。`hideBelow` 的列在窄视口下隐藏。 */
		const COLUMNS = [
		  { key: 'session', labelKey: 'col.session', sortKey: 'title', className: 'dshTuv_colSession' },
		  { key: 'total', labelKey: 'col.total', sortKey: 'total' },
		  { key: 'source', labelKey: 'col.source' },
		  { key: 'cost', labelKey: 'col.cost' },
		  { key: 'updated', labelKey: 'col.updated', sortKey: 'recent' },
		  { key: 'share', labelKey: 'col.share', hideBelow: true },
		  { key: 'input', labelKey: 'col.input', sortKey: 'input', hideBelow: true },
		  { key: 'cacheRead', labelKey: 'col.cacheRead', sortKey: 'cacheRead', hideBelow: true },
		  { key: 'cacheWrite', labelKey: 'col.cacheWrite', sortKey: 'cacheWrite', hideBelow: true },
		  { key: 'output', labelKey: 'col.output', sortKey: 'output', hideBelow: true },
		];

		/** 列宽拖动范围。下限保证数字列可读，上限避免一列挤掉其余列。 */
		const COLUMN_WIDTH_LIMITS = { min: 64, max: 420 };

		/** 各列默认像素宽度；用户拖动过的列以用户值为准。 */
		const COLUMN_DEFAULT_WIDTHS = {
		  session: 260,
		  total: 100,
		  source: 140,
		  cost: 130,
		  updated: 130,
		  share: 80,
		  input: 96,
		  cacheRead: 104,
		  cacheWrite: 104,
		  output: 96,
		};

		/** 保存的视图数量上限。 */
		const SAVED_VIEW_LIMIT = 5;

		/** 视图名长度上限。 */
		const SAVED_VIEW_NAME_MAX = 32;

		/** 周一在前的月历星期标签键。 */
		const WEEKDAY_KEYS = [
		  'activity.weekdayMon',
		  'activity.weekdayTue',
		  'activity.weekdayWed',
		  'activity.weekdayThu',
		  'activity.weekdayFri',
		  'activity.weekdaySat',
		  'activity.weekdaySun',
		];

		/** 动效词汇。所有波次都用 `index * --dsh-tuv-stagger`。 */
		const MOTION = Object.freeze({
		  stagger: '28ms',
		  ease: 'cubic-bezier(.22,.61,.36,1)',
		});

		/**
		 * 持久化键。版本后缀用于淘汰不兼容的旧结构：
		 * 形状变化时提升版本，旧数据自然失效而不是被错误解析。
		 */
		const FILTER_KEY = 'dsh-token-usage-view.filters.v1';
		const THRESHOLD_KEY = 'dsh-token-usage-view.thresholds.v1';
		const NOTIFIED_KEY = 'dsh-token-usage-view.notified.v1';

		/** 默认筛选：无查询、全部时间、无模型与来源限制。 */
		const DEFAULT_FILTERS = Object.freeze({
		  query: '',
		  range: 'all',
		  cwd: '',
		  sortKey: 'total',
		  sortDesc: true,
		  topLevelOnly: false,
		  usedOnly: false,
		  /** 空串表示全部模型；由模型图或图例设置。 */
		  model: '',
		  /** 空串表示全部来源；由来源筛选或图例设置。 */
		  source: '',
		  /** Host 日索引（如 20726）；null 表示不限某天。 */
		  day: null,
		  /** 用户拖动过的列宽；未出现的列使用默认宽度。 */
		  columnWidths: Object.freeze({}),
		  view: 'overview',
		  trendDays: 7,
		  /** 为真时表格额外渲染占比与四个 token 桶列。 */
		  showBuckets: false,
		  /** 命名快照；与筛选存在同一 blob，一次写入路径持久化两者。 */
		  savedViews: Object.freeze([]),
		});

		/**
		 * 数字与日期格式化。
		 *
		 * 所有格式化函数都是纯函数并做了防御：统计值可能缺失、为负或为无穷，
		 * 界面必须显示占位符而不是 `NaN`。
		 */

		/** 千分位格式器在模块级复用，避免每帧重建。 */
		const NUMBER_FORMAT = new Intl.NumberFormat('en-US');

		const MONTH_FORMAT = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', year: 'numeric', month: 'long' });
		/**
		 * 整数加千分位。
		 * @param value - 候选数值。
		 * @returns 格式化结果，非有限数返回 `0`。
		 */
		function formatInt(value) {
		  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
		  return NUMBER_FORMAT.format(safe);
		}

		/**
		 * 紧凑数字：`12K`、`1.2M`、`8.8B`。
		 * @param value - 候选数值。
		 * @returns 紧凑字符串。
		 */
		function formatCompact(value) {
		  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
		  if (safe < 1000) return String(safe);
		  if (safe < 1000000) return `${(safe / 1000).toFixed(safe < 10000 ? 1 : 0)}K`;
		  if (safe < 1000000000) return `${(safe / 1000000).toFixed(safe < 10000000 ? 2 : 1)}M`;
		  return `${(safe / 1000000000).toFixed(2)}B`;
		}

		/**
		 * 金额格式化：按单位决定精度。
		 *
		 * 金额可能非常小（单次请求的分币），因此小额保留更多小数位，
		 * 避免显示成一串零。
		 * @param amount - 金额。
		 * @param unit - 单位（币种代码或 `credit`）。
		 * @returns 格式化字符串。
		 * @param creditLabel - 本地化的积分单位，可包含所属平台。
		 */
		function formatAmount(amount, unit, creditLabel = '积分') {
		  if (!Number.isFinite(amount)) return '—';
		  const safe = Math.max(0, amount);
		  const digits = safe === 0 ? 2 : safe < 0.01 ? 6 : safe < 1 ? 4 : 2;
		  const text = safe.toFixed(digits);
		  return unit === 'credit' ? `${text} ${creditLabel}` : `${unit} ${text}`;
		}

		/**
		 * 把时间戳渲染成 `MM-DD HH:mm`，跨年时带上年份。
		 * @param value - 毫秒时间戳。
		 * @returns 格式化字符串，无效值返回 `—`。
		 */
		function formatTime(value) {
		  if (!Number.isFinite(value) || value <= 0) return '—';
		  const date = new Date(value);
		  if (!Number.isFinite(date.getTime())) return '—';
		  const now = new Date();
		  const month = String(date.getMonth() + 1).padStart(2, '0');
		  const day = String(date.getDate()).padStart(2, '0');
		  const hour = String(date.getHours()).padStart(2, '0');
		  const minute = String(date.getMinutes()).padStart(2, '0');
		  const year = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}-`;
		  return `${year}${month}-${day} ${hour}:${minute}`;
		}

		/**
		 * 月份的长格式名，用于日历标题。
		 * @param year - 年份。
		 * @param month - 月份，1–12。
		 * @returns 本地化月份名。
		 */
		function formatMonthLong(year, month) {
		  return MONTH_FORMAT.format(Date.UTC(year, month - 1, 1));
		}

		// Host 日索引已包含统计时区偏移，不再套用浏览器时区。
		function formatStatDay(day, short = false) {
		  const date = new Date(day * DAY_MS);
		  if (!Number.isFinite(date.getTime())) return '—';
		  return date.toISOString().slice(short ? 5 : 0, 10);
		}

		/**
		 * 单位体系。
		 *
		 * 用量可以按三种互不相通的单位计量，它们**永远不能相加**：
		 *
		 *   token     无量纲计数。所有来源可比，因此是日历与总量的主视图。
		 *   credit    积分。WorkBuddy 一类网关按积分结算，没有对应的货币。
		 *   currency  金额，带 ISO 4217 代码（USD、CNY…）。不同币种同样不能相加。
		 *
		 * 此外有一个 `unknown`：来源未被识别时使用。它表示「只知道 token，不知道钱」，
		 * 此时金额一律不显示，绝不猜测。
		 *
		 * 把单位当作一等类型的原因：一旦允许 `credit + USD` 这样的加法，任何汇总都可能
		 * 静默产出无意义的数字。因此所有汇总函数都按单位分桶，跨单位读取只会得到多行，
		 * 而不是一个错误的合计。
		 *
		 * @module dsh-token-usage-view/unit
		 */

		/** 金额单位：三字母大写 ISO 代码。 */
		const CURRENCY_PATTERN = /^[A-Z]{3}$/;

		/**
		 * 判断一个单位是否为金额。
		 * @param unit - 候选单位。
		 * @returns 是金额时为真。
		 */
		function isCurrency(unit) {
		  return typeof unit === 'string' && CURRENCY_PATTERN.test(unit);
		}

		/**
		 * 判断一个单位是否为积分。
		 * @param unit - 候选单位。
		 * @returns 是积分时为真。
		 */
		function isCredit(unit) {
		  return unit === 'credit';
		}

		/**
		 * 判断一个单位是否可参与数值汇总。
		 *
		 * `unknown` 与空值都不可汇总：前者表示未识别，后者表示缺失，
		 * 把它们当作 0 相加会让「不知道」伪装成「零花费」。
		 * @param unit - 候选单位。
		 * @returns 可汇总时为真。
		 */
		function isSummable(unit) {
		  return isCurrency(unit) || isCredit(unit);
		}

		/**
		 * 用量桶的读取与换算。
		 *
		 * DSH 的 `usage` 记录里 `inputTokens` **不含**缓存读，缓存读与缓存写各自独立。
		 * 因此四个桶是互斥的，合计即总量，不需要做减法。
		 */

		/** 四个互斥桶的字段名。 */
		const USAGE_FIELDS = ['uncachedInputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'outputTokens'];

		/**
		 * 全零桶。
		 * @returns 桶记录。
		 */
		function zeroUsage() {
		  return { uncachedInputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };
		}

		/**
		 * 判断是否为非负计数。
		 * @param value - 候选值。
		 * @returns 是计数时为真。
		 */
		function isTokenCount(value) {
		  return Number.isSafeInteger(value) && value >= 0;
		}

		/**
		 * 从 wire 行读取桶。
		 *
		 * 统计行携带 `tokens` 对象；字段缺失按 0 处理，非法值也按 0，
		 * 因为界面宁可少显示一个数字，也不应因一条脏数据整体崩掉。
		 * @param value - 候选对象。
		 * @returns 桶记录。
		 */
		function readBuckets(value) {
		  if (value === null || typeof value !== 'object') return zeroUsage();
		  const buckets = zeroUsage();
		  for (const field of USAGE_FIELDS) {
		    if (isTokenCount(value[field])) buckets[field] = value[field];
		  }
		  return buckets;
		}

		/**
		 * 四个桶的合计。
		 * @param buckets - 桶记录。
		 * @returns 合计 token 数。
		 */
		function totalOf(buckets) {
		  if (buckets === null || typeof buckets !== 'object') return 0;
		  return USAGE_FIELDS.reduce((sum, field) => sum + (isTokenCount(buckets[field]) ? buckets[field] : 0), 0);
		}

		/**
		 * 两个桶相加。
		 * @param left - 左桶。
		 * @param right - 右桶。
		 * @returns 新的桶记录。
		 */
		function addUsage(left, right) {
		  const result = zeroUsage();
		  for (const field of USAGE_FIELDS) result[field] = (left[field] ?? 0) + (right[field] ?? 0);
		  return result;
		}

		/**
		 * 缓存命中率。
		 *
		 * 命中率 = 缓存读 / (未缓存输入 + 缓存读)。缓存写不计入分母：
		 * 它是写入成本，不是可复用的上下文。
		 * @param buckets - 桶记录。
		 * @returns 0–1 的比率，无法计算时返回 null。
		 */
		function cacheReadRate(buckets) {
		  const read = buckets.cacheReadTokens;
		  const prompt = buckets.uncachedInputTokens + read;
		  if (!isTokenCount(read) || !isTokenCount(prompt) || prompt <= 0) return null;
		  return read / prompt;
		}

		/**
		 * 该桶记录是否有任何 token。
		 * @param buckets - 桶记录。
		 * @returns 有 token 时为真。
		 */
		function hasUsage(buckets) {
		  return totalOf(buckets) > 0;
		}

		/**
		 * 来源标签与单位规范化。
		 *
		 * 客户端使用 Host 提供的计费单位来显示来源标签，也会规范化本地阈值设置中的单位。
		 * 来源识别与定价由 Host 处理。
		 */

		/** 金额单位：三字母大写 ISO 4217 代码。 */
		const SOURCE_CURRENCY_PATTERN = /^[A-Z]{3}$/;

		/**
		 * 规范化单位值。
		 * @param value - 原始值。
		 * @returns 规范化后的单位，或 null。
		 */
		function normalizeSourceUnit(value) {
		  if (typeof value !== 'string') return null;
		  const trimmed = value.trim();
		  if (trimmed === 'credit' || trimmed === 'token') return trimmed;
		  const upper = trimmed.toUpperCase();
		  return SOURCE_CURRENCY_PATTERN.test(upper) ? upper : null;
		}

		/**
		 * 来源的人类可读标签键。
		 *
		 * 不返回具体文案：文案必须走 locale 服务，因此这里只给键，
		 * 由调用方用 `t()` 取词。
		 * @param unit - 单位。
		 * @returns 文案键。
		 */
		function sourceLabelKey(unit) {
		  if (unit === 'credit') return 'source.credit';
		  if (unit === 'unknown' || unit === 'token') return 'source.tokenOnly';
		  return 'source.money';
		}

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

		/**
		 * 软阈值：当某个窗口的用量越过用户设定的线时提醒一次。
		 *
		 * 这不是硬配额——DSH 不因它拦截任何请求。它只是让用户在被账单惊到之前
		 * 先收到一次提示。
		 */

		/**
		 * 规范化阈值配置。
		 *
		 * 每个字段都可缺省；非有限或负值被丢弃，因为一个负数阈值会导致每次渲染都告警。
		 * @param value - 候选配置。
		 * @returns 规范化后的阈值对象。
		 */
		function normalizeThresholds(value) {
		  const next = { tokens: null, amount: null, unit: null };
		  if (value === null || typeof value !== 'object') return next;
		  if (Number.isFinite(value.tokens) && value.tokens > 0) next.tokens = Math.round(value.tokens);
		  if (Number.isFinite(value.amount) && value.amount > 0) {
		    next.amount = value.amount;
		    const unit = normalizeSourceUnit(value.unit);
		    next.unit = unit === null ? null : unit;
		  }
		  return next;
		}

		/**
		 * 读取持久化的阈值。
		 * @returns 阈值对象。
		 */
		function loadThresholds() {
		  try {
		    const raw = window.localStorage.getItem(THRESHOLD_KEY);
		    if (raw === null) return normalizeThresholds(null);
		    return normalizeThresholds(JSON.parse(raw));
		  } catch {
		    return normalizeThresholds(null);
		  }
		}

		/**
		 * 判断哪些阈值已被越过。
		 *
		 * 只报告「已配置且已越过」的项：未配置的阈值永远不会告警。
		 * @param thresholds - 阈值对象。
		 * @param totals - 当前窗口的合计 `{ tokens, amounts }`，`amounts` 为 `[{ unit, value }]`。
		 * @returns 越过的项数组。
		 */
		function crossedThresholds(thresholds, totals) {
		  const crossed = [];
		  if (thresholds.tokens !== null && Number.isFinite(totals.tokens) && totals.tokens >= thresholds.tokens) {
		    crossed.push({ kind: 'tokens', value: totals.tokens, threshold: thresholds.tokens });
		  }
		  if (thresholds.amount !== null && thresholds.unit !== null) {
		    for (const entry of totals.amounts) {
		      if (entry.unit === thresholds.unit && entry.value >= thresholds.amount) {
		        crossed.push({ kind: 'amount', unit: thresholds.unit, ...(entry.namespace ? { namespace: entry.namespace } : {}), value: entry.value, threshold: thresholds.amount });
		      }
		    }
		  }
		  return crossed;
		}

		/**
		 * 读取已提醒记录，避免同一阈值反复打扰。
		 * @returns 记录对象。
		 */
		function loadNotified() {
		  try {
		    const raw = window.localStorage.getItem(NOTIFIED_KEY);
		    if (raw === null) return {};
		    const parsed = JSON.parse(raw);
		    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
		  } catch {
		    return {};
		  }
		}

		/**
		 * 持久化已提醒记录。
		 * @param state - 记录对象。
		 */
		function saveNotified(state) {
		  try {
		    window.localStorage.setItem(NOTIFIED_KEY, JSON.stringify(state));
		  } catch {
		    /* 隐私模式：可能重复提醒一次 */
		  }
		}

		/**
		 * 过滤掉已经提醒过的项。
		 * @param crossed - 越过的项。
		 * @param notified - 已提醒记录。
		 * @returns 需要新提醒的项。
		 */
		function thresholdNoticeKey(entry) {
		  return `${entry.kind}:${entry.unit ?? 'token'}${entry.namespace ? `:${entry.namespace}` : ''}`;
		}

		function freshCrossings(crossed, notified) {
		  return crossed.filter(entry => notified[thresholdNoticeKey(entry)] !== entry.threshold);
		}

		/** 共享 Buddy 账本查询缓存。按会话、事件切点、筛选及账本版本隔离。 */
		const ACCOUNTING_RPC = 'usage.accounting.v1';
		const ACCOUNTING_REVISION_RPC = 'usage.accountingRevision.v1';
		const ACCOUNTING_LOADING = Object.freeze({ state: 'loading' });
		const ACCOUNTING_UNAVAILABLE = Object.freeze({ state: 'unavailable' });
		const BUDDY_NAMESPACES = new Set(['wb-cn', 'wb-global', 'trae-cn', 'trae-global', 'qoder-cn', 'qoder-global']);

		function accountingNamespace(row) {
		  if (BUDDY_NAMESPACES.has(row?.namespace)) return row.namespace;
		  const prefix = typeof row?.model === 'string' ? row.model.split(/[:/]/, 1)[0] : undefined;
		  return BUDDY_NAMESPACES.has(prefix) ? prefix : undefined;
		}

		function isBuddyAccountingRoute(row) {
		  return accountingNamespace(row) !== undefined || row?.provider === 'buddy-switch';
		}

		function accountingTokens(tokens) {
		  if (!tokens || typeof tokens !== 'object') return undefined;
		  const out = {
		    uncachedInputTokens: tokens.uncachedInputTokens ?? tokens.inputTokens,
		    outputTokens: tokens.outputTokens,
		    cacheReadTokens: tokens.cacheReadTokens,
		    cacheWriteTokens: tokens.cacheWriteTokens,
		  };
		  return Object.values(out).every(value => Number.isFinite(value) && value >= 0) ? out : undefined;
		}

		function sumAccountingTokens(rows) {
		  const result = { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
		  for (const row of rows) {
		    const tokens = accountingTokens(row);
		    if (!tokens) continue;
		    for (const key of Object.keys(result)) result[key] += tokens[key];
		  }
		  return result;
		}

		function hasAccountingFacts(aggregate) {
		  return aggregate?.requestCount > 0 || aggregate?.tokenCount > 0 ||
		    aggregate?.billing?.some(row => row.actualCount > 0 || row.pending > 0 || row.missing > 0);
		}

		function chooseLedger(aggregate, coverage) {
		  return Boolean(aggregate && (coverage?.complete === true || hasAccountingFacts(aggregate)));
		}

		// A query identifies one Session and a consistent event cut. The cache batches
		// compatible summary queries but preserves the identity of each session's result.
		function normalizeAccountingQuery(input) {
		  if (!input || typeof input.sessionId !== 'string' || !input.sessionId) return undefined;
		  const type = input.type ?? 'summary';
		  if (!['summary', 'turns', 'requests', 'bills'].includes(type)) return undefined;
		  const query = { sessionId: input.sessionId, type };
		  for (const key of ['turn', 'model', 'startDate', 'endDate', 'offsetMinutes']) {
		    if (input[key] !== undefined) query[key] = input[key];
		  }
		  if (Number.isSafeInteger(input.asOfSeq) && input.asOfSeq >= -1) query.asOfSeq = input.asOfSeq;
		  if (type !== 'summary') {
		    query.page = Number.isSafeInteger(input.page) && input.page > 0 ? input.page : 1;
		    query.pageSize = Number.isSafeInteger(input.pageSize) ? Math.max(1, Math.min(100, input.pageSize)) : 20;
		  }
		  return query;
		}

		function accountingQueryKey(input) {
		  const query = normalizeAccountingQuery(input);
		  return query && JSON.stringify(query);
		}

		function summaryBatchKey(input) {
		  const { sessionId, asOfSeq, ...filters } = input;
		  return JSON.stringify(filters);
		}

		function isAccountingRevision(value) {
		  return value?.version === 1 && typeof value.epoch === 'string' && value.epoch.length > 0 &&
		    Number.isSafeInteger(value.revision) && value.revision >= 0;
		}

		function sameAccountingRevision(a, b) {
		  return typeof a?.epoch === 'string' && Number.isSafeInteger(a.revision) &&
		    a.epoch === b?.epoch && a.revision === b?.revision;
		}

		class AccountingClient {
		  constructor(call, options = {}) {
		    this.call = call;
		    this.batchSize = Math.max(1, Math.min(100, options.batchSize ?? 32));
		    this.concurrency = Math.max(1, options.concurrency ?? 3);
		    this.pollMs = options.pollMs ?? 5000;
		    this.cacheSize = options.cacheSize ?? 256;
		    this.entries = new Map();
		    this.jobs = new Set();
		    this.revision = undefined;
		    this.revisionUnavailable = false;
		    this.revisionJob = undefined;
		    this.timer = undefined;
		    this.subscribers = 0;
		    this.disposed = false;
		    this.pumpQueued = false;
		  }

		  subscribe(input, listener) {
		    const query = normalizeAccountingQuery(input);
		    if (!query || this.disposed) {
		      listener(ACCOUNTING_UNAVAILABLE);
		      return () => {};
		    }
		    const key = JSON.stringify(query);
		    let entry = this.entries.get(key);
		    if (!entry) {
		      entry = { key, query, snapshot: this.revisionUnavailable ? ACCOUNTING_UNAVAILABLE : ACCOUNTING_LOADING, listeners: new Set(), job: undefined };
		      this.entries.set(key, entry);
		    }
		    // Each subscription has its own identity, even when callers share a callback.
		    const subscription = snapshot => listener(snapshot);
		    entry.listeners.add(subscription);
		    this.subscribers++;
		    listener(entry.snapshot);
		    if (this.subscribers === 1) {
		      this.pollRevision();
		      this.timer = setInterval(() => this.pollRevision(), this.pollMs);
		    }
		    this.schedulePump();
		    return () => {
		      if (!entry.listeners.delete(subscription)) return;
		      this.subscribers--;
		      // A mixed batch can continue for its remaining subscribers. If every seat
		      // left, cancel the actual request and fence even transports ignoring AbortSignal.
		      const job = entry.job;
		      if (job && !job.entries.some(item => item.listeners.size > 0)) this.cancelJob(job);
		      if (this.subscribers === 0) this.stop();
		      else {
		        this.trimCache();
		        this.schedulePump();
		      }
		    };
		  }

		  publish(entry, snapshot) {
		    if (entry.snapshot === snapshot) return;
		    entry.snapshot = snapshot;
		    for (const listener of entry.listeners) listener(snapshot);
		  }

		  trimCache() {
		    let inactive = 0;
		    for (const entry of this.entries.values()) if (!entry.listeners.size && !entry.job) inactive++;
		    for (const [key, entry] of this.entries) {
		      if (inactive <= this.cacheSize) break;
		      if (entry.listeners.size || entry.job) continue;
		      this.entries.delete(key);
		      inactive--;
		    }
		  }

		  async rpc(method, input, signal) {
		    const result = await this.call(method, input, signal);
		    if (!result?.ok) throw new Error('accounting RPC unavailable');
		    return result.value;
		  }

		  updateRevision(value) {
		    this.revisionUnavailable = value === undefined;
		    if (sameAccountingRevision(this.revision, value) && this.revision) {
		      this.revision = value;
		      // Retry transient failures on the next successful revision poll.
		      for (const entry of this.entries.values()) {
		        if (entry.listeners.size && (entry.snapshot.state === 'error' || entry.snapshot.state === 'unavailable')) {
		          this.publish(entry, ACCOUNTING_LOADING);
		        }
		      }
		    } else {
		      for (const job of [...this.jobs]) this.cancelJob(job);
		      this.revision = value;
		      for (const [key, entry] of this.entries) {
		        if (entry.listeners.size) this.publish(entry, value ? ACCOUNTING_LOADING : ACCOUNTING_UNAVAILABLE);
		        else this.entries.delete(key);
		      }
		    }
		    this.schedulePump();
		  }

		  async pollRevision() {
		    if (!this.subscribers || this.disposed || this.revisionJob) return;
		    const controller = new AbortController();
		    this.revisionJob = controller;
		    try {
		      const value = await this.rpc(ACCOUNTING_REVISION_RPC, {}, controller.signal);
		      if (this.revisionJob !== controller) return;
		      this.updateRevision(isAccountingRevision(value) ? value : undefined);
		    } catch {
		      if (this.revisionJob === controller) this.updateRevision(undefined);
		    } finally {
		      if (this.revisionJob === controller) this.revisionJob = undefined;
		    }
		  }

		  schedulePump() {
		    if (this.pumpQueued || this.disposed) return;
		    this.pumpQueued = true;
		    queueMicrotask(() => {
		      this.pumpQueued = false;
		      this.pump();
		    });
		  }

		  pump() {
		    if (!this.revision || this.disposed || !this.subscribers) return;
		    while (this.jobs.size < this.concurrency) {
		      const pending = [...this.entries.values()].filter(entry => entry.listeners.size && !entry.job && entry.snapshot.state === 'loading');
		      // Interactive requests and turns should not wait behind the entire catalog.
		      const first = pending.find(entry => entry.query.type !== 'summary') ?? pending[0];
		      if (!first) break;
		      const entries = [first];
		      if (first.query.type === 'summary') {
		        const batchKey = summaryBatchKey(first.query);
		        const ids = new Set([first.query.sessionId]);
		        for (const entry of pending) {
		          if (entries.length >= this.batchSize) break;
		          if (entry.query.type !== 'summary' || ids.has(entry.query.sessionId) || summaryBatchKey(entry.query) !== batchKey) continue;
		          ids.add(entry.query.sessionId);
		          entries.push(entry);
		        }
		      }
		      // Same Session at different event cuts must never be collapsed into one RPC.
		      // Keep the earliest queued cut in this batch and service the others separately.
		      this.startJob(entries);
		    }
		  }

		  async startJob(entries) {
		    const controller = new AbortController();
		    const revision = this.revision;
		    const job = { controller, revision, entries };
		    this.jobs.add(job);
		    for (const entry of entries) entry.job = job;
		    const { sessionId, asOfSeq, ...filters } = entries[0].query;
		    const input = { ...filters, sessionIds: entries.map(entry => entry.query.sessionId), epoch: revision.epoch, revision: revision.revision };
		    const cuts = entries.filter(entry => entry.query.asOfSeq !== undefined).map(entry => [entry.query.sessionId, entry.query.asOfSeq]);
		    if (cuts.length) input.asOfSeq = Object.fromEntries(cuts);
		    if (input.type === 'summary') Object.assign(input, { page: 1, pageSize: entries.length });
		    try {
		      const result = await this.rpc(ACCOUNTING_RPC, input, controller.signal);
		      if (!this.jobs.has(job) || !sameAccountingRevision(this.revision, revision)) return;
		      if (!isAccountingRevision(result)) throw new Error('unsupported accounting response');
		      if (result.changed || !sameAccountingRevision(revision, result)) {
		        // A concurrent commit invalidated the cut. Discard every old response,
		        // including any older revision RPC still resolving on another channel.
		        this.revisionJob?.abort();
		        this.revisionJob = undefined;
		        if (sameAccountingRevision(revision, result)) throw new Error('inconsistent accounting response');
		        this.updateRevision({ version: 1, epoch: result.epoch, revision: result.revision });
		        return;
		      }
		      if (!Array.isArray(result.records) || result.type !== input.type) throw new Error('invalid accounting response');
		      for (const entry of entries) {
		        // Only summaries are batched across sessions. Other pages are already
		        // scoped by the RPC, including inherited and unmatched bill records.
		        const records = input.type === 'summary'
		          ? result.records.filter(record => record?.sessionId === entry.query.sessionId)
		          : result.records;
		        if (input.type === 'summary' && result.hasMore) throw new Error('incomplete summary batch');
		        const snapshot = input.type === 'summary'
		          ? { state: 'ready', epoch: result.epoch, revision: result.revision, row: records[0] }
		          : { state: 'ready', epoch: result.epoch, revision: result.revision, records, page: result.page, total: result.total, hasMore: result.hasMore === true };
		        this.publish(entry, snapshot);
		      }
		    } catch {
		      if (this.jobs.has(job)) {
		        for (const entry of entries) this.publish(entry, { state: 'error' });
		      }
		    } finally {
		      if (this.jobs.delete(job)) {
		        for (const entry of entries) if (entry.job === job) entry.job = undefined;
		        this.trimCache();
		        this.schedulePump();
		      }
		    }
		  }

		  cancelJob(job) {
		    this.jobs.delete(job);
		    job.controller.abort();
		    for (const entry of job.entries) if (entry.job === job) entry.job = undefined;
		  }

		  stop() {
		    clearInterval(this.timer);
		    this.timer = undefined;
		    this.revisionJob?.abort();
		    this.revisionJob = undefined;
		    for (const job of [...this.jobs]) this.cancelJob(job);
		    this.entries.clear();
		    this.revision = undefined;
		    this.revisionUnavailable = false;
		  }

		  dispose() {
		    this.disposed = true;
		    this.stop();
		  }
		}

		function createAccountingClient(connection) {
		  if (typeof connection?.rpc?.call !== 'function') return undefined;
		  return new AccountingClient((method, input, signal) => connection.rpc.call('/buddy-switch', method, input, signal));
		}

		/** 会话统计读取、所有权与按单位汇总。 */
		const PROJECTION_KEYS = Object.freeze({
		  route: 'tokenUsageViewByRoute',
		  day: 'tokenUsageViewByDay',
		  routeDay: 'tokenUsageViewByRouteByDay',
		  billing: 'tokenUsageViewBilling',
		  turns: 'tokenUsageViewTurns',
		  cut: 'tokenUsageViewCut',
		});
		const LEGACY_PROJECTION_KEYS = Object.freeze({
		  route: 'tokenUsageByRoute',
		  day: 'tokenUsageByDay',
		  routeDay: 'tokenUsageByRouteByDay',
		  billing: 'tokenBilling',
		  turns: 'tokenUsageTurns',
		});
		const countOf = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;
		const amountOf = (value) => Number.isFinite(value) && value >= 0 ? value : 0;

		function sessionIdOf(session) {
		  return session?.id ?? session?.sessionId;
		}

		// RC5 ids is the catalog's authoritative membership and order. byId also
		// contains retained sessions and subagent catalog fallbacks outside that list.
		function catalogSessions(snapshot) {
		  if (Array.isArray(snapshot?.ids)) {
		    const sessions = [];
		    for (const id of snapshot.ids) {
		      const session = snapshot.byId?.[id];
		      if (typeof id === 'string' && sessionIdOf(session) === id && session.blank !== true) sessions.push(session);
		    }
		    return sessions;
		  }
		  const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
		  return items.filter(session => typeof sessionIdOf(session) === 'string' && session.blank !== true);
		}

		// Explicitly opened sessions can be retained without belonging to the catalog.
		function findSession(snapshot, id) {
		  return snapshot?.byId?.[id] ?? (Array.isArray(snapshot?.items)
		    ? snapshot.items.find(session => sessionIdOf(session) === id)
		    : undefined);
		}

		// RC5 exposes the same per-session store in both list rows and the full read.
		// Prefer the store as a whole so a removed or pending key cannot be filled
		// from an older list snapshot. Older hosts may expose only a list-row block.
		function listProjectionValues(snapshot, session) {
		  return snapshot?.projectionsBySession?.[sessionIdOf(session)]?.values ??
		    session.projectionValues ?? session.projections ?? {};
		}

		function readProjections(values) {
		  // The independent projections count physical, owned requests. Legacy keys
		  // can count logical or inherited history. Never combine these two families
		  // while an independent projection is still replaying.
		  const independent = Object.values(PROJECTION_KEYS).some(key => values?.[key] != null);
		  const block = {};
		  for (const [name, key] of Object.entries(PROJECTION_KEYS)) {
		    block[name] = independent ? values?.[key] : values?.[LEGACY_PROJECTION_KEYS[name]];
		  }
		  return block;
		}

		// The five aggregates share a relevant-event prefix. Only a coherent group
		// may use the independent all-event Cut. A stale or missing Cut is harmless.
		function validAccountingCut(value) {
		  return Number.isSafeInteger(value) && value >= -1;
		}

		function projectionCut(block, keys = ['route', 'day', 'routeDay', 'billing']) {
		  const cuts = keys.map(key => block?.[key]?.asOfSeq);
		  if (!cuts.length || !cuts.every(cut => validAccountingCut(cut) && cut === cuts[0])) return undefined;
		  const watermark = block?.cut?.asOfSeq;
		  return validAccountingCut(watermark) && watermark >= cuts[0] ? watermark : cuts[0];
		}

		// Catalog warming concerns materialization of the current summary family, not
		// billing/settlement completeness or the full-only Turns projection.
		function currentSummaryReady(values) {
		  const cut = values?.[PROJECTION_KEYS.cut];
		  if (cut?.owned !== true || !validAccountingCut(cut.asOfSeq) || !Number.isSafeInteger(cut.inheritedEventCount) ||
		      cut.inheritedEventCount < 0 || cut.inheritedEventCount > cut.asOfSeq + 1) return false;
		  const seq = values[PROJECTION_KEYS.route]?.asOfSeq;
		  if (!validAccountingCut(seq) || seq > cut.asOfSeq) return false;
		  return ['route', 'day', 'routeDay', 'billing'].every(key => {
		    const value = values[PROJECTION_KEYS[key]];
		    return value?.owned === true && value.inheritedEventCount === cut.inheritedEventCount && value.asOfSeq === seq;
		  });
		}

		function readRoutes(value) {
		  const routes = value?.routes;
		  if (!Array.isArray(routes)) return [];
		  return routes.filter(route => route && typeof route.provider === 'string' && typeof route.model === 'string');
		}

		function readDayUsage(value) {
		  if (!value || typeof value !== 'object') return undefined;
		  return {
		    days: Array.isArray(value.days) ? value.days.filter(entry => Number.isSafeInteger(entry?.day)) : [],
		    first: Number.isSafeInteger(value.first) ? value.first : null,
		    last: Number.isSafeInteger(value.last) ? value.last : null,
		    offsetMinutes: Number.isFinite(value.offsetMinutes) ? value.offsetMinutes : 0,
		    windowDays: value.windowDays,
		  };
		}

		function readRouteDayUsage(value) {
		  if (!value || typeof value !== 'object') return undefined;
		  return {
		    days: Array.isArray(value.days) ? value.days.filter(entry => Number.isSafeInteger(entry?.day)) : [],
		    names: value.names && typeof value.names === 'object' ? value.names : {},
		    offsetMinutes: Number.isFinite(value.offsetMinutes) ? value.offsetMinutes : 0,
		    windowDays: value.windowDays,
		  };
		}

		function normalizeBillingRow(row) {
		  if (!row || typeof row !== 'object') return null;
		  const unit = typeof row.unit === 'string' ? row.unit : 'unknown';
		  const namespace = unit === 'credit' ? accountingNamespace(row) ?? row.namespace ?? 'unknown' : row.namespace;
		  const actual = amountOf(row.actual);
		  return {
		    provider: typeof row.provider === 'string' ? row.provider : 'unknown',
		    model: typeof row.model === 'string' ? row.model : 'unknown',
		    unit, namespace,
		    accountId: row.accountId,
		    actual,
		    override: amountOf(row.override),
		    estimate: amountOf(row.estimate),
		    actualCount: countOf(row.actualCount),
		    overrideCount: countOf(row.overrideCount),
		    estimateCount: countOf(row.estimateCount),
		    missing: countOf(row.missing),
		    pending: countOf(row.pending),
		    // 已包含在实报金额内。
		    unallocated: Math.min(amountOf(row.unallocated), actual),
		    source: row.source,
		    granularity: row.granularity,
		  };
		}

		function readBillingRows(rows) {
		  return Array.isArray(rows) ? rows.map(normalizeBillingRow).filter(Boolean) : [];
		}

		function readBilling(value) {
		  if (!value || typeof value !== 'object') return undefined;
		  const turns = {};
		  for (const [turn, rows] of Object.entries(value.turns ?? {})) {
		    if (Array.isArray(rows)) turns[turn] = readBillingRows(rows);
		  }
		  return {
		    total: readBillingRows(value.total), turns, auxiliary: readBillingRows(value.auxiliary),
		    days: Array.isArray(value.days) ? value.days.filter(entry => Number.isSafeInteger(entry?.day))
		      .map(entry => ({ day: entry.day, billing: readBillingRows(entry.billing) })) : undefined,
		    branched: value.branched === true,
		    offsetMinutes: value.offsetMinutes,
		    windowDays: value.windowDays,
		  };
		}

		function billingHasAmount(row) {
		  return isSummable(row.unit) && countOf(row.actualCount) + countOf(row.overrideCount) + countOf(row.estimateCount) > 0;
		}

		function billingHasFacts(row) {
		  return billingHasAmount(row) || countOf(row.missing) > 0 || countOf(row.pending) > 0;
		}

		function routeKey(route) {
		  // Same provider/model can have more than one credit namespace. The route
		  // picker uses provider and model, while billing preserves each namespace.
		  return JSON.stringify([route.provider, route.model]);
		}

		function routeHasFacts(route) {
		  return totalOf(readBuckets(route.tokens)) > 0 || countOf(route.requestCount) > 0 || countOf(route.tokenCount) > 0 ||
		    (route.billing ?? []).some(billingHasFacts);
		}

		function sumRoutes(routes) {
		  let tokens = zeroUsage();
		  for (const route of routes) tokens = addUsage(tokens, readBuckets(route.tokens));
		  return tokens;
		}

		function addRoute(map, route) {
		  if (!route || typeof route.provider !== 'string' || typeof route.model !== 'string') return;
		  const key = routeKey(route);
		  const prior = map.get(key);
		  const tokens = readBuckets(route.tokens);
		  map.set(key, {
		    ...prior, ...route,
		    tokens: prior ? addUsage(prior.tokens, tokens) : tokens,
		    requestCount: countOf(prior?.requestCount) + countOf(route.requestCount),
		    tokenCount: countOf(prior?.tokenCount) + countOf(route.tokenCount),
		    billing: [...(prior?.billing ?? []), ...(route.billing ?? [])],
		  });
		}

		// Billing-only routes must remain discoverable by source/model and on bill days.
		function includeBillingRoutes(routes, billing) {
		  const entries = new Map();
		  for (const route of routes) addRoute(entries, { ...route, billing: billing === undefined ? route.billing : [] });
		  for (const bill of billing ?? []) {
		    const key = routeKey(bill);
		    if (!entries.has(key)) {
		      entries.set(key, { provider: bill.provider, model: bill.model, namespace: bill.namespace,
		        tokens: zeroUsage(), tokenCount: 0, requestCount: 0, billing: [] });
		    }
		    entries.get(key).billing.push(bill);
		  }
		  return [...entries.values()];
		}

		function projectRow(session, projections, previous) {
		  const block = readProjections(projections);
		  const id = sessionIdOf(session);
		  const parentSession = session.parentId ?? session.parentSessionId ?? session.parentSession ?? null;
		  const title = session.displayTitle ?? session.title ?? '';
		  const cwd = session.cwd ?? '';
		  const updatedAt = Number.isFinite(session.updatedAt) ? session.updatedAt : 0;
		  const archived = session.archived === true;
		  if (previous && previous.id === id && previous.title === title && previous.cwd === cwd &&
		    previous.updatedAt === updatedAt && previous.parentSession === parentSession && previous.archived === archived &&
		    previous.origin === session.origin && Object.keys(block).every(key => previous.sources[key] === block[key])) return previous;

		  const rawRoutes = readRoutes(block.route);
		  const rawBilling = readBilling(block.billing);
		  const rawDay = readDayUsage(block.day);
		  const rawRouteDay = readRouteDayUsage(block.routeDay);
		  const possibleBranch = parentSession !== null && session.origin !== 'subagent';
		  const owns = value => !possibleBranch || value?.owned === true;
		  const ownershipUnknown = possibleBranch && Object.entries(block).some(([key, value]) =>
		    ['route', 'day', 'routeDay', 'billing'].includes(key) && value && !owns(value));
		  const routes = includeBillingRoutes(owns(block.route) ? rawRoutes : [], owns(block.billing) ? rawBilling?.total : []);
		  const billing = owns(block.billing) ? rawBilling : undefined;
		  const asOfSeq = projectionCut(block);
		  return {
		    id, title, cwd, updatedAt, parentSession, archived,
		    origin: session.origin,
		    usage: sumRoutes(routes), routes,
		    tokenCount: routes.reduce((sum, route) => sum + countOf(route.tokenCount), 0),
		    requestCount: routes.reduce((sum, route) => sum + countOf(route.requestCount), 0),
		    requestCountKnown: Boolean(block.route && owns(block.route) && rawRoutes.every(route => Number.isSafeInteger(route.requestCount) && Number.isSafeInteger(route.tokenCount))),
		    projectionPartial: !validAccountingCut(asOfSeq),
		    eventCoverage: block.turns?.coverage ?? { complete: false, reason: 'event-log-partial', childrenExcluded: true, titleUsageUnavailable: true, unsettledRequestsExcluded: true },
		    dayUsage: owns(block.day) ? rawDay : undefined,
		    routeDayUsage: owns(block.routeDay) ? rawRouteDay : undefined,
		    billing,
		    // Legacy branch totals may include inherited requests. Retain them only for
		    // a labelled detail observation, never in global or session-own totals.
		    eventReference: ownershipUnknown ? { routes: rawRoutes, billing: rawBilling, dayUsage: rawDay } : undefined,
		    ownershipUnknown,
		    asOfSeq,
		    offsetMinutes: rawRouteDay?.offsetMinutes ?? rawDay?.offsetMinutes ?? rawBilling?.offsetMinutes ?? 0,
		    eventTurns: block.turns,
		    sources: block,
		  };
		}

		function addDay(map, day, tokens, billing = [], requestCount = 0, tokenCount = 0) {
		  const prior = map.get(day);
		  map.set(day, {
		    day, tokens: addUsage(prior?.tokens ?? zeroUsage(), readBuckets(tokens)),
		    billing: [...(prior?.billing ?? []), ...billing],
		    requestCount: countOf(prior?.requestCount) + countOf(requestCount),
		    tokenCount: countOf(prior?.tokenCount) + countOf(tokenCount),
		  });
		}

		function mergeDayUsage(rows) {
		  const byDay = new Map();
		  for (const row of rows) {
		    for (const entry of row.dayUsage?.days ?? []) addDay(byDay, entry.day, entry.tokens, [], entry.requestCount, entry.tokenCount);
		    for (const entry of row.billing?.days ?? []) addDay(byDay, entry.day, undefined, entry.billing);
		  }
		  return [...byDay.values()].sort((a, b) => a.day - b.day);
		}

		function mergeRouteUsage(rows) {
		  const byRoute = new Map();
		  for (const row of rows) {
		    // Use the billing partition exactly once. Some ledger route rows also carry
		    // it, but it is already present in the session's owned billing.total.
		    for (const route of row.routes) addRoute(byRoute, { ...route, billing: [] });
		    for (const bill of row.billing?.total ?? []) {
		      const route = byRoute.get(routeKey(bill));
		      if (route) route.billing.push(bill);
		      else addRoute(byRoute, { provider: bill.provider, model: bill.model, billing: [bill] });
		    }
		  }
		  return [...byRoute.values()].sort((a, b) => totalOf(b.tokens) - totalOf(a.tokens));
		}

		function billingBucketKey(entry) {
		  if (entry.unit === 'credit') return `credit:${entry.namespace ?? accountingNamespace(entry) ?? 'unknown'}`;
		  return entry.unit ?? 'unknown';
		}

		function bucketBilling(entries) {
		  const byUnit = new Map();
		  for (const raw of entries ?? []) {
		    const entry = normalizeBillingRow(raw);
		    if (!entry) continue;
		    const key = billingBucketKey(entry);
		    let bucket = byUnit.get(key);
		    if (!bucket) {
		      bucket = { key, unit: entry.unit, namespace: entry.namespace, actual: 0, override: 0, estimate: 0,
		        actualCount: 0, overrideCount: 0, estimateCount: 0, missing: 0, pending: 0, unallocated: 0 };
		      byUnit.set(key, bucket);
		    }
		    for (const kind of ['actual', 'override', 'estimate']) {
		      if (entry[`${kind}Count`] > 0 && Number.isFinite(raw[kind]) && raw[kind] >= 0) {
		        bucket[kind] += entry[kind];
		        bucket[`${kind}Count`] += entry[`${kind}Count`];
		      }
		    }
		    bucket.missing += entry.missing;
		    bucket.pending += entry.pending;
		    bucket.unallocated += entry.unallocated;
		  }
		  return [...byUnit.values()].sort((a, b) => a.key.localeCompare(b.key));
		}

		function mergeBilling(rows) {
		  return bucketBilling(rows.flatMap(row => row.billing?.total ?? []));
		}

		function clipDaysToWindow(days, window, offsetMinutes) {
		  if (window.from === null) return days;
		  return days.filter(entry => {
		    const time = entry.day * DAY_MS - offsetMinutes * 60000;
		    return time + DAY_MS > window.from && time <= window.to;
		  });
		}

		function routeMatches(route, filters) {
		  return (!filters.model || route.model === filters.model) && (!filters.source || route.provider === filters.source);
		}

		function rowHasFacts(row) {
		  return hasUsage(row.usage) || countOf(row.requestCount) > 0 || countOf(row.tokenCount) > 0 ||
		    (row.billing?.total ?? []).some(billingHasFacts);
		}

		// Restrict totals to the selected date and route intersection. The calendar's
		// navigation uses the same function with day:null to keep other days visible.
		// If a legacy host has no route/day cross partition, keep that slice unknown.
		function scopeSessionRow(row, filters, window) {
		  const byRoute = Boolean(filters.model || filters.source);
		  const byDate = filters.day !== null || window.from !== null;
		  if (!byRoute && !byDate) return row;
		  const offset = row.offsetMinutes ?? row.dayUsage?.offsetMinutes ?? 0;
		  const within = day => (filters.day === null || day === filters.day) &&
		    (window.from === null || (day + 1) * DAY_MS - offset * 60000 > window.from && day * DAY_MS - offset * 60000 <= window.to);
		  let routes = row.routes.filter(route => routeMatches(route, filters));
		  let scopePartial = false;
		  const routeDays = row.routeDayUsage?.days.filter(entry => within(entry.day)).map(entry => ({
		    day: entry.day, routes: entry.routes.filter(route => routeMatches(route, filters)),
		  })).filter(entry => entry.routes.length > 0);
		  const billDays = row.billing?.days?.filter(entry => within(entry.day)).map(entry => ({
		    day: entry.day, billing: entry.billing.filter(bill => routeMatches(bill, filters)),
		  })).filter(entry => entry.billing.length > 0);
		  const bills = byDate ? billDays?.flatMap(entry => entry.billing) ?? [] : (row.billing?.total ?? []).filter(bill => routeMatches(bill, filters));
		  let days = row.dayUsage?.days.filter(entry => within(entry.day)) ?? [];
		  if (byRoute) {
		    if (routeDays) days = routeDays.map(entry => ({ day: entry.day, tokens: sumRoutes(entry.routes),
		      tokenCount: entry.routes.reduce((sum, route) => sum + countOf(route.tokenCount), 0),
		      requestCount: entry.routes.reduce((sum, route) => sum + countOf(route.requestCount), 0) }));
		    else { days = []; scopePartial = true; }
		  }
		  if (byDate) {
		    if (routeDays) {
		      const map = new Map();
		      for (const entry of routeDays) for (const route of entry.routes) addRoute(map, route);
		      routes = [...map.values()];
		    } else {
		      routes = [];
		      // A day total on an older host can still be used without a route filter.
		      scopePartial ||= byRoute || days.length > 0;
		    }
		    scopePartial ||= row.billing?.total?.length > 0 && !row.billing?.days;
		    scopePartial ||= row.accountingCoverage?.dateComplete === false;
		  }
		  routes = includeBillingRoutes(routes, bills);
		  const usage = byDate ? (byRoute ? sumRoutes(routes) : sumRoutes(days)) : sumRoutes(routes);
		  const countRows = byDate && !byRoute ? days : routes;
		  return {
		    ...row, routes, usage,
		    requestCount: countRows.reduce((sum, entry) => sum + countOf(entry.requestCount), 0),
		    tokenCount: countRows.reduce((sum, entry) => sum + countOf(entry.tokenCount), 0),
		    dayUsage: { ...row.dayUsage, days, offsetMinutes: offset },
		    routeDayUsage: routeDays ? { ...row.routeDayUsage, days: routeDays } : undefined,
		    billing: { ...row.billing, total: bills, days: billDays },
		    scopePartial,
		    // The drill-down always displays the session's full owned and logical details.
		    lifetime: row.lifetime ?? row,
		  };
		}

		/** 合并共同 cut 的 Buddy 账本与普通模型统计。 */
		function accountingDateIndex(value) {
		  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
		  const time = Date.parse(`${value}T00:00:00.000Z`);
		  return Number.isFinite(time) ? Math.floor(time / DAY_MS) : undefined;
		}

		function accountingInputForRow(row, type = 'summary') {
		  if (!validAccountingCut(row?.asOfSeq)) return undefined;
		  return { sessionId: row.id, asOfSeq: row.asOfSeq, offsetMinutes: row.offsetMinutes ?? 0, type };
		}

		function turnAccountingInput(row) {
		  const input = accountingInputForRow(row);
		  if (row.eventTurns && projectionCut(row.sources, ['route', 'day', 'routeDay', 'billing', 'turns']) !== row.asOfSeq) return undefined;
		  return input;
		}

		function aggregateRouteRows(eventRoutes, ledgerRoutes, allowOrdinary) {
		  const labels = new Map((eventRoutes ?? []).map(route => [routeKey(route), route]));
		  const merged = new Map();
		  if (allowOrdinary) {
		    for (const route of eventRoutes ?? []) if (!isBuddyAccountingRoute(route)) addRoute(merged, route);
		  }
		  for (const route of ledgerRoutes ?? []) {
		    if (typeof route?.provider !== 'string' || typeof route?.model !== 'string') continue;
		    const label = labels.get(routeKey(route));
		    addRoute(merged, {
		      ...route,
		      providerName: label?.providerName ?? route.provider,
		      modelName: label?.modelName ?? route.model,
		      tokens: accountingTokens(route.tokens) ?? zeroUsage(),
		      billing: readBillingRows(route.billing),
		    });
		  }
		  return [...merged.values()];
		}

		function accountingBills(eventRows, ledgerRows, allowOrdinary) {
		  return [...(allowOrdinary ? (eventRows ?? []).filter(row => !isBuddyAccountingRoute(row)) : []), ...readBillingRows(ledgerRows)];
		}

		function isReplacementAmbiguous(coverage) {
		  return coverage?.reason === 'replacement-ambiguous';
		}

		function mergeAccountingSummary(row, ledger, state = 'ready') {
		  if (state !== 'ready' || !ledger || ledger.sessionId !== row.id || ledger.asOfSeq !== row.asOfSeq) {
		    return { ...row, accountingState: state === 'ready' ? 'unavailable' : state, accountingCoverage: row.eventCoverage };
		  }
		  const coverage = ledger.coverage ?? {};
		  const own = ledger.own;
		  if (!chooseLedger(own, coverage)) return { ...row, accountingState: state, accountingCoverage: { ...row.eventCoverage, ...coverage, complete: false } };

		  const ambiguous = isReplacementAmbiguous(coverage);
		  const allowOrdinary = !ambiguous;
		  const routes = aggregateRouteRows(row.routes, ledger.byRoute, allowOrdinary);
		  const billingTotal = accountingBills(row.billing?.total, own?.billing, allowOrdinary);
		  const routeDays = new Map();
		  const eventRouteDays = new Map((row.routeDayUsage?.days ?? []).map(entry => [entry.day, entry.routes]));
		  const ledgerRouteDays = new Map();
		  for (const route of ledger.byRouteDay ?? []) {
		    const day = accountingDateIndex(route.date);
		    if (day === undefined) continue;
		    if (!ledgerRouteDays.has(day)) ledgerRouteDays.set(day, []);
		    ledgerRouteDays.get(day).push(route);
		  }
		  for (const day of new Set([...eventRouteDays.keys(), ...ledgerRouteDays.keys()])) {
		    const entries = aggregateRouteRows(eventRouteDays.get(day), ledgerRouteDays.get(day), allowOrdinary);
		    if (entries.length) routeDays.set(day, entries);
		  }
		  const eventDays = new Map((row.billing?.days ?? []).map(entry => [entry.day,
		    allowOrdinary ? entry.billing.filter(bill => !isBuddyAccountingRoute(bill)) : []]));
		  const ledgerDays = new Map();
		  for (const entry of ledger.byDay ?? []) {
		    const day = accountingDateIndex(entry.date);
		    if (day !== undefined) ledgerDays.set(day, entry);
		  }
		  const days = [];
		  const billingDays = [];
		  for (const day of new Set([...routeDays.keys(), ...ledgerDays.keys(), ...eventDays.keys()])) {
		    const ordinary = (routeDays.get(day) ?? []).filter(route => !isBuddyAccountingRoute(route));
		    const fact = ledgerDays.get(day);
		    // The byDay ledger partition includes session-level bills as well as known
		    // requests. It is authoritative for its own dates.
		    const dailyBills = [...(eventDays.get(day) ?? []), ...readBillingRows(fact?.billing)];
		    const dailyTokens = sumAccountingTokens([...ordinary.map(route => route.tokens), fact?.tokens]);
		    const tokenCount = ordinary.reduce((sum, route) => sum + countOf(route.tokenCount), 0) + countOf(fact?.tokenCount);
		    const requestCount = ordinary.reduce((sum, route) => sum + countOf(route.requestCount), 0) + countOf(fact?.requestCount);
		    if (tokenCount || requestCount || dailyBills.length || hasUsage(dailyTokens)) days.push({ day, tokens: dailyTokens, tokenCount, requestCount });
		    if (dailyBills.length) billingDays.push({ day, billing: dailyBills });
		  }
		  const byDate = (a, b) => a.day - b.day;
		  days.sort(byDate);
		  billingDays.sort(byDate);
		  const ordinary = allowOrdinary ? row.routes.filter(route => !isBuddyAccountingRoute(route)) : [];
		  const finalRoutes = includeBillingRoutes(routes, billingTotal);
		  const eventOrdinaryCount = field => ordinary.reduce((n, route) => n + countOf(route[field]), 0);
		  const missingPartitions = !Array.isArray(ledger.byRoute) || !Array.isArray(ledger.byDay) || !Array.isArray(ledger.byRouteDay) ||
		    (ordinary.length > 0 && !row.routeDayUsage);
		  const eventOnly = ordinary.some(routeHasFacts);
		  const ordinaryCoverage = eventOnly ? row.eventCoverage : undefined;
		  const ordinaryBillIncomplete = billingTotal.some(bill => !isBuddyAccountingRoute(bill) && (bill.missing || bill.pending));
		  return {
		    ...row,
		    routes: finalRoutes,
		    usage: sumAccountingTokens([...ordinary.map(route => route.tokens), own.tokens]),
		    requestCount: eventOrdinaryCount('requestCount') + countOf(own.requestCount),
		    tokenCount: eventOrdinaryCount('tokenCount') + countOf(own.tokenCount),
		    requestCountKnown: !eventOnly || row.requestCountKnown !== false,
		    dayUsage: { ...row.dayUsage, days, first: days[0]?.day ?? null, last: days.at(-1)?.day ?? null, offsetMinutes: row.offsetMinutes },
		    routeDayUsage: { ...row.routeDayUsage, days: [...routeDays].map(([day, routes]) => ({ day, routes })).sort(byDate) },
		    billing: { ...row.billing, total: billingTotal, days: billingDays },
		    accountingState: state,
		    accountingLedger: ledger,
		    accountingCoverage: { ...ordinaryCoverage, ...coverage,
		      complete: coverage.complete === true && !eventOnly && !missingPartitions && !row.ownershipUnknown && !ambiguous,
		      reason: coverage.reason ?? (eventOnly ? 'event-log-partial' : undefined),
		      billingComplete: coverage.billingComplete !== false && !ordinaryBillIncomplete,
		      missingTokenRequests: countOf(coverage.missingTokenRequests) + Math.max(0, eventOrdinaryCount('requestCount') - eventOrdinaryCount('tokenCount')),
		      dateComplete: coverage.dateComplete !== false && !missingPartitions,
		      ownershipUnknown: row.ownershipUnknown, separateEvents: ambiguous },
		    eventReference: coverage.complete !== true || ambiguous || row.ownershipUnknown ?
		      row.eventReference ?? { routes: row.routes, billing: row.billing, dayUsage: row.dayUsage, requestCountKnown: row.requestCountKnown } : undefined,
		  };
		}

		function mergeAccountingTurn(event, ledger, legacyBills, coverage, sameRevision = true) {
		  const original = { ...event, billing: readBillingRows(event?.billing ?? legacyBills), coverage: event?.coverage ?? coverage };
		  if (!sameRevision) return original;
		  if (!ledger) {
		    // A selected-turn ledger query may prove it has no Buddy facts. Preserve
		    // inherited event history separately when its owner has not been resolved.
		    if (coverage?.complete !== true || event?.inherited || !event) return original;
		    ledger = { tokens: zeroUsage(), tokenCount: 0, requestCount: 0, billing: [], coverage };
		  }
		  const turnCoverage = ledger.coverage ?? coverage;
		  if (!chooseLedger(ledger, turnCoverage)) return { ...original, children: ledger.children, coverage: { ...original.coverage, ...coverage, ...turnCoverage, complete: false } };
		  const ambiguous = isReplacementAmbiguous(coverage) || isReplacementAmbiguous(ledger.coverage);
		  const partitioned = Array.isArray(event?.byRoute) || event === undefined;
		  // If legacy events cannot be partitioned, retain their counters separately.
		  const allowOrdinary = partitioned && !ambiguous;
		  const ordinary = allowOrdinary ? (event?.byRoute ?? []).filter(route => !isBuddyAccountingRoute(route)) : [];
		  const tokenCount = ordinary.reduce((n, route) => n + countOf(route.tokenCount), 0) + countOf(ledger.tokenCount);
		  const tokens = sumAccountingTokens([...ordinary.map(route => route.tokens), ledger.tokens]);
		  const eventOnly = ordinary.some(routeHasFacts);
		  return {
		    tokens: tokenCount > 0 || hasUsage(tokens) ? tokens : undefined,
		    tokenCount,
		    requestCount: ordinary.reduce((n, route) => n + countOf(route.requestCount), 0) + countOf(ledger.requestCount),
		    billing: accountingBills(event?.billing ?? legacyBills, ledger.billing, allowOrdinary),
		    inherited: Boolean(ledger.inherited) || Boolean(event?.inherited),
		    mixedInherited: ledger.mixedInherited === true || Boolean(event?.ownedRequestCount && event?.inheritedRequestCount),
		    children: ledger.children ?? [],
		    coverage: { ...(eventOnly ? event?.coverage : undefined), ...coverage, ...ledger.coverage,
		      complete: coverage?.complete === true && ledger.coverage?.complete !== false && partitioned && !ambiguous && !eventOnly,
		      reason: ledger.coverage?.reason ?? coverage?.reason ?? (eventOnly ? 'event-log-partial' : undefined) },
		    eventReference: event && (!partitioned || ambiguous || coverage?.complete !== true || turnCoverage?.complete !== true) ? original : undefined,
		    ledger: true,
		  };
		}

		function useAccountingQuery(client, input) {
		  const key = accountingQueryKey(input);
		  const [result, setResult] = react.useState(undefined);
		  react.useEffect(() => {
		    if (!client || !key) return;
		    return client.subscribe(JSON.parse(key), snapshot => setResult({ client, key, snapshot }));
		  }, [client, key]);
		  if (!client || !key) return ACCOUNTING_UNAVAILABLE;
		  return result?.client === client && result.key === key ? result.snapshot : ACCOUNTING_LOADING;
		}

		// Catalog seats are retained across unrelated list ticks. The cache batches
		// compatible summary queries and cancels old cuts when the seats disappear.
		function useAccountingRows(client, rows) {
		  const [results, setResults] = react.useState(() => new Map());
		  const active = react.useRef(undefined);
		  const signature = react.useMemo(() => JSON.stringify(rows.map(row => accountingQueryKey(accountingInputForRow(row))).filter(Boolean)), [rows]);
		  react.useEffect(() => {
		    if (!client) return;
		    const owner = { seats: new Map(), snapshots: new Map(), queued: false, live: true, client };
		    active.current = owner;
		    return () => {
		      owner.live = false;
		      for (const dispose of owner.seats.values()) dispose();
		      if (active.current === owner) active.current = undefined;
		    };
		  }, [client]);
		  react.useEffect(() => {
		    const owner = active.current;
		    if (!owner || owner.client !== client) return;
		    const desired = new Set(JSON.parse(signature));
		    const publish = () => {
		      if (owner.queued) return;
		      owner.queued = true;
		      queueMicrotask(() => {
		        owner.queued = false;
		        if (owner.live) setResults(new Map(owner.snapshots));
		      });
		    };
		    for (const key of desired) {
		      if (owner.seats.has(key)) continue;
		      owner.seats.set(key, client.subscribe(JSON.parse(key), snapshot => {
		        owner.snapshots.set(key, { client, snapshot });
		        publish();
		      }));
		    }
		    for (const [key, dispose] of owner.seats) {
		      if (desired.has(key)) continue;
		      dispose();
		      owner.seats.delete(key);
		      owner.snapshots.delete(key);
		      publish();
		    }
		  }, [client, signature]);
		  return react.useMemo(() => rows.map(row => {
		    const key = accountingQueryKey(accountingInputForRow(row));
		    const result = results.get(key);
		    const snapshot = !client || !key ? ACCOUNTING_UNAVAILABLE : result?.client === client ? result.snapshot : ACCOUNTING_LOADING;
		    return mergeAccountingSummary(row, snapshot.row, snapshot.state);
		  }), [client, rows, results]);
		}

		/**
		 * 阈值监听：订阅会话列表，按自有事件统计提醒软阈值。
		 * 账本刷新由可见面板驱动，此处保持被动，不为后台提醒制造 RPC 流量。
		 */
		function startThresholdWatch(list, t) {
		  if (list === null || typeof list !== 'object' || typeof list.subscribe !== 'function') return () => {};
		  let lastTotalsKey;
		  const cache = new Map();
		  const evaluate = () => {
		    const thresholds = loadThresholds();
		    if (thresholds.tokens === null && thresholds.amount === null) return;
		    const snapshot = list.getSnapshot();
		    if (!snapshot || typeof snapshot !== 'object') return;
		    const sessions = catalogSessions(snapshot);
		    const rows = [];
		    const active = new Set();
		    let tokens = 0;
		    for (const session of sessions) {
		      const id = sessionIdOf(session);
		      active.add(id);
		      const row = projectRow(session, listProjectionValues(snapshot, session), cache.get(id));
		      cache.set(id, row);
		      tokens += totalOf(row.usage);
		      rows.push(row);
		    }
		    for (const id of cache.keys()) if (!active.has(id)) cache.delete(id);
		    const amounts = mergeBilling(rows).filter(bucket => isSummable(bucket.unit) && bucket.actualCount > 0)
		      .map(bucket => ({ unit: bucket.unit, namespace: bucket.namespace, value: bucket.actual }));
		    const key = JSON.stringify([thresholds, tokens, amounts]);
		    if (key === lastTotalsKey) return;
		    lastTotalsKey = key;
		    const crossed = crossedThresholds(thresholds, { tokens, amounts });
		    const notified = loadNotified();
		    const fresh = freshCrossings(crossed, notified);
		    if (!fresh.length) return;
		    for (const entry of fresh) notified[thresholdNoticeKey(entry)] = entry.threshold;
		    saveNotified(notified);
		    for (const entry of fresh) {
		      const label = entry.kind === 'tokens' ? formatCompact(entry.value) : billingAmount(entry.value, entry, t);
		      const threshold = entry.kind === 'tokens' ? formatCompact(entry.threshold) : billingAmount(entry.threshold, entry, t);
		      console.info(`[${NS}] ${t('threshold.crossed', { value: label, threshold })}`);
		    }
		  };
		  evaluate();
		  const dispose = list.subscribe(evaluate);
		  return typeof dispose === 'function' ? dispose : () => {};
		}

		/**
		 * 会话树：把扁平的会话列表整理成父子层级。
		 *
		 * DSH 的会话可以有父会话（分支与子代理）。侧栏按树展示，面板若只列平表，
		 * 用户会看到一堆同名条目却分不清谁是谁的分支。
		 */

		/**
		 * 构造会话索引。
		 * @param rows - 行数组。
		 * @returns `{ byId, childrenOf }`。
		 */
		function indexRows(rows) {
		  const byId = new Map();
		  const childrenOf = new Map();
		  for (const row of rows) byId.set(row.id, row);
		  for (const row of rows) {
		    const parent = row.parentSession;
		    if (parent === null || !byId.has(parent)) continue;
		    const children = childrenOf.get(parent);
		    if (children === undefined) childrenOf.set(parent, [row]);
		    else children.push(row);
		  }
		  return { byId, childrenOf };
		}

		/**
		 * 计算每个会话的深度。
		 *
		 * 用迭代而非递归：异常数据可能构成环，递归会栈溢出。
		 * @param rows - 行数组。
		 * @returns `id → depth` 映射。
		 */
		function depthOf(rows) {
		  const { byId } = indexRows(rows);
		  const depths = new Map();
		  for (const row of rows) {
		    let depth = 0;
		    let cursor = row.parentSession;
		    const seen = new Set([row.id]);
		    while (cursor !== null && byId.has(cursor) && !seen.has(cursor)) {
		      seen.add(cursor);
		      depth += 1;
		      cursor = byId.get(cursor).parentSession;
		    }
		    depths.set(row.id, depth);
		  }
		  return depths;
		}

		/**
		 * 把行按树顺序排列：父在前，子紧随其后。
		 *
		 * 顶部会话按当前排序键排序，子会话保持同样的排序规则，使层级与顺序都可预测。
		 * @param rows - 已筛选的行。
		 * @param filters - 筛选（读取排序键）。
		 * @returns 树顺序的行数组。
		 */
		function treeOrder(rows, filters) {
		  const { byId, childrenOf } = indexRows(rows);
		  const roots = rows.filter((row) => row.parentSession === null || !byId.has(row.parentSession));
		  const ordered = [];
		  const visited = new Set();

		  const walk = (row) => {
		    if (visited.has(row.id)) return;
		    visited.add(row.id);
		    ordered.push(row);
		    const children = childrenOf.get(row.id);
		    if (children === undefined) return;
		    for (const child of sortRows(children, filters)) walk(child);
		  };

		  for (const root of sortRows(roots, filters)) walk(root);
		  // 环上的行不会被任何根触达，补在末尾，保证一条都不丢。
		  for (const row of sortRows(rows, filters)) if (!visited.has(row.id)) ordered.push(row);
		  return ordered;
		}

		/** 面板跟随宿主主题。共享详情样式的面板专用调整限定在根节点下。 */
		const STYLESHEET = `
		.dshTuv_root{container:tuv / inline-size;height:100%;min-height:0;min-width:0;overflow:auto;scrollbar-gutter:stable;
		  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5;letter-spacing:0;
		  --dsh-tuv-hairline:1px;--dsh-tuv-fs-sm:14px;--dsh-tuv-fs-xs:13px;--dsh-tuv-fs-2xs:12px;
		  --tuv-rule:1px solid var(--dsw-alias-border-l2);--tuv-faint:var(--dsw-alias-label-secondary);
		  --tuv-accent:var(--dsw-alias-link,var(--dsw-alias-brand-primary));
		  --tuv-ink:color-mix(in srgb,var(--tuv-accent) 70%,var(--dsw-alias-label-primary));
		  --tuv-tint:color-mix(in srgb,var(--tuv-accent) 11%,var(--dsw-alias-bg-base))}
		.dshTuv_root,.dshTuv_root *{box-sizing:border-box}
		.dshTuv_root :is(button,input,select){font-family:inherit;letter-spacing:0;max-width:100%;min-width:0}
		.dshTuv_root :is(button,select,summary){cursor:pointer}
		.dshTuv_root :is(button:disabled,select:disabled){opacity:.48;cursor:default}
		.dshTuv_root :is(button,select,input,summary,[role=slider]):focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:1px;z-index:1}
		.dshTuv_root button svg{flex:none;vertical-align:middle}
		.dshTuv_frame{max-width:2160px;margin-inline:auto;padding:10px 20px 32px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
		.dshTuv_header,.dshTuv_views,.dshTuv_ranges,.dshTuv_filters,.dshTuv_selection,.dshTuv_usedOnly,.dshTuv_sectionHead{
		  display:flex;align-items:center;flex-wrap:wrap;min-width:0;gap:8px}
		.dshTuv_header{gap:6px 24px;padding-block:0 8px;border-bottom:var(--tuv-rule)}
		.dshTuv_title{font-size:18px;font-weight:600;margin:0}
		.dshTuv_views{gap:4px}
		.dshTuv_ranges{gap:2px;padding:2px;border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
		.dshTuv_header>.dshTuv_ranges{margin-inline-start:auto}
		.dshTuv_range{padding:4px 10px;border-radius:6px;border:none;background:transparent;color:var(--dsw-alias-label-secondary);
		  font-size:var(--dsh-tuv-fs-sm);cursor:pointer;transition:background ${MOTION.stagger} ${MOTION.ease}}
		.dshTuv_range:hover{background:var(--dsw-alias-bg-layer-2)}
		.dshTuv_range[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}

		.dshTuv_root :is(.dshTuv_range,.dshTuv_clear,.dshTuv_filterToggle,.dshTuv_command){
		  display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:min(44px,100%);
		  padding:6px 12px;border:none;border-radius:6px;background:transparent;color:var(--tuv-faint);font-size:14px;white-space:normal;overflow-wrap:anywhere}
		.dshTuv_root :is(.dshTuv_range,.dshTuv_clear,.dshTuv_filterToggle):enabled:hover{background:var(--tuv-tint);color:var(--tuv-ink)}
		.dshTuv_root .dshTuv_range[aria-pressed=true]{background:var(--tuv-tint);color:var(--tuv-ink);font-weight:600;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--tuv-accent) 42%,transparent)}
		.dshTuv_views .dshTuv_range{border-radius:0}
		.dshTuv_views .dshTuv_range[aria-pressed=true]{background:transparent;box-shadow:inset 0 -2px var(--tuv-accent)}
		.dshTuv_root .dshTuv_filterToggle{display:none}
		.dshTuv_root .dshTuv_command,.dshTuv_root .dshTuv_filterToggle[aria-expanded=true]{background:var(--tuv-tint);color:var(--tuv-ink);font-weight:600}
		.dshTuv_root .dshTuv_command:hover{box-shadow:inset 0 0 0 1px var(--tuv-accent)}
		.dshTuv_filters{padding-block:10px;gap:8px 12px}
		.dshTuv_select,.dshTuv_input{min-height:44px;padding:7px 10px;border-radius:6px;border:var(--tuv-rule);text-overflow:ellipsis;
		  background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:14px}
		.dshTuv_filters .dshTuv_select{flex:1 1 150px;width:0;max-width:290px}
		.dshTuv_filters .dshTuv_input{flex:2 1 180px;width:0;max-width:420px}
		.dshTuv_usedOnly{min-height:44px;cursor:pointer}
		.dshTuv_usedOnly input{width:17px;height:17px;accent-color:var(--tuv-accent);margin:0}
		.dshTuv_filters .dshTuv_clear{margin-inline-start:auto}
		.dshTuv_selection{gap:4px 12px;padding-inline:10px;background:var(--tuv-tint);border-inline-start:3px solid var(--tuv-accent)}
		.dshTuv_frame>.dshTuv_billNote{margin:0 0 10px;color:var(--tuv-faint);font-size:13px}
		.dshTuv_kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding-block:16px;row-gap:14px;
		  border-block:var(--tuv-rule);background:var(--dsw-alias-bg-layer-1)}
		.dshTuv_kpi{min-width:0;padding-inline:20px;border-inline-start:var(--tuv-rule)}
		.dshTuv_kpi:first-child{border:0}
		.dshTuv_kpiLabel{margin:0 0 4px;color:var(--tuv-faint);font-size:13px}
		.dshTuv_kpiValue{margin:0;font-size:26px;line-height:1.25;font-weight:600}
		.dshTuv_exact{font-size:13px;color:var(--tuv-faint);margin-top:2px}
		.dshTuv_kpi:first-child .dshTuv_kpiValue{color:var(--tuv-accent)}
		.dshTuv_overview{display:grid;grid-template-columns:minmax(0,1fr);gap:14px 28px;padding-top:10px;align-items:start}
		.dshTuv_section{min-width:0;container:section / inline-size}
		.dshTuv_sectionHead{min-height:48px;justify-content:space-between;margin-bottom:10px;gap:6px}
		.dshTuv_sectionHead h3{margin:0;font-size:16px;font-weight:600}
		.dshTuv_sectionHead>span{font-size:13px;color:var(--tuv-faint)}
		.dshTuv_section+.dshTuv_section{border-top:var(--tuv-rule);padding-top:8px}
		@container tuv (min-width:800px){
		  .dshTuv_overview{grid-template-columns:repeat(2,minmax(0,1fr))}
		  .dshTuv_trendSection,.dshTuv_activitySection,.dshTuv_overview[data-bills=false] .dshTuv_modelsSection{grid-column:1/-1}
		}
		@container tuv (min-width:1000px){
		  .dshTuv_overview{grid-template-columns:minmax(0,1.08fr) minmax(0,.92fr);column-gap:32px}
		  .dshTuv_overview .dshTuv_activitySection{grid-area:1/1;border:0;padding:0}
		  .dshTuv_overview .dshTuv_trendSection{grid-area:1/2;border:0;padding:0}
		}
		@container tuv (min-width:1600px){
		  .dshTuv_frame{padding:16px 32px 40px}
		  .dshTuv_kpi{padding-inline:28px}
		  .dshTuv_kpiValue{font-size:30px}
		  .dshTuv_overview{grid-template-columns:minmax(0,1.32fr) minmax(0,1.14fr) minmax(0,1fr);column-gap:40px}
		  .dshTuv_overview .dshTuv_activitySection{grid-row:1/3}
		  .dshTuv_overview .dshTuv_modelsSection,.dshTuv_overview[data-bills=false] .dshTuv_modelsSection{grid-area:1/3/3/4;border:0;padding:0}
		  .dshTuv_billingSection{grid-area:2/2}
		  .dshTuv_overview[data-bills=false] .dshTuv_trendSection{grid-row:1/3}
		}
		@container tuv (width < 800px){
		  .dshTuv_frame{padding-inline:16px}
		  .dshTuv_filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
		  .dshTuv_filters :is(.dshTuv_input,.dshTuv_select){width:100%;max-width:none}
		  .dshTuv_input{grid-column:1/-1}
		  .dshTuv_header{column-gap:10px}
		}
		@container tuv (width < 720px){
		  .dshTuv_kpis{grid-template-columns:repeat(2,minmax(0,1fr));padding-block:12px}
		  .dshTuv_kpi{padding-inline:12px}
		  .dshTuv_kpi:nth-child(odd){border:0}
		  .dshTuv_kpiValue{font-size:24px}
		}
		@container tuv (width < 600px){
		  .dshTuv_frame{padding:6px 12px 24px}
		  .dshTuv_header{display:grid;grid-template-columns:auto minmax(0,1fr) auto;margin-bottom:8px;gap:4px}
		  .dshTuv_header>.dshTuv_views{grid-column:2/-1;justify-self:end;justify-content:flex-end}
		  .dshTuv_header>.dshTuv_ranges{grid-column:1/3;justify-self:start;margin:0}
		  .dshTuv_root .dshTuv_filterToggle{display:inline-flex}
		  .dshTuv_filters[data-open=false]{display:none}
		  .dshTuv_filters{padding-top:0}
		  .dshTuv_root :is(.dshTuv_range,.dshTuv_filterToggle,.dshTuv_clear){padding-inline:8px}
		  .dshTuv_root :is(.dshTuv_select,.dshTuv_input){font-size:16px}
		  .dshTuv_sectionHead{margin-bottom:6px}
		  .dshTuv_overview{padding-top:8px}
		}
		@container tuv (width < 360px){
		  .dshTuv_frame{padding-inline:8px}
		  .dshTuv_root .dshTuv_header :is(.dshTuv_range,.dshTuv_filterToggle){padding-inline:5px;font-size:13px}
		  .dshTuv_title{font-size:16px}
		}

		.dshTuv_monthNav,.dshTuv_monthTotal,.dshTuv_legend,.dshTuv_dayDetail,.dshTuv_readout{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
		.dshTuv_monthNav{gap:2px;margin-bottom:6px}
		.dshTuv_monthNav .dshTuv_select{flex:1 1 100px;max-width:210px;text-align:center;font-weight:600;background:transparent;border-color:transparent;padding-inline:4px}
		.dshTuv_monthNav .dshTuv_select:hover{border:var(--tuv-rule)}
		.dshTuv_monthNav .dshTuv_range:last-child{margin-inline-start:auto}
		.dshTuv_monthGrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;text-align:center}
		.dshTuv_weekday,.dshTuv_legend,.dshTuv_period,.dshTuv_provider{font-size:13px;color:var(--tuv-faint)}
		.dshTuv_weekday{padding-block:4px}
		.dshTuv_day{position:relative;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;align-content:center;gap:5px;
		  min-height:64px;border:0;border-radius:8px;padding:6px 0;font-size:14px;line-height:1.2;font-variant-numeric:tabular-nums;
		  color:inherit;background:var(--dsw-alias-bg-layer-2)}
		.dshTuv_dayUsage{font-size:14px;min-height:1.2em;font-weight:600;white-space:nowrap}
		.dshTuv_dayUsage[data-size=short]{display:none}
		.dshTuv_day:is([data-level='0'],[data-level='1']) .dshTuv_dayUsage{color:var(--tuv-ink)}
		.dshTuv_day[data-empty]{background:none}
		.dshTuv_calendar [data-level='1']{--heat:12%}
		.dshTuv_calendar [data-level='2']{--heat:24%}
		.dshTuv_calendar [data-level='3']{--heat:36%}
		.dshTuv_calendar [data-level='4']{--heat:48%}
		.dshTuv_calendar [data-level]:not([data-level='0']){background:color-mix(in srgb,var(--tuv-accent) var(--heat),var(--dsw-alias-bg-base))}
		.dshTuv_day[aria-current=date] .dshTuv_dayNumber{font-weight:700;text-decoration:underline;text-underline-offset:2px}
		.dshTuv_day[data-billing=true]::after{content:'';position:absolute;top:5px;inset-inline-end:5px;width:5px;height:5px;border-radius:50%;background:currentColor}
		.dshTuv_day:enabled:hover{box-shadow:inset 0 0 0 1px var(--tuv-accent)}
		.dshTuv_calendar .dshTuv_day[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--tuv-ink);font-weight:700}
		@container section (min-width:680px){
		  .dshTuv_day{min-height:70px;font-size:15px}
		  .dshTuv_dayUsage{font-size:16px}
		}
		@container section (width < 500px){
		  .dshTuv_day{min-height:54px;border-radius:6px;gap:4px}
		  .dshTuv_dayUsage{font-size:12px}
		  .dshTuv_monthGrid{gap:3px}
		}
		@container section (width < 360px){
		  .dshTuv_dayUsage[data-size=full]{display:none}
		  .dshTuv_dayUsage[data-size=short]{display:block}
		  .dshTuv_monthGrid{gap:3px 2px}
		  .dshTuv_day[data-billing=true]::after{width:4px;height:4px;inset-inline-end:3px;top:4px}
		}
		.dshTuv_legend,.dshTuv_monthTotal,.dshTuv_readout{justify-content:space-between}
		.dshTuv_legend{margin-block:10px 8px;gap:6px 12px}
		.dshTuv_legend span{display:flex;align-items:center;gap:4px}
		.dshTuv_legend i{width:14px;height:12px;border-radius:3px}
		.dshTuv_legend .dshTuv_billDot{width:5px;height:5px;border-radius:50%;background:currentColor}
		.dshTuv_monthTotal{padding-block:8px;border-top:var(--tuv-rule)}
		.dshTuv_dayDetail{padding-top:8px;border-top:var(--tuv-rule)}
		.dshTuv_dayDetail>div{width:100%}
		.dshTuv_dayDetail>div>div{color:var(--tuv-faint);margin-top:4px;font-size:13px}
		.dshTuv_single{display:grid;gap:6px;margin-top:16px;border-inline-start:3px solid var(--tuv-accent);padding:8px 14px;background:var(--tuv-tint)}
		.dshTuv_single strong{font-size:20px}
		.dshTuv_readout{margin-top:6px}
		.dshTuv_readout>span,.dshTuv_monthTotal>span{color:var(--tuv-faint)}
		.dshTuv_chart{--axis:64px;--end:18px}
		.dshTuv_plot{position:relative;height:196px;margin:26px var(--end) 14px var(--axis);touch-action:pan-y pinch-zoom;cursor:crosshair;color:var(--tuv-accent)}
		.dshTuv_plot svg{position:absolute;width:100%;height:100%;inset:0;overflow:visible}
		.dshTuv_guide{position:absolute;width:100%;height:1px;background:var(--dsw-alias-border-l2)}
		.dshTuv_guide>span{position:absolute;right:calc(100% + 8px);width:calc(var(--axis) - 8px);transform:translateY(-50%);text-align:right;font-size:12px;color:var(--tuv-faint)}
		.dshTuv_marker{position:absolute;height:100%;border-left:1px dashed var(--tuv-faint)}
		.dshTuv_point{position:absolute;border-radius:50%;background:currentColor;width:6px;height:6px;transform:translate(-50%,-50%)}
		.dshTuv_point[data-current=true]{z-index:1;width:12px;height:12px;border:2px solid var(--dsw-alias-bg-base);box-shadow:0 0 0 1px currentColor}
		.dshTuv_ticks{display:flex;justify-content:space-between;margin:0 var(--end) 12px var(--axis);color:var(--tuv-faint);font-size:12px}
		.dshTuv_ticks span{width:0;display:flex;justify-content:center;white-space:nowrap}
		.dshTuv_ranking{list-style:none;display:grid;gap:14px 32px;margin:0;padding:0}
		.dshTuv_ranking li{display:grid;grid-template-columns:20px minmax(0,1fr) fit-content(46%);gap:5px 8px;align-items:baseline}
		.dshTuv_ranking strong{text-align:right}
		.dshTuv_provider{display:block}
		.dshTuv_place{color:var(--tuv-faint);font-size:13px}
		.dshTuv_track{grid-column:2/-1;background:var(--dsw-alias-bg-layer-2)}
		.dshTuv_track,.dshTuv_track>div{height:5px;border-radius:3px}
		.dshTuv_track>div{background:var(--tuv-accent)}
		.dshTuv_charges,.dshTuv_charges>span{display:block;overflow-wrap:anywhere}
		.dshTuv_billingSection .dshTuv_billLine{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);font-size:14px;padding:8px 0}
		.dshTuv_billingSection .dshTuv_billLine+.dshTuv_billLine{border-top:var(--tuv-rule)}
		.dshTuv_billingSection .dshTuv_billLine bdi{color:var(--tuv-faint)}
		.dshTuv_billingSection .dshTuv_charges{text-align:right}
		@container section (min-width:800px){
		  .dshTuv_ranking{grid-template-columns:repeat(2,minmax(0,1fr))}
		}
		@container section (width < 420px){
		  .dshTuv_ticks span:nth-child(even){display:none}
		  .dshTuv_readout{display:grid;justify-content:start;gap:2px}
		  .dshTuv_plot{height:156px}
		  .dshTuv_billingSection .dshTuv_billLine{display:block}
		  .dshTuv_billingSection .dshTuv_charges{text-align:start;margin-top:4px}
		}
		@container tuv (min-width:1000px) and (width < 1600px){
		  .dshTuv_plot{height:264px}
		}
		@container tuv (min-width:1600px){
		  .dshTuv_overview[data-bills=false] .dshTuv_plot{height:300px}
		}

		.dshTuv_table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:var(--dsh-tuv-fs-sm)}
		.dshTuv_th,.dshTuv_td{padding:8px 10px;white-space:normal;overflow-wrap:anywhere;border-bottom:var(--dsh-tuv-hairline) solid var(--dsw-alias-border-l2)}
		.dshTuv_th{text-align:left;font-weight:600;font-size:var(--dsh-tuv-fs-xs);color:var(--dsw-alias-label-secondary);position:relative}
		.dshTuv_th[data-numeric="true"]{text-align:right}
		.dshTuv_th button{background:none;border:none;color:inherit;font:inherit;cursor:pointer;padding:0;min-height:44px;min-width:min(44px,100%);max-width:100%;white-space:normal;overflow-wrap:anywhere}
		.dshTuv_td{vertical-align:top}
		.dshTuv_td[data-numeric="true"]{text-align:right;font-variant-numeric:tabular-nums}
		.dshTuv_row:hover{background:var(--dsw-alias-bg-layer-2)}
		.dshTuv_row[data-expanded=true]{background:var(--tuv-tint)}
		.dshTuv_row .dshTuv_td{vertical-align:middle}
		.dshTuv_session{display:flex;align-items:center;flex-wrap:wrap;gap:2px 6px;min-width:0}
		.dshTuv_sessionTitle{display:flex;align-items:center;gap:6px;min-height:44px;flex:1 1 110px;white-space:normal;overflow-wrap:anywhere}
		.dshTuv_sessionTitle bdi{min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
		.dshTuv_sessionTitle[aria-expanded=true] bdi{display:block}
		.dshTuv_summaryMeta,.dshTuv_sort,.dshTuv_sort label{display:flex;align-items:center;justify-content:space-between;gap:6px 10px;flex-wrap:wrap}
		.dshTuv_summaryMeta{font-size:13px;color:var(--tuv-faint);margin-block:4px;align-items:baseline}
		.dshTuv_summaryMeta>*{min-width:0;max-width:100%}
		.dshTuv_summaryMeta strong,.dshTuv_summaryMeta .dshTuv_cellCost{color:var(--dsw-alias-label-primary);font-size:14px}
		.dshTuv_sortCaption{padding:6px 0;border-block:var(--tuv-rule);text-align:start}
		.dshTuv_sort label{flex:auto;justify-content:flex-start}
		.dshTuv_sort .dshTuv_select{flex:1 1 90px;max-width:min(180px,100%)}
		.dshTuv_sourceTag{display:inline-block;box-sizing:border-box;max-width:100%;padding:1px 6px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);
		  font-size:var(--dsh-tuv-fs-2xs);color:var(--dsw-alias-label-secondary);white-space:normal;overflow-wrap:anywhere}
		@container (width < 720px){
		  .dshTuv_th,.dshTuv_td{padding-inline:6px}
		}

		.dshTuv_empty{padding:32px 16px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:var(--dsh-tuv-fs-sm)}
		.dshTuv_muted{color:var(--dsw-alias-label-secondary)}

		.dshTuv_billSection{margin-top:12px;padding-top:10px;border-top:var(--dsh-tuv-hairline) solid var(--dsw-alias-border-l2)}
		.dshTuv_billHeading{font-size:var(--dsh-tuv-fs-xs);color:var(--dsw-alias-label-secondary);margin:0 0 6px}
		.dshTuv_billTotal{margin:0 0 6px;font-weight:600;font-variant-numeric:tabular-nums}
		.dshTuv_billRows{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
		.dshTuv_billLine{display:flex;justify-content:space-between;gap:10px;font-size:var(--dsh-tuv-fs-xs)}
		.dshTuv_billNote{margin:6px 0 0;font-size:var(--dsh-tuv-fs-2xs);color:var(--dsw-alias-label-secondary)}
		.dshTuv_billTurn{font-variant-numeric:tabular-nums;font-size:var(--dsh-tuv-fs-2xs);color:var(--dsw-alias-label-secondary)}
		.dshTuv_billKind{font-size:var(--dsh-tuv-fs-2xs);color:var(--dsw-alias-label-secondary);margin-left:4px}

		.dshTuv_sessionTitle{border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:2px 0;max-width:100%;min-width:0}
		.dshTuv_sessionTitle:hover{text-decoration:underline}
		.dshTuv_root .dshTuv_turnToggle,.dshTuv_root .dshTuv_observation summary{min-height:44px;padding-block:10px}
		.dshTuv_root .dshTuv_record{border-radius:0;border:0;border-bottom:var(--tuv-rule);padding:2px 0}
		.dshTuv_sourceTag{margin:1px 2px}
		.dshTuv_cellCost{white-space:normal;overflow-wrap:anywhere}
		.dshTuv_expandedCell{padding:10px 16px;border-bottom:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}
		.dshTuv_sessionDetails{min-width:0;overflow-wrap:anywhere;text-align:left}
		.dshTuv_sessionDetails .dshTuv_billLine>*{min-width:0}
		.dshTuv_sessionDetails .dshTuv_range,.dshTuv_sessionDetails .dshTuv_turnToggle{max-width:100%;white-space:normal;overflow-wrap:anywhere}
		.dshTuv_sessionDetails .dshTuv_turnToggle>*{min-width:0}
		.dshTuv_sessionDetails .dshTuv_tabs{display:flex;flex-wrap:wrap;gap:4px}
		@container (width < 600px){
		  .dshTuv_td{padding:6px 0 10px}
		  .dshTuv_sessionTitle{font-weight:600}
		  .dshTuv_summaryMeta .dshTuv_cellCost{text-align:start}
		  .dshTuv_expandedCell{padding-inline:8px}
		  .dshTuv_sessionDetails .dshTuv_billLine,.dshTuv_sessionDetails .dshTuv_turnToggle{flex-direction:column;gap:2px}
		  .dshTuv_sessionDetails .dshTuv_turnToggle span{text-align:left}
		}
		.dshTuv_pageControls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0}
		.dshTuv_range:disabled{opacity:.45;cursor:default}
		.dshTuv_records{list-style:none;margin:6px 0;padding:0;display:flex;flex-direction:column;gap:5px}
		.dshTuv_record{padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;overflow-wrap:anywhere}
		.dshTuv_recordPage{min-width:0;margin:10px 0}
		.dshTuv_recordPage h4,.dshTuv_children h4{margin:5px 0;font-size:12px;font-weight:600}
		.dshTuv_turnToggle{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;width:100%;text-align:left;background:none;color:inherit;border:0;padding:2px 0;font:inherit;cursor:pointer}
		.dshTuv_turnToggle span{text-align:right}
		.dshTuv_turnDetails{padding-top:10px}
		.dshTuv_fact{display:flex;flex-direction:column;gap:4px}
		.dshTuv_factTokens{font-variant-numeric:tabular-nums}
		.dshTuv_observation{margin:8px 0;color:var(--dsw-alias-label-secondary)}
		.dshTuv_observation summary{cursor:pointer}
		.dshTuv_chatDetails,.dshTuv_tokenDialog{--dsh-tuv-fs-xs:12px;--dsh-tuv-fs-2xs:11px;--dsh-tuv-fs-sm:13px;--dsh-tuv-hairline:1px;color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.5}
		.dshTuv_chatDetails{max-height:min(420px,60vh);overflow:auto;min-width:0}
		.dshTuv_tokenAnchor{display:inline-flex;align-items:center;min-width:0;max-width:100%;vertical-align:middle}
		.dshTuv_tokenPill{font:inherit;color:var(--dsw-alias-label-secondary);border:0;background:transparent;border-radius:4px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;padding:2px 4px}
		.dshTuv_tokenPill:hover,.dshTuv_tokenPill[aria-expanded=true]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
		.dshTuv_tokenDialog{position:fixed;z-index:10000;box-sizing:border-box;width:min(460px,calc(100vw - 24px));max-height:min(540px,70vh);overflow:auto;padding:12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);box-shadow:0 6px 28px color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent);bottom:12px;right:12px;overflow-wrap:anywhere;text-align:left}
		@supports (position-area:top right){.dshTuv_tokenDialog{inset:auto;position-area:top span-left;position-try-fallbacks:flip-block,flip-inline,flip-block flip-inline;margin:6px}}
		.dshTuv_dialogHead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
		.dshTuv_stockTurnMarker:empty{display:none}

		@media (prefers-reduced-motion:reduce){
		  .dshTuv_day,.dshTuv_range{transition:none}
		}
		`;

		/**
		 * 注入样式。
		 * @returns 清理函数。
		 */
		function installStyles() {
		  const element = document.createElement('style');
		  element.setAttribute('data-dsh-tuv', '');
		  element.textContent = STYLESHEET;
		  document.head.appendChild(element);
		  return () => element.remove();
		}

		/**
		 * 中英文案。
		 *
		 * 所有面向用户的文字都走这里，不硬编码在组件里：宿主可以在运行时切换语言，
		 * 硬编码的字符串会成为界面上唯一不跟随的文本。
		 */

		/** 简体中文词典，同时是本插件的键集来源。 */
		const zh = {
		  panel: 'Token 统计',
		  'view.overview': '概览',
		  'view.sessions': '会话',
		  'range.label': '统计范围',
		  'filter.label': '筛选',
		  'sort.label': '排序方式',
		  'sort.asc': '升序',
		  'sort.desc': '降序',
		  'session.archived': '已归档',
		  'session.child': '子会话',

		  'range.all': '全部',
		  'range.7d': '7 天',
		  'range.30d': '30 天',

		  'kpi.total': 'Token 总量',
		  'kpi.sessions': '会话数',
		  'kpi.models': '模型数',
		  'kpi.sources': '来源数',

		  'filter.model': '模型',
		  'filter.source': '来源',
		  'filter.allModels': '全部模型',
		  'filter.allSources': '全部来源',
		  'filter.search': '搜索会话',
		  'filter.reset': '重置筛选',
		  'filter.usedOnly': '仅有用量',
		  'filter.buckets': '显示 Token 明细',

		  'source.credit': '积分',
		  'source.money': '金额',
		  'source.tokenOnly': '仅 token',

		  'col.session': '会话',
		  'col.total': 'Token',
		  'col.source': '计费类型',
		  'col.cost': '费用',
		  'col.updated': '更新时间',
		  'col.share': '占比',
		  'col.input': '输入',
		  'col.cacheRead': '缓存读',
		  'col.cacheWrite': '缓存写',
		  'col.output': '输出',

		  'activity.title': '每日 Token 用量',
		  'activity.weekdayMon': '一',
		  'activity.weekdayTue': '二',
		  'activity.weekdayWed': '三',
		  'activity.weekdayThu': '四',
		  'activity.weekdayFri': '五',
		  'activity.weekdaySat': '六',
		  'activity.weekdaySun': '日',
		  'activity.prevMonth': '上个月',
		  'activity.nextMonth': '下个月',
		  'activity.clearDay': '取消选择该日',
		  'activity.noData': '该窗口内没有用量',
		  'activity.low': '少',
		  'activity.high': '多',
		  'activity.billed': '有费用记录',
		  'activity.monthUsage': '当月筛选合计',
		  'activity.partial': '部分未知',
		  'activity.months': '选择月份',
		  'activity.today': '今天',
		  'activity.emptyDay': '无记录',
		  'activity.sessions': '查看当日会话',
		  'chart.single': '仅一天有用量记录',
		  'chart.peak': '峰值',
		  'chart.range': '趋势周期',
		  'chart.dailyUsage': '每日用量',
		  'chart.top': '前 {count} 名',

		  'chart.trend': '每日趋势',
		  'chart.models': '模型排名',
		  'chart.noData': '暂无数据',

		  'empty.sessions': '没有匹配的会话',
		  'empty.hint': '换个时间范围，或清除模型与来源筛选',

		  'bill.session': '本会话费用',
		  'bill.total': '合计',
		  'bill.actual': '实报 {value}',
		  'bill.override': '配置价 {value}',
		  'bill.estimate': '估算 {value}',
		  'bill.missing': '{label} 缺失 {count} 笔',
		  'bill.partial': '另有 {label} 缺失 {count} 笔',
		  'bill.pending': '正在计算费用…',
		  'bill.empty': '本会话没有可计费请求',
		  'bill.branch': '本会话自分支点起计费，继承的历史不计入',
		  'bill.turn': '第 {turn} 轮：{summary}',
		  'bill.unknownProvider': '未知提供方',
		  'bill.unknownModel': '未知模型',
		  'bill.creditLabel': '积分',
		  'bill.moneyLabel': '金额',
		  'bill.currencyLabel': '{unit}',
		  'bill.tokenOnly': '该来源只记录 token，未配置金额',

		  'accounting.sessionDetails': '会话统计详情',
		  'accounting.lifetime': '会话完整统计',
		  'accounting.own': '本会话自有消耗',
		  'accounting.inclusive': '含已确认子会话',
		  'accounting.inclusiveBuddy': 'Buddy 用量（含已确认子会话）',
		  'accounting.turns': '逐轮消耗',
		  'accounting.turn': '第 {turn} 轮',
		  'accounting.auxiliary': '辅助请求及未分配会话账单',
		  'accounting.requests': '请求详情',
		  'accounting.bills': '账单详情',
		  'accounting.children': '独立子会话消耗',
		  'accounting.unknownTokens': 'Token 未知',
		  'accounting.unknownCharge': '费用未知',
		  'accounting.requestCount': '{count} 笔请求，{known} 笔已知 Token',
		  'accounting.partial': '部分统计',
		  'accounting.loading': '正在同步账本…',
		  'accounting.unavailable': '账本暂不可用，显示事件统计',
		  'accounting.reason.history-unscanned': '历史尚未扫描',
		  'accounting.reason.history-incomplete': '历史记录不完整',
		  'accounting.reason.history-cut-uncovered': '账本未覆盖此事件截点',
		  'accounting.reason.replacement-ambiguous': '路由替换归属不明确',
		  'accounting.reason.fork-owner-unresolved': '分支继承归属未确认',
		  'accounting.reason.event-log-partial': '仅有事件日志',
		  'accounting.datePartial': '日期统计覆盖不完整',
		  'accounting.childrenPartial': '部分子会话归属待确认',
		  'accounting.missingTokens': '{count} 笔请求的 Token 未知',
		  'accounting.billingPartial': '费用覆盖不完整',
		  'accounting.unsettled': '{count} 笔请求尚未结算',
		  'accounting.ownershipUnknown': '分支自有统计未知',
		  'accounting.catalogPartial': '{count} 个会话的统计尚不完整，合计为已知部分',
		  'accounting.projectionProgress': '历史统计缓存已读取 {ready}/{total} 个会话',
		  'accounting.projectionPaused': '自动刷新已暂停',
		  'accounting.projectionRefreshFailed': '目录刷新失败',
		  'accounting.projectionRefresh': '刷新统计目录',
		  'accounting.projectionRefreshing': '正在刷新统计目录…',
		  'accounting.pendingCount': '{label} 待结算 {count} 笔',
		  'accounting.unallocated': '其中未分配到轮次 {value}',
		  'accounting.eventReference': '事件统计参考',
		  'accounting.eventReferenceHint': '事件记录可能与账本重叠，仅供核对。',
		  'accounting.eventTurnReference': '事件轮次参考，可能与其他页账本轮次重叠。',
		  'accounting.eventRequests': '事件请求参考',
		  'accounting.ordinaryRequests': '普通路由请求',
		  'accounting.ledgerRequests': 'Buddy 账本请求',
		  'accounting.officialBills': '官方账单',
		  'accounting.billScope': '展示与此会话相关的官方账单及归属待确认记录。只有确认归属的金额计入合计。',
		  'accounting.turnBillScope': '展示已确认归属此轮次的官方账单。归属待确认记录及会话级未分配账单可在完整会话的账单详情中查看。',
		  'accounting.eventPartial': '事件日志保留最近 {count} / {total} 笔请求详情。',
		  'accounting.eventFiltered': '筛选后的事件请求记录 {count} 笔，历史记录可能不完整。',
		  'accounting.eventSource': '事件日志',
		  'accounting.inherited': '继承历史',
		  'accounting.mixedInherited': '含继承历史及自有请求',
		  'accounting.step': '步骤 {count}',
		  'accounting.retry': '重试 {count}',
		  'accounting.purpose.chat': '对话',
		  'accounting.purpose.title': '标题',
		  'accounting.purpose.compaction': '压缩',
		  'accounting.purpose.aux': '辅助',
		  'accounting.status.started': '已开始',
		  'accounting.status.complete': '已完成',
		  'accounting.status.failed': '失败',
		  'accounting.status.aborted': '已中止',
		  'accounting.status.interrupted': '已中断',
		  'accounting.status.unknown': '状态未知',
		  'accounting.granularity.request': '请求级',
		  'accounting.granularity.session': '会话级',
		  'accounting.billStatus.matched': '已匹配',
		  'accounting.billStatus.unmatched': '未匹配',
		  'accounting.billStatus.ambiguous': '归属不明确',
		  'accounting.billStatus.conflict': '匹配冲突',
		  'accounting.noRecords': '暂无记录',
		  'accounting.previous': '上一页',
		  'accounting.next': '下一页',
		  'accounting.page': '第 {page} 页 · 共 {total} 条',
		  'accounting.openSession': '打开会话',
		  'accounting.detailsUnavailable': '完整事件统计暂不可用',
		  'accounting.daySessions': '查看该日会话',
		  'accounting.cacheHit': '缓存命中 {percent}%',
		  'accounting.close': '关闭',
		  'accounting.cutMismatch': '统计截点暂未同步，轮次显示事件参考。',
		  'accounting.childrenExcluded': '自有统计排除子会话',
		  'accounting.titleUnknown': '标题请求 Token 统计未知',
		  'accounting.unsettledExcluded': '未完成请求尚未计入',

		  'threshold.crossed': '事件统计已达 {value}，超过阈值 {threshold}',

		  'action.refresh': '刷新',
		};

		/** 英文词典，键集必须与中文一致。 */
		const en = {
		  panel: 'Token statistics',
		  'view.overview': 'Overview',
		  'view.sessions': 'Sessions',
		  'range.label': 'Date range',
		  'filter.label': 'Filters',
		  'sort.label': 'Sort by',
		  'sort.asc': 'Ascending',
		  'sort.desc': 'Descending',
		  'session.archived': 'Archived',
		  'session.child': 'Child session',

		  'range.all': 'All',
		  'range.7d': '7 days',
		  'range.30d': '30 days',

		  'kpi.total': 'Total tokens',
		  'kpi.sessions': 'Sessions',
		  'kpi.models': 'Models',
		  'kpi.sources': 'Sources',

		  'filter.model': 'Model',
		  'filter.source': 'Source',
		  'filter.allModels': 'All models',
		  'filter.allSources': 'All sources',
		  'filter.search': 'Search sessions',
		  'filter.reset': 'Reset filters',
		  'filter.usedOnly': 'With usage only',
		  'filter.buckets': 'Show token breakdown',

		  'source.credit': 'Credits',
		  'source.money': 'Amount',
		  'source.tokenOnly': 'Tokens only',

		  'col.session': 'Session',
		  'col.total': 'Tokens',
		  'col.source': 'Billing type',
		  'col.cost': 'Cost',
		  'col.updated': 'Updated',
		  'col.share': 'Share',
		  'col.input': 'Input',
		  'col.cacheRead': 'Cache read',
		  'col.cacheWrite': 'Cache write',
		  'col.output': 'Output',

		  'activity.title': 'Daily token usage',
		  'activity.weekdayMon': 'M',
		  'activity.weekdayTue': 'T',
		  'activity.weekdayWed': 'W',
		  'activity.weekdayThu': 'T',
		  'activity.weekdayFri': 'F',
		  'activity.weekdaySat': 'S',
		  'activity.weekdaySun': 'S',
		  'activity.prevMonth': 'Previous month',
		  'activity.nextMonth': 'Next month',
		  'activity.clearDay': 'Clear the selected day',
		  'activity.noData': 'No usage in this window',
		  'activity.low': 'Less',
		  'activity.high': 'More',
		  'activity.billed': 'Billing records',
		  'activity.monthUsage': 'Filtered monthly total',
		  'activity.partial': 'Partially unknown',
		  'activity.months': 'Select month',
		  'activity.today': 'Today',
		  'activity.emptyDay': 'No records',
		  'activity.sessions': 'View sessions for this day',
		  'chart.single': 'One day with recorded usage',
		  'chart.peak': 'Peak',
		  'chart.range': 'Trend period',
		  'chart.dailyUsage': 'Daily usage',
		  'chart.top': 'Top {count}',

		  'chart.trend': 'Daily trend',
		  'chart.models': 'Model ranking',
		  'chart.noData': 'No data yet',

		  'empty.sessions': 'No matching sessions',
		  'empty.hint': 'Try another time range, or clear the model and source filters',

		  'bill.session': 'Session cost',
		  'bill.total': 'Total',
		  'bill.actual': 'Reported {value}',
		  'bill.override': 'Configured {value}',
		  'bill.estimate': 'Estimated {value}',
		  'bill.missing': '{label} missing for {count} requests',
		  'bill.partial': 'plus {label} missing for {count} requests',
		  'bill.pending': 'Calculating cost…',
		  'bill.empty': 'No billable request in this session',
		  'bill.branch': 'Charged from the branch point; inherited history is excluded',
		  'bill.turn': 'Turn {turn}: {summary}',
		  'bill.unknownProvider': 'Unknown provider',
		  'bill.unknownModel': 'Unknown model',
		  'bill.creditLabel': 'credits',
		  'bill.moneyLabel': 'amount',
		  'bill.currencyLabel': '{unit}',
		  'bill.tokenOnly': 'This source records tokens only; no amount is configured',

		  'accounting.sessionDetails': 'Session statistics',
		  'accounting.lifetime': 'Lifetime session statistics',
		  'accounting.own': 'Session-owned usage',
		  'accounting.inclusive': 'Including confirmed child sessions',
		  'accounting.inclusiveBuddy': 'Buddy usage (including confirmed child sessions)',
		  'accounting.turns': 'Usage by turn',
		  'accounting.turn': 'Turn {turn}',
		  'accounting.auxiliary': 'Auxiliary requests and unallocated session bills',
		  'accounting.requests': 'Request details',
		  'accounting.bills': 'Bill details',
		  'accounting.children': 'Separate child-session usage',
		  'accounting.unknownTokens': 'Unknown tokens',
		  'accounting.unknownCharge': 'Unknown cost',
		  'accounting.requestCount': '{count} requests, {known} with known tokens',
		  'accounting.partial': 'Partial statistics',
		  'accounting.loading': 'Synchronizing ledger…',
		  'accounting.unavailable': 'Ledger unavailable, displaying event statistics',
		  'accounting.reason.history-unscanned': 'History has yet to be scanned',
		  'accounting.reason.history-incomplete': 'History incomplete',
		  'accounting.reason.history-cut-uncovered': 'Event cut is outside ledger coverage',
		  'accounting.reason.replacement-ambiguous': 'Route replacement attribution unclear',
		  'accounting.reason.fork-owner-unresolved': 'Fork inheritance ownership unresolved',
		  'accounting.reason.event-log-partial': 'Event log only',
		  'accounting.datePartial': 'Incomplete date coverage',
		  'accounting.childrenPartial': 'Some child-session attribution unresolved',
		  'accounting.missingTokens': 'Unknown tokens for {count} requests',
		  'accounting.billingPartial': 'Incomplete billing coverage',
		  'accounting.unsettled': '{count} unsettled requests',
		  'accounting.ownershipUnknown': 'Fork-owned statistics unknown',
		  'accounting.catalogPartial': 'Incomplete statistics for {count} sessions. Totals reflect known usage.',
		  'accounting.projectionProgress': 'Historical statistics loaded for {ready}/{total} sessions',
		  'accounting.projectionPaused': 'Automatic refresh paused',
		  'accounting.projectionRefreshFailed': 'Catalog refresh failed',
		  'accounting.projectionRefresh': 'Refresh statistics catalog',
		  'accounting.projectionRefreshing': 'Refreshing statistics catalog…',
		  'accounting.pendingCount': '{label} pending for {count} requests',
		  'accounting.unallocated': 'Includes {value} unallocated to turns',
		  'accounting.eventReference': 'Event statistics reference',
		  'accounting.eventReferenceHint': 'Event records may overlap ledger records. Use for reference.',
		  'accounting.eventTurnReference': 'Event turn reference. May overlap ledger turns on other pages.',
		  'accounting.eventRequests': 'Event request reference',
		  'accounting.ordinaryRequests': 'Ordinary route requests',
		  'accounting.ledgerRequests': 'Buddy ledger requests',
		  'accounting.officialBills': 'Official bills',
		  'accounting.billScope': 'Official bills and unresolved candidates for this session. Totals include only confirmed charges.',
		  'accounting.turnBillScope': 'Official bills confirmed for this turn. Open the full session bill details to see unresolved candidates and unallocated session bills.',
		  'accounting.eventPartial': 'The event log retains the latest {count} of {total} request details.',
		  'accounting.eventFiltered': '{count} filtered event requests. Historical records may be incomplete.',
		  'accounting.eventSource': 'Event log',
		  'accounting.inherited': 'Inherited history',
		  'accounting.mixedInherited': 'Inherited and owned requests',
		  'accounting.step': 'Step {count}',
		  'accounting.retry': 'Retry {count}',
		  'accounting.purpose.chat': 'Chat',
		  'accounting.purpose.title': 'Title',
		  'accounting.purpose.compaction': 'Compaction',
		  'accounting.purpose.aux': 'Auxiliary',
		  'accounting.status.started': 'Started',
		  'accounting.status.complete': 'Complete',
		  'accounting.status.failed': 'Failed',
		  'accounting.status.aborted': 'Aborted',
		  'accounting.status.interrupted': 'Interrupted',
		  'accounting.status.unknown': 'Unknown status',
		  'accounting.granularity.request': 'Request-level',
		  'accounting.granularity.session': 'Session-level',
		  'accounting.billStatus.matched': 'Matched',
		  'accounting.billStatus.unmatched': 'Unmatched',
		  'accounting.billStatus.ambiguous': 'Ambiguous attribution',
		  'accounting.billStatus.conflict': 'Match conflict',
		  'accounting.noRecords': 'No records yet',
		  'accounting.previous': 'Previous',
		  'accounting.next': 'Next',
		  'accounting.page': 'Page {page} · {total} records',
		  'accounting.openSession': 'Open session',
		  'accounting.detailsUnavailable': 'Full event statistics unavailable',
		  'accounting.daySessions': 'View sessions for this day',
		  'accounting.cacheHit': 'Cache hit {percent}%',
		  'accounting.close': 'Close',
		  'accounting.cutMismatch': 'Event cuts differ. Showing event turn references.',
		  'accounting.childrenExcluded': 'Owned usage excludes child sessions',
		  'accounting.titleUnknown': 'Title request tokens unknown',
		  'accounting.unsettledExcluded': 'Unsettled requests excluded',

		  'threshold.crossed': 'Event statistics reached {value}, above the {threshold} threshold',

		  'action.refresh': 'Refresh',
		};

		/**
		 * 原子组件：面板里反复出现的小部件。
		 *
		 * 每个组件都自己处理空值与退化情况——面板会在数据尚未到达时渲染，
		 * 组件必须能显示占位符而不是抛错。
		 */

		/* Lucide Static v0.468.0 (ISC) · chevron-right, arrow-down, x,
		 * rotate-ccw, sliders-horizontal. Paths combined for inline use.
		 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as
		 * part of Feather (MIT). All other copyright (c) for Lucide are held by
		 * Lucide Contributors 2022.
		 * Permission to use, copy, modify, and/or distribute this software for any
		 * purpose with or without fee is hereby granted, provided that the above
		 * copyright notice and this permission notice appear in all copies.
		 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
		 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
		 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
		 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
		 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
		 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
		 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
		 */
		const PANEL_ICONS = {
		  chevron: 'm9 18 6-6-6-6',
		  arrow: 'M12 5v14 M19 12l-7 7-7-7',
		  clear: 'M18 6 6 18 M6 6l12 12',
		  reset: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8 M3 3v5h5',
		  filters: 'M21 4H14 M10 4H3 M21 12H12 M8 12H3 M21 20H16 M12 20H3 M14 2V6 M8 10V14 M16 18V22',
		};

		function PanelIcon({ name, rotate = 0 }) {
		  return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
		    strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
		  }, h('path', { d: PANEL_ICONS[name], transform: `rotate(${rotate} 12 12)` }));
		}

		function Kpi({ label, value, exact }) {
		  return h('div', { className: 'dshTuv_kpi' },
		    h('p', { className: 'dshTuv_kpiLabel' }, label),
		    h('p', { className: 'dshTuv_kpiValue' }, value),
		    exact && exact !== value && h('div', { className: 'dshTuv_exact' }, exact),
		  );
		}

		function OverviewSection({ area, title, extra, children }) {
		  return h('section', { className: `dshTuv_section dshTuv_${area}Section` },
		    h('div', { className: 'dshTuv_sectionHead' },
		      h('h3', null, title),
		      extra,
		    ),
		    children,
		  );
		}

		/**
		 * 时间档位切换。
		 * @param props - `{ value, onChange, t }`。
		 * @returns 元素。
		 */
		function RangeSwitch({ value, onChange, t }) {
		  return h('div', { className: 'dshTuv_ranges', role: 'group', 'aria-label': t('range.label') },
		    HEADER_RANGES.map((range) =>
		      h('button', {
		        key: range,
		        type: 'button',
		        className: 'dshTuv_range',
		        'aria-pressed': value === range,
		        onClick: () => onChange(range),
		      }, t(`range.${range}`)),
		    ),
		  );
		}

		/**
		 * 视图切换。
		 * @param props - `{ value, onChange, t }`。
		 * @returns 元素。
		 */
		function ViewSwitch({ value, onChange, t }) {
		  return h('div', { className: 'dshTuv_views', role: 'group', 'aria-label': t('panel') },
		    VIEWS.map((view) =>
		      h('button', {
		        key: view,
		        type: 'button',
		        className: 'dshTuv_range',
		        'aria-pressed': value === view,
		        onClick: () => onChange(view),
		      }, t(`view.${view}`)),
		    ),
		  );
		}

		/**
		 * 空状态提示。
		 * @param props - `{ title, hint }`。
		 * @returns 元素。
		 */
		function EmptyState({ title, hint }) {
		  return h('div', { className: 'dshTuv_empty' },
		    h('p', null, title),
		    hint === undefined ? null : h('p', { className: 'dshTuv_muted' }, hint),
		  );
		}

		/**
		 * 来源标签。
		 *
		 * 显示来源的单位类别（积分/金额/仅 token），而不是猜测厂商名——
		 * 数据里只有 provider 键，厂商名会是猜测。
		 * @param props - `{ unit, t }`。
		 * @returns 元素。
		 */
		function SourceTag({ unit, t }) {
		  const key = sourceLabelKey(unit);
		  return h('span', { className: 'dshTuv_sourceTag', title: t(key) }, t(key));
		}

		/**
		 * 计费摘要：把一个单位分桶渲染成一句可读文本。
		 *
		 * 关键规则：**非实报的金额必须带标记**，用户才能分辨账单与猜测。
		 * @param props - `{ bucket, t }`。
		 * @returns 元素或 null。
		 */
		function billingLabel(bucket, t) {
		  if (bucket.unit === 'credit') return `${bucket.namespace ?? t('bill.unknownProvider')} ${t('bill.creditLabel')}`;
		  if (!isSummable(bucket.unit)) return t('bill.tokenOnly');
		  return bucket.unit;
		}

		function billingAmount(value, bucket, t) {
		  return formatAmount(value, bucket.unit, billingLabel(bucket, t));
		}

		function billingParts(bucket, t) {
		  const parts = [];
		  if (isSummable(bucket.unit)) {
		    for (const kind of ['actual', 'override', 'estimate']) {
		      if (!(bucket[`${kind}Count`] > 0)) continue;
		      parts.push(t(`bill.${kind}`, { value: billingAmount(bucket[kind], bucket, t) }));
		    }
		    if (bucket.unallocated > 0) parts.push(t('accounting.unallocated', { value: billingAmount(bucket.unallocated, bucket, t) }));
		  }
		  if (bucket.pending > 0) parts.push(t('accounting.pendingCount', { label: billingLabel(bucket, t), count: formatInt(bucket.pending) }));
		  if (bucket.missing > 0) parts.push(t('bill.missing', { label: billingLabel(bucket, t), count: formatInt(bucket.missing) }));
		  return parts;
		}

		function billingText(bucket, t) {
		  return billingParts(bucket, t).join(' · ');
		}

		function ChargeLines({ bucket, t }) {
		  const parts = billingParts(bucket, t);
		  return h('span', { className: 'dshTuv_charges' }, parts.length
		    ? parts.map((text, index) => h('span', { key: index }, text))
		    : t('accounting.unknownCharge'));
		}

		function billSummary(rows, t) {
		  return bucketBilling(rows).map(bucket => billingText(bucket, t)).filter(Boolean).join(' · ');
		}

		function BillingSummary({ bucket, t }) {
		  return h('span', null, billingText(bucket, t) || t('accounting.unknownCharge'));
		}

		/**
		 * 一组计费分桶的合计行。
		 *
		 * 每个单位一行：积分与金额永不相加，因此这里不产出单一合计。
		 * @param props - `{ buckets, t }`。
		 * @returns 元素。
		 */
		function BillingTotals({ buckets, t, multiline = false }) {
		  if (buckets === undefined || buckets.length === 0) {
		    return h('p', { className: 'dshTuv_billNote' }, t('bill.empty'));
		  }
		  return h('ul', { className: 'dshTuv_billRows' },
		    buckets.map((bucket) =>
		      h('li', { key: bucket.key ?? billingBucketKey(bucket), className: 'dshTuv_billLine' },
		        h('bdi', null, billingLabel(bucket, t)),
		        h(multiline ? ChargeLines : BillingSummary, { bucket, t }),
		      ),
		    ),
		  );
		}

		/**
		 * 图表：活动日历、趋势、模型排名。
		 *
		 * 日历支持按日、按月、按年导航：
		 *   - 点某天 → 只看那天的会话（写入筛选的 `day`）
		 *   - 选月份 → 跳到该月
		 *   - 翻月按钮 → 前后月
		 *
		 * 月份游标是**组件本地状态**，不是筛选：翻月不应改变统计范围，
		 * 否则用户会看到数字在跳动却不知道原因。
		 */

		/**
		 * 把日索引还原成日历日期。
		 * @param day - Host 日索引。
		 * @returns `{ year, month, dayOfMonth }`。
		 */
		function calendarPartsOf(day) {
		  const date = new Date(day * DAY_MS);
		  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, dayOfMonth: date.getUTCDate() };
		}

		/**
		 * 把日历日期换算成日索引，是 `calendarPartsOf` 的精确逆运算。
		 * @param year - 年份。
		 * @param month - 月份，1–12。
		 * @param dayOfMonth - 日。
		 * @returns 日索引。
		 */
		function dayIndexOfDate(year, month, dayOfMonth) {
		  return Math.round(Date.UTC(year, month - 1, dayOfMonth) / DAY_MS);
		}

		/**
		 * 周一在前的星期序号，0 表示周一。
		 * @param day - 日索引。
		 * @returns 0–6。
		 */
		function mondayIndexOf(day) {
		  // 1970-01-01 是周四，因此偏移 3 天后取模即得以周一为 0。
		  return (((day + 3) % 7) + 7) % 7;
		}

		/**
		 * 某月有多少天。
		 * @param year - 年份。
		 * @param month - 月份，1–12。
		 * @returns 天数。
		 */
		function daysInMonth(year, month) {
		  return new Date(Date.UTC(year, month, 0)).getUTCDate();
		}

		/**
		 * 把数值映射到 0–4 的热度等级。
		 * @param value - 当前值。
		 * @param max - 该年最大值。
		 * @returns 0–4。
		 */
		function heatLevel(value, max) {
		  if (!(value > 0) || !(max > 0)) return 0;
		  const ratio = value / max;
		  if (ratio >= 0.75) return 4;
		  if (ratio >= 0.5) return 3;
		  if (ratio >= 0.25) return 2;
		  return 1;
		}

		function statDayAt(time, offsetMinutes) {
		  return Math.floor((time + offsetMinutes * 60000) / DAY_MS);
		}

		// 与按日聚合的相交规则保持一致：不能因为起始日只有部分时间在窗口内就丢掉它。
		function dayInWindow(day, window, offsetMinutes) {
		  return Number.isSafeInteger(day) && formatStatDay(day) !== '—' && day <= statDayAt(window.to, offsetMinutes) &&
		    (window.from === null || day >= statDayAt(window.from, offsetMinutes));
		}

		function measuredTotal(entry) {
		  const tokens = knownTokens(entry);
		  return tokens ? totalOf(tokens) : undefined;
		}

		// 对安全整数保留最多三位有效数字，日历七列中最多占五个字符。详情和读屏仍显示精确值。
		const [DAY_USAGE_FORMAT, SHORT_DAY_USAGE_FORMAT] = [3, 2].map(maximumSignificantDigits =>
		  new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits, useGrouping: false }));

		function calendarUsage(byDay, day, narrow = false) {
		  if (!byDay.has(day)) return '';
		  const value = byDay.get(day);
		  if (value === undefined) return '?';
		  const label = DAY_USAGE_FORMAT.format(value);
		  return narrow && label.length > 4 ? SHORT_DAY_USAGE_FORMAT.format(value) : label;
		}

		function monthSummary(byDay, year, month, t) {
		  let sum;
		  let unknown = false;
		  const start = dayIndexOfDate(year, month, 1);
		  for (let day = start; day < start + daysInMonth(year, month); day++) {
		    if (!byDay.has(day)) continue;
		    if (byDay.get(day) === undefined) unknown = true;
		    else sum = (sum ?? 0) + byDay.get(day);
		  }
		  if (sum === undefined) return t(unknown ? 'accounting.unknownTokens' : 'activity.emptyDay');
		  return `${formatInt(sum)} Token${unknown ? ` · ${t('activity.partial')}` : ''}`;
		}

		function ActivityCalendar({ days, selectedDay, onSelectDay, onShowSessions, t, rangeWindow, offsetMinutes }) {
		  const byDay = react.useMemo(() => {
		    const map = new Map();
		    for (const entry of days) map.set(entry.day, measuredTotal(entry));
		    return map;
		  }, [days]);

		  const billingByDay = react.useMemo(() => new Map(days.filter(entry => entry.billing?.some(billingHasFacts)).map(entry => [entry.day, billSummary(entry.billing, t)])), [days, t]);
		  const today = statDayAt(rangeWindow.to, offsetMinutes);
		  const initial = dayInWindow(selectedDay, rangeWindow, offsetMinutes) ? selectedDay : today;
		  const initialParts = calendarPartsOf(initial);
		  const [cursor, setCursor] = react.useState({ year: initialParts.year, month: initialParts.month });

		  const yearMax = react.useMemo(() => {
		    let max = 0;
		    for (const [day, value] of byDay) {
		      if (calendarPartsOf(day).year !== cursor.year) continue;
		      if (value > max) max = value;
		    }
		    return max;
		  }, [byDay, cursor.year]);

		  const step = (delta) => {
		    setCursor((previous) => {
		      const month = previous.month + delta;
		      if (month < 1) return { year: previous.year - 1, month: 12 };
		      if (month > 12) return { year: previous.year + 1, month: 1 };
		      return { year: previous.year, month };
		    });
		  };

		  const amount = day => {
		    if (!byDay.has(day)) return t('activity.emptyDay');
		    const value = byDay.get(day);
		    return value === undefined ? t('accounting.unknownTokens') : `${formatInt(value)} Token`;
		  };
		  const current = calendarPartsOf(today);
		  const total = daysInMonth(cursor.year, cursor.month);
		  const firstIndex = dayIndexOfDate(cursor.year, cursor.month, 1);
		  const lead = mondayIndexOf(firstIndex);
		  const cells = [];
		  let hasUnknown = false;

		  // 前置空格：让每月 1 日落在正确的星期列。
		  for (let index = 0; index < lead; index += 1) {
		    cells.push(h('div', { key: `lead-${index}`, className: 'dshTuv_day', 'data-empty': 'true' }));
		  }
		  for (let dayOfMonth = 1; dayOfMonth <= total; dayOfMonth += 1) {
		    const day = dayIndexOfDate(cursor.year, cursor.month, dayOfMonth);
		    const value = byDay.get(day);
		    const usage = calendarUsage(byDay, day);
		    const short = usage.length > 4 ? calendarUsage(byDay, day, true) : usage;
		    if (byDay.has(day) && value === undefined) hasUnknown = true;
		    const level = heatLevel(value, yearMax);
		    const bill = billingByDay.get(day);
		    const description = [formatStatDay(day), day === today && t('activity.today'), amount(day), bill].filter(Boolean).join(' · ');
		    cells.push(
		      h('button', {
		        key: day,
		        type: 'button',
		        className: 'dshTuv_day',
		        'aria-current': today === day ? 'date' : undefined,
		        disabled: !byDay.has(day) || !dayInWindow(day, rangeWindow, offsetMinutes),
		        'data-level': level,
		        'data-billing': Boolean(bill),
		        title: description,
		        'aria-label': description,
		        'aria-pressed': selectedDay === day,
		        onClick: () => onSelectDay(selectedDay === day ? null : day),
		      },
		      h('span', { className: 'dshTuv_dayNumber' }, String(dayOfMonth)),
		      h('span', { className: 'dshTuv_dayUsage', 'data-size': short !== usage ? 'full' : undefined }, usage),
		      short !== usage && h('span', { className: 'dshTuv_dayUsage', 'data-size': 'short' }, short)),
		    );
		  }

		  const monthButton = delta => {
		    const label = t(delta < 0 ? 'activity.prevMonth' : 'activity.nextMonth');
		    return h('button', { type: 'button', className: 'dshTuv_range', title: label, 'aria-label': label,
		      onClick: () => step(delta) }, h(PanelIcon, { name: 'chevron', rotate: delta < 0 ? 180 : 0 }));
		  };
		  return h('div', { className: 'dshTuv_calendar' },
		    h('div', { className: 'dshTuv_monthNav' },
		      monthButton(-1),
		      h('select', { className: 'dshTuv_select', 'aria-label': t('activity.months'), value: cursor.month,
		        onChange: event => setCursor({ year: cursor.year, month: Number(event.target.value) }) },
		        Array.from({ length: 12 }, (_, index) => h('option', { key: index, value: index + 1 }, formatMonthLong(cursor.year, index + 1)))),
		      monthButton(1),
		      h('button', { type: 'button', className: 'dshTuv_range', onClick: () => setCursor(current),
		        disabled: current.year === cursor.year && current.month === cursor.month }, t('activity.today')),
		    ),
		    h('div', { className: 'dshTuv_monthGrid', role: 'group', 'aria-label': formatMonthLong(cursor.year, cursor.month) },
		      WEEKDAY_KEYS.map(key => h('div', { key, className: 'dshTuv_weekday' }, t(key))), cells),
		    h('div', { className: 'dshTuv_legend' },
		      h('span', null, t('activity.low'), [1, 2, 3, 4].map(level => h('i', { key: level, 'data-level': level })), t('activity.high')),
		      hasUnknown && h('span', null, '? ', t('accounting.unknownTokens')),
		      billingByDay.size > 0 && h('span', null, h('i', { className: 'dshTuv_billDot' }), t('activity.billed'))),
		    h('div', { className: 'dshTuv_monthTotal', 'aria-live': 'polite' },
		      h('span', null, t('activity.monthUsage')),
		      h('strong', null, monthSummary(byDay, cursor.year, cursor.month, t))),
		    selectedDay !== null && h('div', { className: 'dshTuv_dayDetail' },
		      h('div', { role: 'status' }, h('strong', null, formatStatDay(selectedDay)), ` · ${amount(selectedDay)}`,
		        billingByDay.has(selectedDay) && h('div', null, billingByDay.get(selectedDay))),
		      onShowSessions && h('button', { type: 'button', className: 'dshTuv_command', onClick: onShowSessions },
		        t('activity.sessions'), h(PanelIcon, { name: 'chevron' })),
		      h('button', { type: 'button', className: 'dshTuv_clear', onClick: () => onSelectDay(null) },
		        h(PanelIcon, { name: 'clear' }), t('activity.clearDay'))),
		  );
		}

		// 输入为 mergeDayUsage 的升序、唯一日索引。M 在空缺后另起线段，孤点仍单独绘制。
		function trendSeries(days, first, last) {
		  const points = [];
		  let peak;
		  for (const entry of days) {
		    const value = measuredTotal(entry);
		    if (value === undefined || entry.day < first || entry.day > last) continue;
		    const point = { day: entry.day, value };
		    points.push(point);
		    if (!peak || peak.value < value) peak = point;
		  }
		  const ceiling = Math.max(1, peak?.value ?? 0);
		  let path = '';
		  points.forEach((point, index) => {
		    point.x = last === first ? 50 : (point.day - first) * 100 / (last - first);
		    point.y = 100 - point.value * 100 / ceiling;
		    const adjacent = points[index - 1]?.day === point.day - 1;
		    path += `${adjacent ? 'L' : 'M'}${point.x},${point.y}`;
		  });
		  return { points, peak, ceiling, path };
		}

		function TrendChart({ days, t, selectedDay, trendWindow, offsetMinutes }) {
		  const [inspected, setInspected] = react.useState(null);
		  const first = selectedDay ?? statDayAt(trendWindow.from, offsetMinutes);
		  const last = selectedDay ?? statDayAt(trendWindow.to, offsetMinutes);
		  const { points, peak, ceiling, path } = trendSeries(days, first, last);
		  const period = h('div', { className: 'dshTuv_period' }, first === last ? formatStatDay(first)
		    : `${formatStatDay(first)} – ${formatStatDay(last)}`);
		  if (!peak) return h(react.Fragment, null, period, h(EmptyState, { title: t(days.length ? 'accounting.unknownTokens' : 'chart.noData') }));
		  if (points.length === 1) return h(react.Fragment, null, period,
		    h('div', { className: 'dshTuv_single' },
		      first !== last && h('span', null, `${t('chart.single')} · ${formatStatDay(peak.day)}`),
		      h('strong', null, `${formatInt(peak.value)} Token`)));

		  const activeDay = inspected !== null && inspected >= first && inspected <= last ? inspected : peak.day;
		  const active = points.find(point => point.day === activeDay);
		  const missing = days.some(entry => entry.day === activeDay) ? 'accounting.unknownTokens' : 'activity.emptyDay';
		  const report = `${formatStatDay(activeDay)} · ${active ? `${formatInt(active.value)} Token` : t(missing)}`;
		  const inspect = event => {
		    const { left, width } = event.currentTarget.getBoundingClientRect();
		    if (width > 0) setInspected(Math.round(first + (last - first) * Math.max(0, Math.min(1, (event.clientX - left) / width))));
		  };
		  const keyDown = event => {
		    const target = { Home: first, End: last, ArrowLeft: activeDay - 1, ArrowRight: activeDay + 1,
		      ArrowDown: activeDay - 1, ArrowUp: activeDay + 1 }[event.key];
		    if (!Number.isFinite(target)) return;
		    event.preventDefault();
		    setInspected(Math.max(first, Math.min(last, target)));
		  };
		  const levels = ceiling > 1 ? [ceiling, Math.round(ceiling / 2), 0] : [ceiling, 0];
		  return h('div', { className: 'dshTuv_chart' }, period,
		    h('div', { className: 'dshTuv_readout' }, h('span', null, t(activeDay === peak.day ? 'chart.peak' : 'chart.dailyUsage')),
		      h('strong', null, report)),
		    h('div', { className: 'dshTuv_plot', role: 'slider', tabIndex: 0, 'aria-label': t('chart.dailyUsage'),
		      'aria-valuemin': first, 'aria-valuemax': last, 'aria-valuenow': activeDay, 'aria-valuetext': report,
		      onPointerDown: inspect, onPointerMove: inspect, onKeyDown: keyDown,
		      onPointerLeave: event => { if (event.pointerType === 'mouse' && !event.currentTarget.matches(':focus-visible')) setInspected(null); },
		      onBlur: () => setInspected(null) },
		      levels.map(value => h('div', { key: value, className: 'dshTuv_guide', style: { top: `${100 - value * 100 / ceiling}%` } },
		        h('span', null, formatCompact(value)))),
		      h('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': true },
		        h('path', { d: path, fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' })),
		      h('span', { className: 'dshTuv_marker', style: { left: `${(activeDay - first) * 100 / (last - first)}%` } }),
		      points.map(p => h('i', { key: p.day, className: 'dshTuv_point', 'data-current': p === active,
		        style: { left: `${p.x}%`, top: `${p.y}%` } }))),
		    h('div', { className: 'dshTuv_ticks' }, [0, .25, .5, .75, 1].map(fraction => h('span', { key: fraction },
		      formatStatDay(first + Math.round(fraction * (last - first)), true)))),
		  );
		}

		function ModelRanking({ routes, t }) {
		  if (!routes.length) return h(EmptyState, { title: t('chart.noData') });
		  const top = routes.slice(0, 8);
		  const max = Math.max(1, ...top.map(row => totalOf(row.tokens)));
		  return h('ol', { className: 'dshTuv_ranking' }, top.map((row, index) => {
		    const total = measuredTotal(row);
		    return h('li', { key: routeKey(row) },
		      h('span', { className: 'dshTuv_place', 'aria-hidden': true }, index + 1),
		      h('div', null, h('bdi', null, row.model || t('bill.unknownModel')),
		        h('bdi', { className: 'dshTuv_provider' }, row.provider || t('bill.unknownProvider'))),
		      h('strong', { 'aria-label': tokenText(knownTokens(row), t) }, total === undefined ? '—' : formatInt(total)),
		      h('div', { className: 'dshTuv_track', 'aria-hidden': true },
		        h('div', { style: { width: `${(total ?? 0) * 100 / max}%` } })),
		    );
		  }));
		}

		/**
		 * 会话明细表。
		 *
		 * 列可排序、可按视图配置隐藏。窄面板优先保留会话、总量和费用，
		 * 表格及展开的明细共用面板宽度，避免产生横向滚动条。
		 */

		// 只在跨档时触发 React 渲染，其余尺寸变化由 CSS 容器查询处理。
		const WIDE_PANEL = 1000;
		const TABLE_PANEL = 600;
		function panelBand(width) {
		  return width >= WIDE_PANEL ? WIDE_PANEL : width >= TABLE_PANEL ? TABLE_PANEL : 0;
		}

		/**
		 * 判断列是否在当前视口宽度下隐藏。
		 * @param column - 列定义。
		 * @param width - 容器宽度。
		 * @returns 隐藏时为真。
		 */
		function columnHidden(column, width) {
		  if (width < TABLE_PANEL) return column.key !== 'session';
		  return column.hideBelow === true && width < WIDE_PANEL;
		}

		/**
		 * 计算要渲染的列。
		 * @param filters - 筛选（读取 `showBuckets`）。
		 * @param width - 容器宽度。
		 * @returns 列定义数组。
		 */
		function visibleColumns(filters, width) {
		  return COLUMNS.filter((column) => {
		    if (columnHidden(column, width)) return false;
		    if (!filters.showBuckets && BUCKET_COLUMN_KEYS.has(column.key)) return false;
		    return true;
		  });
		}

		/**
		 * 单元格内容。
		 * @param props - `{ column, row, total, t }`。
		 * @returns 元素或文本。
		 */
		function Cell({ column, row, total, t, expanded, toggle, buckets }) {
		  if (column.key === 'session') {
		    return h('div', { className: 'dshTuv_session' },
		      h('button', { type: 'button', className: 'dshTuv_sessionTitle', 'aria-expanded': expanded, onClick: toggle, title: `${t('accounting.sessionDetails')} · ${row.title || row.id}` },
		        h(PanelIcon, { name: 'chevron', rotate: expanded ? 90 : 0 }), h('bdi', null, row.title || row.id)),
		      row.depth > 0 && h('span', { className: 'dshTuv_sourceTag' }, t('session.child')),
		      row.archived && h('span', { className: 'dshTuv_sourceTag' }, t('session.archived')),
		    );
		  }
		  const tokens = knownTokens(row);
		  if (column.key === 'total') return tokens ? formatCompact(totalOf(tokens)) : '—';
		  if (column.key === 'source') {
		    if (!buckets.length) return h('span', { className: 'dshTuv_muted' }, '—');
		    return h('span', null, buckets.map(bucket => bucket.unit === 'credit'
		      ? h('span', { key: bucket.key, className: 'dshTuv_sourceTag' }, billingLabel(bucket, t))
		      : h(SourceTag, { key: bucket.key, unit: bucket.unit, t })));
		  }
		  if (column.key === 'cost') {
		    return buckets.length ? h('span', { className: 'dshTuv_cellCost' }, buckets.map(bucket => h(ChargeLines, { key: bucket.key, bucket, t })))
		      : h('span', { className: 'dshTuv_muted' }, '—');
		  }
		  if (column.key === 'updated') return formatTime(row.updatedAt);
		  if (column.key === 'share') {
		    if (!tokens || !(total > 0)) return '—';
		    const share = (totalOf(tokens) / total) * 100;
		    return `${share < 1 && share > 0 ? share.toFixed(1) : Math.round(share)}%`;
		  }
		  const field = { input: 'uncachedInputTokens', cacheRead: 'cacheReadTokens', cacheWrite: 'cacheWriteTokens', output: 'outputTokens' }[column.key];
		  return field && tokens ? formatCompact(tokens[field]) : '—';
		}

		function SessionSummary({ row, t, buckets, expanded, toggle }) {
		  const value = measuredTotal(row);
		  return h('div', { className: 'dshTuv_summary' },
		    h(Cell, { column: { key: 'session' }, row, t, expanded, toggle }),
		    h('div', { className: 'dshTuv_summaryMeta' },
		      h('strong', null, value === undefined ? t('accounting.unknownTokens') : `${formatInt(value)} Token`),
		      h('span', null, formatTime(row.updatedAt))),
		    h('div', { className: 'dshTuv_summaryMeta' },
		      h(Cell, { column: { key: 'source' }, row, buckets, t }),
		      h(Cell, { column: { key: 'cost' }, row, buckets, t })),
		  );
		}

		function SessionSort({ filters, onSort, t }) {
		  const direction = t(filters.sortDesc ? 'sort.desc' : 'sort.asc');
		  return h('caption', { className: 'dshTuv_sortCaption' },
		    h('div', { className: 'dshTuv_sort' },
		      h('label', null, t('sort.label'),
		        h('select', { className: 'dshTuv_select', value: filters.sortKey, onChange: e => onSort(e.target.value) },
		          COLUMNS.filter(c => c.sortKey).map(c => h('option', { key: c.key, value: c.sortKey }, t(c.labelKey))))),
		      h('button', { type: 'button', className: 'dshTuv_range', onClick: () => onSort(filters.sortKey),
		        title: t(filters.sortDesc ? 'sort.asc' : 'sort.desc') },
		        h(PanelIcon, { name: 'arrow', rotate: filters.sortDesc ? 0 : 180 }), direction),
		    ),
		  );
		}

		/**
		 * 会话明细表。
		 * @param props - `{ rows, filters, onSort, t, width }`。
		 * @returns 元素。
		 */
		function SessionTable({ rows, filters, onSort, t, width, sessionService, sessionList, accountingClient, openSession }) {
		  const columns = visibleColumns(filters, width);
		  // 费用包含多个独立的计费单位和状态，分给它更多空间。按可见列归一化，
		  // 列宽之和始终为 100%，不受计费文本的最小内容宽度影响。
		  const columnWeights = columns.map(column => column.key === 'cost' ? 220 : COLUMN_DEFAULT_WIDTHS[column.key]);
		  const widthTotal = columnWeights.reduce((sum, value) => sum + value, 0);
		  const total = rows.reduce((sum, row) => sum + totalOf(row.usage), 0);
		  const [expandedId, setExpandedId] = react.useState(undefined);

		  if (rows.length === 0) {
		    return h(EmptyState, { title: t('empty.sessions'), hint: t('empty.hint') });
		  }

		  const compact = columns.length === 1;
		  const needsSort = compact || !columns.some(c => c.sortKey === filters.sortKey);
		  return h('table', { className: 'dshTuv_table', 'aria-label': t('view.sessions') },
		    needsSort && h(SessionSort, { filters, onSort, t }),
		    h('colgroup', null, columns.map((column, index) => h('col', {
		      key: column.key, style: { width: `${100 * columnWeights[index] / widthTotal}%` },
		    }))),
		    !compact && h('thead', null,
		      h('tr', null,
		        columns.map((column) => {
		          const numeric = column.key !== 'session' && column.key !== 'source' && column.key !== 'updated';
		          const sortable = column.sortKey !== undefined;
		          const active = sortable && filters.sortKey === column.sortKey;
		          return h('th', {
		            key: column.key,
		            className: 'dshTuv_th',
		            'data-numeric': numeric,
		            scope: 'col',
		            'aria-sort': active ? (filters.sortDesc ? 'descending' : 'ascending') : 'none',
		          }, sortable
		            ? h('button', {
		                type: 'button',
		                onClick: () => onSort(column.sortKey),
		                title: t(column.labelKey),
		              }, t(column.labelKey), active && h(PanelIcon, { name: 'arrow', rotate: filters.sortDesc ? 0 : 180 }))
		            : t(column.labelKey));
		        }),
		      ),
		    ),
		    h('tbody', null,
		      rows.map(row => {
		        const expanded = expandedId === row.id;
		        const toggle = () => setExpandedId(value => value === row.id ? undefined : row.id);
		        const buckets = bucketBilling(row.billing?.total);
		        return h(react.Fragment, { key: row.id },
		          h('tr', { className: 'dshTuv_row', 'data-expanded': expanded },
		            columns.map(column => {
		              const numeric = column.key !== 'session' && column.key !== 'source' && column.key !== 'updated';
		              return h('td', { key: column.key, className: 'dshTuv_td', 'data-numeric': numeric },
		                h(compact ? SessionSummary : Cell, { column, row, total, t, expanded, toggle, buckets }));
		            })),
		          expanded && h('tr', null, h('td', { className: 'dshTuv_expandedCell', colSpan: columns.length },
		            h(SessionTableDetails, { row, sessionService, sessionList, openSession, accountingClient, t }))));
		      }),
		    ),
		  );
		}

		/** 本会话自有费用、逻辑轮次、物理请求、官方账单的详情。 */
		const validTurnNumber = turn => Number.isSafeInteger(turn) && turn >= 0;
		const turnLabel = (turn, t) => turn === null ? t('accounting.auxiliary') : t('accounting.turn', { turn: formatInt(turn) });

		function knownTokens(aggregate) {
		  const tokens = accountingTokens(aggregate?.tokens ?? aggregate?.usage);
		  if (!tokens) return undefined;
		  return aggregate.tokenCount > 0 || hasUsage(tokens) ? tokens : undefined;
		}

		function tokenText(tokens, t, compact = false) {
		  return tokens ? `${compact ? formatCompact(totalOf(tokens)) : formatInt(totalOf(tokens))} Token` : t('accounting.unknownTokens');
		}

		function tokenBreakdown(tokens, t) {
		  if (!tokens) return t('accounting.unknownTokens');
		  return [
		    tokenText(tokens, t),
		    ...[['input', 'uncachedInputTokens'], ['cacheRead', 'cacheReadTokens'], ['cacheWrite', 'cacheWriteTokens'], ['output', 'outputTokens']]
		      .map(([label, field]) => `${t(`col.${label}`)} ${formatInt(tokens[field])}`),
		  ].join(' · ');
		}

		function coverageText(coverage, t) {
		  const lines = [];
		  if (coverage?.complete !== true) lines.push(t('accounting.partial'));
		  if (coverage?.reason && ['history-unscanned', 'history-incomplete', 'history-cut-uncovered', 'replacement-ambiguous', 'fork-owner-unresolved', 'event-log-partial'].includes(coverage.reason)) {
		    lines.push(t(`accounting.reason.${coverage.reason}`));
		  }
		  if (coverage?.dateComplete === false) lines.push(t('accounting.datePartial'));
		  if (coverage?.childCoverageComplete === false) lines.push(t('accounting.childrenPartial'));
		  if (coverage?.missingTokenRequests > 0) lines.push(t('accounting.missingTokens', { count: formatInt(coverage.missingTokenRequests) }));
		  if (coverage?.billingComplete === false) lines.push(t('accounting.billingPartial'));
		  if (coverage?.unsettledRequests > 0) lines.push(t('accounting.unsettled', { count: formatInt(coverage.unsettledRequests) }));
		  if (coverage?.childrenExcluded) lines.push(t('accounting.childrenExcluded'));
		  if (coverage?.titleUsageUnavailable) lines.push(t('accounting.titleUnknown'));
		  if (coverage?.unsettledRequestsExcluded) lines.push(t('accounting.unsettledExcluded'));
		  return lines.join(' · ');
		}

		function AccountingCoverage({ row, coverage = row?.accountingCoverage, state = row?.accountingState, t }) {
		  const lines = [];
		  if (state === 'loading') lines.push(t('accounting.loading'));
		  if (state === 'unavailable' || state === 'error') lines.push(t('accounting.unavailable'));
		  if (coverage) lines.push(coverageText(coverage, t));
		  if (row?.ownershipUnknown) lines.push(t('accounting.ownershipUnknown'));
		  if (row?.scopePartial) lines.push(t('accounting.datePartial'));
		  return lines.filter(Boolean).length > 0 ? h('p', { className: 'dshTuv_billNote' }, lines.filter(Boolean).join(' · ')) : null;
		}

		function CatalogCoverage({ rows, t }) {
		  const uncertain = rows.filter(row => row.ownershipUnknown || row.scopePartial || row.projectionPartial || row.accountingCoverage?.complete !== true ||
		    row.accountingCoverage?.billingComplete === false || row.accountingCoverage?.dateComplete === false ||
		    row.accountingCoverage?.missingTokenRequests > 0 || row.accountingCoverage?.unsettledRequests > 0 ||
		    row.accountingState !== 'ready').length;
		  return uncertain ? h('p', { className: 'dshTuv_billNote' }, t('accounting.catalogPartial', { count: formatInt(uncertain) })) : null;
		}

		function AggregateDetails({ aggregate, t, label, compact = false }) {
		  const tokens = knownTokens(aggregate);
		  const billing = Array.isArray(aggregate?.billing) ? aggregate.billing : aggregate?.billing?.total;
		  return h('div', { className: 'dshTuv_fact' },
		    label && h('strong', null, label),
		    h('div', { className: 'dshTuv_factTokens' }, compact ? tokenText(tokens, t, true) : tokenBreakdown(tokens, t)),
		    aggregate?.requestCountKnown !== false && Number.isSafeInteger(aggregate?.requestCount) && h('div', { className: 'dshTuv_muted' }, t('accounting.requestCount', { count: formatInt(aggregate.requestCount), known: formatInt(countOf(aggregate.tokenCount)) })),
		    billing?.length ? h(BillingTotals, { buckets: bucketBilling(billing), t }) : h('span', { className: 'dshTuv_muted' }, t('accounting.unknownCharge')),
		  );
		}

		function EventObservation({ reference, t }) {
		  if (!reference) return null;
		  const aggregate = reference.routes ? { tokens: sumRoutes(reference.routes), billing: reference.billing?.total,
		    tokenCount: reference.routes.reduce((n, route) => n + countOf(route.tokenCount), 0),
		    requestCount: reference.routes.reduce((n, route) => n + countOf(route.requestCount), 0),
		    requestCountKnown: reference.requestCountKnown ?? reference.routes.every(route => Number.isSafeInteger(route.requestCount) && Number.isSafeInteger(route.tokenCount)) } : reference;
		  return h('details', { className: 'dshTuv_observation' },
		    h('summary', null, t('accounting.eventReference')),
		    h('p', { className: 'dshTuv_billNote' }, t('accounting.eventReferenceHint')),
		    h(AggregateDetails, { aggregate, t }),
		  );
		}

		function PageControls({ page, hasMore, total, setPage, t }) {
		  return h('div', { className: 'dshTuv_pageControls' },
		    h('button', { type: 'button', className: 'dshTuv_range', disabled: page <= 1, onClick: () => setPage(page - 1) }, t('accounting.previous')),
		    h('span', null, t('accounting.page', { page: formatInt(page), total: formatInt(total ?? 0) })),
		    h('button', { type: 'button', className: 'dshTuv_range', disabled: !hasMore, onClick: () => setPage(page + 1) }, t('accounting.next')),
		  );
		}

		function RequestRecord({ record, t, event = false }) {
		  const tokens = accountingTokens(record.tokens);
		  const purpose = ['chat', 'title', 'compaction', 'aux'].includes(record.purpose) ? record.purpose : 'aux';
		  const status = ['started', 'complete', 'failed', 'aborted', 'interrupted', 'unknown'].includes(record.status) ? record.status : 'unknown';
		  const seq = record.eventSeq ?? record.seq;
		  const context = [turnLabel(record.turn ?? null, t), record.step != null && t('accounting.step', { count: formatInt(record.step) }),
		    record.retry != null && t('accounting.retry', { count: formatInt(record.retry) }), t(`accounting.purpose.${purpose}`), t(`accounting.status.${status}`),
		    record.inherited || record.owned === false ? t('accounting.inherited') : undefined].filter(Boolean);
		  return h('li', { className: 'dshTuv_record' },
		    h('strong', null, `${record.provider ?? ''} / ${record.model ?? t('bill.unknownModel')}`),
		    h('div', { className: 'dshTuv_muted' }, context.join(' · ')),
		    h('div', null, tokenBreakdown(tokens, t)),
		    h('div', null, billSummary(record.billing, t) || t('accounting.unknownCharge')),
		    h('div', { className: 'dshTuv_muted' }, [formatTime(record.startedAt ?? record.endedAt), Number.isSafeInteger(seq) ? `#${seq}` : undefined, event ? t('accounting.eventSource') : record.reason].filter(Boolean).join(' · ')),
		  );
		}

		function BillRecord({ record, t }) {
		  const granularity = record.granularity === 'request' ? 'request' : 'session';
		  const status = ['matched', 'unmatched', 'ambiguous', 'conflict'].includes(record.status) ? record.status : 'unmatched';
		  return h('li', { className: 'dshTuv_record' },
		    h('strong', null, `${record.namespace ?? ''} / ${record.model ?? t('bill.unknownModel')}`),
		    h('div', null, billingAmount(record.amount, record, t), ' · ', t(`accounting.granularity.${granularity}`), ' · ', t(`accounting.billStatus.${status}`)),
		    h('div', { className: 'dshTuv_muted' }, [record.date, formatTime(record.timestamp), record.source, record.reason].filter(Boolean).join(' · ')),
		  );
		}

		function EventRequestPage({ events, turn, ordinaryOnly, t }) {
		  const [page, setPage] = react.useState(1);
		  const records = (events?.requests ?? []).filter(record => (turn === undefined || (record.turn ?? null) === turn) &&
		    (!ordinaryOnly || !isBuddyAccountingRoute(record))).slice().reverse();
		  const aggregate = turn === undefined ? undefined : turn === null ? events?.auxiliary : events?.turns?.[String(turn)];
		  const count = ordinaryOnly && turn !== undefined && Array.isArray(aggregate?.byRoute)
		    ? aggregate.byRoute.filter(route => !isBuddyAccountingRoute(route)).reduce((n, route) => n + countOf(route.requestCount), 0)
		    : aggregate?.requestCount ?? events?.coverage?.requestCount ?? records.length;
		  const current = Math.max(1, Math.min(page, Math.ceil(records.length / PAGE_SIZE)));
		  return h('div', { className: 'dshTuv_recordPage' },
		    h('h4', null, t(ordinaryOnly ? 'accounting.ordinaryRequests' : 'accounting.eventRequests')),
		    h('p', { className: 'dshTuv_billNote' }, t(ordinaryOnly && turn === undefined ? 'accounting.eventFiltered' : 'accounting.eventPartial', { count: formatInt(records.length), total: formatInt(count) })),
		    records.length ? h('ul', { className: 'dshTuv_records' }, records.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
		      .map(record => h(RequestRecord, { key: record.id ?? record.seq, record, t, event: true }))) : h('p', { className: 'dshTuv_muted' }, t('accounting.noRecords')),
		    records.length > PAGE_SIZE && h(PageControls, { page: current, total: records.length, hasMore: current * PAGE_SIZE < records.length, setPage, t }),
		  );
		}

		function LedgerPage({ accountingClient, input, summary, type, turn, events, t }) {
		  const [page, setPage] = react.useState(1);
		  const result = useAccountingQuery(accountingClient, input && { ...input, type, turn, page, pageSize: PAGE_SIZE });
		  const ready = result.state === 'ready' && summary?.state === 'ready' && sameAccountingRevision(summary, result);
		  const records = ready ? result.records : [];
		  const coverage = summary?.row?.coverage;
		  const useLedger = ready && chooseLedger(summary.row?.own, coverage);
		  // Summary coverage describes the owner; the lineage may still be incomplete.
		  const possibleInherited = (events?.requests ?? []).some(record => record.owned === false || record.inherited === true);
		  const ambiguous = isReplacementAmbiguous(coverage) || possibleInherited;
		  return h('div', { className: 'dshTuv_recordPage' },
		    h('h4', null, t(type === 'requests' ? 'accounting.ledgerRequests' : 'accounting.officialBills')),
		    !ready ? h('p', { className: 'dshTuv_billNote' }, t(result.state === 'loading' || result.state === 'ready' ? 'accounting.loading' : 'accounting.unavailable')) :
		      records.length ? h('ul', { className: 'dshTuv_records' }, records.map(record => h(type === 'requests' ? RequestRecord : BillRecord, { key: record.id, record, t }))) : h('p', null, t('accounting.noRecords')),
		    ready && (page > 1 || result.hasMore) && h(PageControls, { page, total: result.total, hasMore: result.hasMore, setPage, t }),
		    type === 'bills' && h('p', { className: 'dshTuv_billNote' }, t(turn === undefined ? 'accounting.billScope' : 'accounting.turnBillScope')),
		    type === 'requests' && events && h(react.Fragment, null,
		      useLedger && (coverage?.complete !== true || ambiguous) && h('p', { className: 'dshTuv_billNote' }, t('accounting.eventReferenceHint')),
		      h(EventRequestPage, { events, turn, ordinaryOnly: useLedger && coverage?.complete === true && !ambiguous, t })),
		  );
		}

		function ChildAccounting({ children, t }) {
		  if (!children?.length) return null;
		  return h('div', { className: 'dshTuv_children' },
		    h('h4', null, t('accounting.children')),
		    h('ul', { className: 'dshTuv_records' }, children.map((child, index) => h('li', { key: child.runId ?? `${child.sessionId}:${index}`, className: 'dshTuv_record' },
		      h(AggregateDetails, { label: child.sessionId, aggregate: child, t })))),
		  );
		}

		function turnEvent(events, billing, turn) {
		  const fact = turn === null ? events?.auxiliary : events?.turns?.[String(turn)];
		  const bills = turn === null ? billing?.auxiliary : billing?.turns?.[String(turn)];
		  if (fact?.requestCount === 0 && !fact?.billing?.length && !bills?.length) return undefined;
		  if (!fact && !bills?.length) return undefined;
		  return { ...fact, billing: fact?.billing ?? bills, coverage: events?.coverage ?? { complete: false, reason: 'event-log-partial' } };
		}

		function TurnDetails({ aggregate, turn, row, accountingClient, input, summary, updating, t }) {
		  const [tab, setTab] = react.useState(undefined);
		  return h('div', { className: 'dshTuv_turnDetails' },
		    updating ? h('p', { className: 'dshTuv_billNote' }, t(updating)) : h(AggregateDetails, { aggregate, t }),
		    (aggregate?.inherited || aggregate?.mixedInherited) && h('p', { className: 'dshTuv_billNote' }, t(aggregate.mixedInherited ? 'accounting.mixedInherited' : 'accounting.inherited')),
		    aggregate?.coverage && h(AccountingCoverage, { coverage: aggregate.coverage, t }),
		    h(EventObservation, { reference: aggregate?.eventReference, t }),
		    h(ChildAccounting, { children: aggregate?.children, t }),
		    h('div', { className: 'dshTuv_pageControls' }, ['requests', 'bills'].map(type => h('button', { key: type, type: 'button', className: 'dshTuv_range', 'aria-expanded': tab === type, onClick: () => setTab(previous => previous === type ? undefined : type) }, t(`accounting.${type}`)))),
		    tab && h(LedgerPage, { key: tab, accountingClient, input, summary, type: tab, turn, events: row?.eventTurns, t }),
		  );
		}

		function SessionTurnList({ row, accountingClient, input, summary, t }) {
		  const [page, setPage] = react.useState(1);
		  const [expanded, setExpanded] = react.useState(undefined);
		  const result = useAccountingQuery(accountingClient, input && { ...input, type: 'turns', page, pageSize: PAGE_SIZE });
		  const ready = result.state === 'ready' && summary?.state === 'ready' && sameAccountingRevision(result, summary);
		  // Retain only turn identities from the last coherent page. While revisions
		  // change, keep expanded controls mounted without presenting old ledger values.
		  const previousPage = react.useRef(undefined);
		  react.useEffect(() => {
		    if (ready) previousPage.current = { sessionId: row.id, page, turns: result.records.map(record => record.turn) };
		  }, [ready, row.id, page, result.records]);
		  const previousTurns = previousPage.current?.sessionId === row.id && previousPage.current.page === page ? previousPage.current.turns : [];
		  const events = row.eventTurns;
		  const billing = row.billing;
		  const coverage = summary?.row?.coverage;
		  // Ledger pages contain Buddy turns; ordinary-only turns (and inherited event
		  // history) are available in a distinct event list when necessary.
		  const eventTurns = new Set([...Object.keys(events?.turns ?? {}), ...Object.keys(billing?.turns ?? {})].map(Number).filter(validTurnNumber));
		  if (turnEvent(events, billing, null)) eventTurns.add(null);
		  const refreshing = input && ['loading', 'ready'].includes(result.state) && ['loading', 'ready'].includes(summary?.state);
		  const ledgerTurns = ready ? result.records : refreshing ? previousTurns.map(turn => ({ turn })) : [];
		  const ledgerTurnIds = new Set(ledgerTurns.map(record => record.turn));
		  const useLedger = ready && chooseLedger(summary.row?.own, coverage);
		  const ordinaryEvents = useLedger ? [...eventTurns].filter(turn => {
		    const fact = turnEvent(events, billing, turn);
		    return !ledgerTurnIds.has(turn) && (coverage?.complete !== true || fact?.inherited || fact?.inheritedRequestCount > 0 || isReplacementAmbiguous(coverage) ||
		      (fact?.byRoute ?? []).some(route => !isBuddyAccountingRoute(route)) || (fact?.billing ?? []).some(bill => !isBuddyAccountingRoute(bill)));
		  }) : [...eventTurns].filter(turn => !ledgerTurnIds.has(turn));
		  const updating = result.state === 'loading' || result.state === 'ready' ? 'accounting.loading' : 'accounting.unavailable';
		  const renderEntry = (turn, aggregate, key, pending = false) => h('li', { key, className: 'dshTuv_record' },
		    h('button', { type: 'button', className: 'dshTuv_turnToggle', 'aria-expanded': expanded === key, onClick: () => setExpanded(value => value === key ? undefined : key) },
		      h('strong', null, turnLabel(turn, t)), h('span', null, pending ? t(updating) : `${tokenText(knownTokens(aggregate), t, true)} · ${billSummary(aggregate?.billing, t) || t('accounting.unknownCharge')}`)),
		    expanded === key && h(TurnDetails, { key, aggregate, turn, row, accountingClient, input, summary, updating: pending ? updating : undefined, t }));
		  const sorted = ordinaryEvents.sort((a, b) => (a ?? Number.MAX_SAFE_INTEGER) - (b ?? Number.MAX_SAFE_INTEGER));
		  const [eventPage, setEventPage] = react.useState(1);
		  const eventCurrent = Math.max(1, Math.min(eventPage, Math.ceil(sorted.length / PAGE_SIZE)));
		  return h('div', { className: 'dshTuv_recordPage' },
		    h('h4', null, t('accounting.turns')),
		    ledgerTurns.length > 0 && h('ul', { className: 'dshTuv_records' }, ledgerTurns.map(record => {
		      const event = turnEvent(events, billing, record.turn);
		      const aggregate = ready ? mergeAccountingTurn(event, record, event?.billing, coverage) : undefined;
		      return renderEntry(record.turn, aggregate, `ledger:${record.turn}`, !ready);
		    })),
		    ready && (page > 1 || result.hasMore) && h(PageControls, { page, total: result.total, hasMore: result.hasMore, setPage, t }),
		    sorted.length > 0 && h(react.Fragment, null,
		      useLedger && h('p', { className: 'dshTuv_billNote' }, t('accounting.eventTurnReference')),
		      h('ul', { className: 'dshTuv_records' }, sorted.slice((eventCurrent - 1) * PAGE_SIZE, eventCurrent * PAGE_SIZE).map(turn => renderEntry(turn, turnEvent(events, billing, turn), `event:${turn}`))),
		      sorted.length > PAGE_SIZE && h(PageControls, { page: eventCurrent, total: sorted.length, hasMore: eventCurrent * PAGE_SIZE < sorted.length, setPage: setEventPage, t })),
		    !sorted.length && !ledgerTurns.length && h('p', { className: 'dshTuv_billNote' }, t(result.state === 'loading' ? 'accounting.loading' : 'accounting.noRecords')),
		  );
		}

		function SessionDetailBody({ row, accountingClient, t }) {
		  const input = accountingInputForRow(row);
		  const summary = useAccountingQuery(accountingClient, input);
		  const merged = mergeAccountingSummary(row, summary.row, summary.state);
		  const [tab, setTab] = react.useState('turns');
		  // A full-statistics read can still lag the current list. Never attach logical
		  // turn values to a ledger prefix whose event aggregate is different.
		  const ledgerInput = turnAccountingInput(row);
		  const detailRow = { ...row, billing: readBilling(row.sources.billing) };
		  const consistent = Boolean(ledgerInput) || !row.eventTurns;
		  return h('section', { className: 'dshTuv_billSection', 'data-session-billing': '' },
		    h(AggregateDetails, { aggregate: merged, label: t('accounting.own'), t }),
		    h(AccountingCoverage, { row: merged, t }),
		    !consistent && h('p', { className: 'dshTuv_billNote' }, t('accounting.cutMismatch')),
		    row.parentSession && row.origin !== 'subagent' && h('p', { className: 'dshTuv_billNote' }, t('bill.branch')),
		    h(EventObservation, { reference: merged.eventReference, t }),
		    merged.accountingLedger?.inclusive && h('details', { className: 'dshTuv_observation' },
		      h('summary', null, t('accounting.inclusiveBuddy')),
		      h(AggregateDetails, { aggregate: merged.accountingLedger.inclusive, t })),
		    h('div', { className: 'dshTuv_tabs' }, ['turns', 'requests', 'bills'].map(type => h('button', { key: type, type: 'button', className: 'dshTuv_range', 'aria-pressed': type === tab, onClick: () => setTab(type) }, t(`accounting.${type}`)))),
		    tab === 'turns' ? h(SessionTurnList, { row: detailRow, accountingClient, input: ledgerInput, summary, t }) :
		      h(LedgerPage, { key: tab, accountingClient, input: ledgerInput, summary, type: tab, events: detailRow.eventTurns, t }),
		  );
		}

		function SessionTableDetails({ row, sessionService, sessionList, accountingClient, openSession, t }) {
		  const [loading, setLoading] = react.useState(false);
		  const [failure, setFailure] = react.useState(false);
		  const refresh = react.useCallback(() => {
		    if (typeof sessionService?.refreshProjections !== 'function') return;
		    setLoading(true);
		    setFailure(false);
		    return Promise.resolve().then(() => sessionService.refreshProjections(row.id)).then(result => {
		      if (result?.ok === false) setFailure(true);
		    }).catch(() => setFailure(true)).finally(() => setLoading(false));
		  }, [sessionService, row.id]);
		  react.useEffect(() => { refresh(); }, [refresh]);
		  const subscribe = react.useCallback(notify => sessionList?.subscribe?.(notify) ?? (() => {}), [sessionList]);
		  const getSnapshot = react.useCallback(() => sessionList?.getSnapshot?.() ?? null, [sessionList]);
		  const snapshot = react.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
		  const session = findSession(snapshot, row.id);
		  // Rebuild from raw event statistics, not the already merged filtered row.
		  const original = session ? projectRow(session, listProjectionValues(snapshot, session)) : projectRow(row.lifetime ?? row,
		    Object.fromEntries(Object.entries((row.lifetime ?? row).sources).map(([key, value]) => [PROJECTION_KEYS[key], value])));
		  const phase = snapshot?.projectionsBySession?.[row.id]?.state;
		  return h('div', { className: 'dshTuv_sessionDetails' },
		    h('div', { className: 'dshTuv_pageControls' },
		      h('strong', null, t('accounting.lifetime')),
		      typeof openSession === 'function' && h('button', { type: 'button', className: 'dshTuv_range', onClick: () => openSession(row.id) }, t('accounting.openSession')),
		      typeof sessionService?.refreshProjections === 'function' && h('button', { type: 'button', className: 'dshTuv_range', disabled: loading, onClick: refresh }, t('action.refresh'))),
		    (loading || phase === 'loading') && h('p', { className: 'dshTuv_billNote' }, t('bill.pending')),
		    (failure || phase === 'error' || phase === 'migration-required') && h('p', { className: 'dshTuv_billNote' }, t('accounting.detailsUnavailable')),
		    h(SessionDetailBody, { row: original, accountingClient, t }),
		  );
		}

		/**
		 * 面板与聊天页计费。
		 *
		 * 本模块有两部分：
		 *   1. `TokenUsagePanel`：侧栏入口打开的完整面板（概览 + 会话）。
		 *   2. 聊天页计费组件：会话弹窗统计与逐轮金额。
		 *
		 * 计费显示的核心规则：**每个单位一行，积分与金额永不相加**。
		 * 非实报的金额必须带「估算」或「配置价」标记，用户才能分辨账单与推测。
		 */

		/**
		 * 读取会话列表并订阅变化。
		 *
		 * 用 `useSyncExternalStore` 而不是 effect + setState：列表在有任务运行时每帧 tick，
		 * 前者能保证渲染与快照一致，且不会丢帧。
		 * @param props - `{ sessionList }`。
		 * @returns `{ rows, loading }`。
		 */
		function useSessionRows({ sessionList }) {
		  const subscribe = react.useCallback(
		    (notify) => {
		      if (sessionList === null || typeof sessionList?.subscribe !== 'function') return () => {};
		      const dispose = sessionList.subscribe(notify);
		      return typeof dispose === 'function' ? dispose : () => {};
		    },
		    [sessionList],
		  );
		  const getSnapshot = react.useCallback(() => {
		    if (sessionList === null || typeof sessionList?.getSnapshot !== 'function') return null;
		    return sessionList.getSnapshot();
		  }, [sessionList]);

		  const snapshot = react.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
		  const previous = react.useRef(new Map());

		  return react.useMemo(() => {
		    const next = new Map();
		    const rows = [];
		    let ready = 0;
		    let pending = 0;
		    for (const session of catalogSessions(snapshot)) {
		      const id = sessionIdOf(session);
		      const cached = previous.current.get(id);
		      const values = listProjectionValues(snapshot, session);
		      const row = projectRow(session, values, cached);
		      next.set(id, row);
		      rows.push(row);
		      if (currentSummaryReady(values)) ready++;
		      else if (session.formatStatus !== 'migration-required') pending++;
		    }
		    previous.current = next;
		    return { rows, loading: snapshot === null || snapshot.phase === 'pending', projectionCoverage: { total: rows.length, ready, pending } };
		  }, [snapshot]);
		}

		// Host 端在后台补齐冷会话缓存，RC5 的目录服务不会主动通知这些写回。
		// 只在面板打开且当前统计单位缺失时拉取目录。没有进展时逐步降低频率并停止，
		// 避免迁移待办、损坏日志或不支持回填的 Host 导致无限刷新。
		class CatalogProjectionRefresh {
		  constructor(refresh, publish, delays = [8000, 16000, 32000, 64000, 120000]) {
		    this.refresh = refresh;
		    this.publish = publish;
		    this.delays = delays;
		    this.attempt = 0;
		    this.pollCount = 0;
		    this.coverage = undefined;
		    this.timer = undefined;
		    this.running = false;
		    this.failed = false;
		    this.disposed = false;
		  }

		  clearTimer() {
		    if (this.timer !== undefined) clearTimeout(this.timer);
		    this.timer = undefined;
		  }

		  update(coverage) {
		    if (this.disposed) return;
		    const previous = this.coverage;
		    this.coverage = coverage;
		    if (!previous || !coverage || previous.ready !== coverage.ready || previous.pending !== coverage.pending || previous.total !== coverage.total) {
		      this.attempt = 0;
		      this.failed = false;
		      this.clearTimer();
		    }
		    this.schedule();
		  }

		  schedule() {
		    if (this.disposed) return;
		    const pending = this.coverage?.pending > 0;
		    const paused = pending && (this.attempt >= this.delays.length || this.pollCount >= 40);
		    this.publish({ refreshing: this.running, paused, failed: this.failed });
		    if (!pending || paused) this.clearTimer();
		    else if (!this.running && this.timer === undefined) {
		      this.timer = setTimeout(() => {
		        this.timer = undefined;
		        void this.run();
		      }, this.delays[this.attempt]);
		    }
		  }

		  async run(manual = false) {
		    if (this.disposed || this.running || (!manual && (!this.coverage?.pending || this.pollCount >= 40 || this.attempt >= this.delays.length))) return;
		    this.clearTimer();
		    if (manual) {
		      this.attempt = 0;
		      this.pollCount = 0;
		    }
		    this.pollCount++;
		    this.running = true;
		    this.failed = false;
		    this.attempt++;
		    this.schedule();
		    try {
		      // The public service coalesces concurrent native list reads.
		      await this.refresh();
		    } catch {
		      this.failed = true;
		    } finally {
		      this.running = false;
		      this.schedule();
		    }
		  }

		  dispose() {
		    this.disposed = true;
		    this.clearTimer();
		  }
		}

		function useCatalogProjectionRefresh(service, coverage, loading) {
		  const controller = react.useRef(null);
		  const [state, setState] = react.useState({ refreshing: false, paused: false, failed: false });
		  react.useEffect(() => {
		    if (typeof service?.refresh !== 'function') return undefined;
		    const instance = new CatalogProjectionRefresh(() => service.refresh(), next => {
		      setState(previous => previous.refreshing === next.refreshing && previous.paused === next.paused && previous.failed === next.failed ? previous : next);
		    });
		    controller.current = instance;
		    return () => {
		      instance.dispose();
		      if (controller.current === instance) controller.current = null;
		    };
		  }, [service]);
		  react.useEffect(() => {
		    controller.current?.update(loading ? undefined : coverage);
		  }, [service, loading, coverage.total, coverage.ready, coverage.pending]);
		  const refresh = react.useCallback(() => { void controller.current?.run(true); }, []);
		  return { ...state, refresh: typeof service?.refresh === 'function' ? refresh : undefined };
		}

		function ProjectionCoverage({ coverage, refreshState, t }) {
		  if (coverage.ready === coverage.total) return null;
		  return h('div', { className: 'dshTuv_pageControls dshTuv_billNote', role: 'status' },
		    h('span', null, t('accounting.projectionProgress', { ready: formatInt(coverage.ready), total: formatInt(coverage.total) }),
		      refreshState.paused ? ` · ${t('accounting.projectionPaused')}` : '',
		      refreshState.failed ? ` · ${t('accounting.projectionRefreshFailed')}` : ''),
		    refreshState.refresh && h('button', { type: 'button', className: 'dshTuv_range', disabled: refreshState.refreshing, onClick: refreshState.refresh },
		      t(refreshState.refreshing ? 'accounting.projectionRefreshing' : 'accounting.projectionRefresh')),
		  );
		}

		/**
		 * 完整面板。
		 * @param props - 插槽注入的 props。
		 * @returns 元素。
		 */
		function TokenUsagePanel(props) {
		  const { t } = props;
		  const [filters, setFilters] = react.useState(loadFilters);
		  const [width, setWidth] = react.useState(WIDE_PANEL);
		  const [filtersOpen, setFiltersOpen] = react.useState(false);
		  const filterCount = [filters.model, filters.source, filters.query, filters.usedOnly, filters.cwd, filters.topLevelOnly].filter(Boolean).length;
		  const containerRef = react.useRef(null);
		  const titleRef = react.useRef(null);
		  const { rows: eventRows, loading, projectionCoverage } = useSessionRows(props);
		  const refreshState = useCatalogProjectionRefresh(props.sessionService, projectionCoverage, loading);
		  const rows = useAccountingRows(props.accountingClient, eventRows);

		  // 持久化筛选：只在变化时写，避免每帧写 localStorage。
		  react.useEffect(() => {
		    saveFilters(filters);
		  }, [filters]);

		  // 测量容器宽度，用于决定隐藏哪些列。用 ResizeObserver 而不是 window.resize，
		  // 因为侧栏宽度变化不触发窗口事件。
		  react.useLayoutEffect(() => {
		    const element = containerRef.current;
		    if (element === null) return undefined;
		    const observer = new ResizeObserver((entries) => {
		      for (const entry of entries) setWidth(panelBand(entry.contentRect.width));
		    });
		    observer.observe(element);
		    setWidth(panelBand(element.clientWidth));
		    return () => observer.disconnect();
		  }, []);

		  const now = Date.now();
		  const window = windowOf(filters.range, now);
		  const datedRow = rows.find(row => row.dayUsage || row.routeDayUsage || row.billing?.days);
		  const offsetMinutes = datedRow?.offsetMinutes ?? 0;
		  // 上次保留的选日可能已滑出滚动窗口，等待统计时区就绪后再检查。
		  const expired = !loading && !!datedRow && filters.day !== null && !dayInWindow(filters.day, window, offsetMinutes);
		  react.useEffect(() => {
		    if (expired) setFilters(previous => ({ ...previous, day: null }));
		  }, [expired]);

		  const scoped = react.useMemo(() => rows.map(row => scopeSessionRow(row, filters, window)), [rows, filters, window.from, window.to]);
		  const filtered = react.useMemo(() => scoped.filter(row => matchesScopedFilters(row, filters, window)), [scoped, filters, window.from, window.to]);
		  const ordered = react.useMemo(() => treeOrder(filtered, filters), [filtered, filters]);
		  const models = react.useMemo(() => enumerateModels(rows), [rows]);
		  const sources = react.useMemo(() => enumerateSources(rows), [rows]);

		  const dayUsage = react.useMemo(() => mergeDayUsage(ordered), [ordered]);
		  const calendarDays = react.useMemo(() => {
		    if (filters.day === null) return dayUsage;
		    const calendarFilters = { ...filters, day: null };
		    const candidates = rows.map(row => scopeSessionRow(row, calendarFilters, window));
		    return mergeDayUsage(candidates.filter(row => matchesScopedFilters(row, calendarFilters, window)));
		  }, [rows, filters, window.from, window.to, dayUsage]);
		  const routeUsage = react.useMemo(() => mergeRouteUsage(ordered), [ordered]);
		  const billing = react.useMemo(() => mergeBilling(ordered).filter(bucket => billingHasFacts(bucket) || bucket.unallocated > 0), [ordered]);
		  const totalTokens = react.useMemo(() => ordered.some(row => knownTokens(row))
		    ? ordered.reduce((sum, row) => sum + totalOf(row.usage), 0) : undefined, [ordered]);

		  // 深度用于表格缩进，反映会话树层级。
		  const depths = react.useMemo(() => depthOf(ordered), [ordered]);
		  const withDepth = react.useMemo(() => ordered.map((row) => ({ ...row, depth: depths.get(row.id) ?? 0 })), [ordered, depths]);

		  const update = (patch) => setFilters((previous) => ({ ...previous, ...patch }));
		  const onSort = (key) =>
		    setFilters((previous) => ({
		      ...previous,
		      sortKey: key,
		      // 点同一列切换方向，换列时回到降序——数字列默认看最大的。
		      sortDesc: previous.sortKey === key ? !previous.sortDesc : true,
		    }));

		  const showSessions = () => {
		    update({ view: 'sessions' });
		    containerRef.current.scrollTop = 0;
		    titleRef.current.focus({ preventScroll: true });
		  };

		  const header = h('header', { className: 'dshTuv_header' },
		    h('h2', { className: 'dshTuv_title', ref: titleRef, tabIndex: -1 }, t('panel')),
		    h(ViewSwitch, { value: filters.view, onChange: (view) => update({ view }), t }),
		    h(RangeSwitch, { value: filters.range, t, onChange: range => update({ range,
		      day: dayInWindow(filters.day, windowOf(range, now), offsetMinutes) ? filters.day : null }) }),
		    h('button', { type: 'button', className: 'dshTuv_filterToggle', 'aria-expanded': filtersOpen,
		      onClick: () => setFiltersOpen(open => !open), title: t('filter.label') },
		      h(PanelIcon, { name: 'filters' }), t('filter.label'), filterCount > 0 && h('strong', null, filterCount)),
		  );

		  const toolbar = h('div', { className: 'dshTuv_filters', 'data-open': filtersOpen },
		      h('select', {
		        className: 'dshTuv_select',
		        value: filters.model,
		        'aria-label': t('filter.model'),
		        onChange: (event) => update({ model: event.target.value }),
		      },
		        h('option', { value: '' }, t('filter.allModels')),
		        models.map((model) => h('option', { key: model, value: model }, model)),
		      ),
		      h('select', {
		        className: 'dshTuv_select',
		        value: filters.source,
		        'aria-label': t('filter.source'),
		        onChange: (event) => update({ source: event.target.value }),
		      },
		        h('option', { value: '' }, t('filter.allSources')),
		        sources.map((source) => h('option', { key: source, value: source }, source)),
		      ),
		      h('input', {
		        className: 'dshTuv_input',
		        type: 'search',
		        value: filters.query,
		        placeholder: t('filter.search'),
		        'aria-label': t('filter.search'),
		        onChange: (event) => update({ query: event.target.value }),
		      }),
		      h('label', { className: 'dshTuv_usedOnly' },
		        h('input', {
		          type: 'checkbox', checked: filters.usedOnly,
		          onChange: (event) => update({ usedOnly: event.target.checked }),
		        }),
		        t('filter.usedOnly'),
		      ),
		      filters.view === 'sessions' && width >= WIDE_PANEL && h('label', { className: 'dshTuv_usedOnly' },
		        h('input', { type: 'checkbox', checked: filters.showBuckets,
		          onChange: event => update({ showBuckets: event.target.checked }) }), t('filter.buckets')),
		      h('button', { type: 'button', className: 'dshTuv_clear', title: t('filter.reset'),
		        disabled: !filtersDirty(filters), onClick: () => setFilters(resetFilters(filters)) },
		        h(PanelIcon, { name: 'reset' }), t('filter.reset')),
		  );

		  return h('div', { className: 'dshTuv_root', ref: containerRef },
		    h('div', { className: 'dshTuv_frame' }, header, toolbar,
		      filters.day !== null && h('div', { className: 'dshTuv_selection' },
		        h('strong', null, formatStatDay(filters.day)),
		        h('span', null, totalTokens === undefined ? t(ordered.length ? 'accounting.unknownTokens' : 'activity.emptyDay')
		          : `${formatInt(totalTokens)} Token`),
		        h('button', { className: 'dshTuv_clear', type: 'button', onClick: () => update({ day: null }) },
		          h(PanelIcon, { name: 'clear' }), t('activity.clearDay'))),
		      !loading && h(ProjectionCoverage, { coverage: projectionCoverage, refreshState, t }),
		      !loading && h(CatalogCoverage, { rows: scoped.filter(row => matchesScopedFilters(row, { ...filters, usedOnly: false, day: null, model: '', source: '' }, { from: null, to: window.to })), t }),
		      loading
		        ? h(EmptyState, { title: t('bill.pending') })
		        : filters.view === 'overview'
		          ? h(OverviewView, {
		              key: `${filters.range}:${offsetMinutes}`,
		              t, dayUsage, calendarDays, routeUsage, billing, totalTokens,
		              sessions: ordered.length, models: new Set(routeUsage.map(route => route.model)).size, sources: new Set(routeUsage.map(route => route.provider)).size,
		              trendDays: filters.range === '7d' ? 7 : filters.trendDays, offsetMinutes, rangeWindow: window,
		              onTrendChange: filters.range === '7d' ? null : trendDays => update({ trendDays }),
		              selectedDay: filters.day, onSelectDay: (day) => update({ day }), onShowSessions: ordered.length ? showSessions : null,
		            })
		          : h(SessionTable, { rows: withDepth, filters, onSort, t, width, sessionService: props.sessionService, sessionList: props.sessionList, accountingClient: props.accountingClient, openSession: props.openSession }),
		    ),
		  );
		}

		/**
		 * 概览视图。
		 * @param props - 各项合计与回调。
		 * @returns 元素。
		 */
		function OverviewView({ t, dayUsage, calendarDays, routeUsage, billing, totalTokens, sessions, models, sources, selectedDay, onSelectDay, onShowSessions, offsetMinutes, trendDays, onTrendChange, rangeWindow }) {
		  const trendWindow = windowOf(`${trendDays}d`, rangeWindow.to);
		  const trend = selectedDay === null ? clipDaysToWindow(dayUsage, trendWindow, offsetMinutes) : dayUsage;
		  const period = selectedDay === null && onTrendChange && h('div', {
		    className: 'dshTuv_ranges', role: 'group', 'aria-label': t('chart.range'),
		  }, TREND_RANGES.map(days => h('button', { key: days, type: 'button', className: 'dshTuv_range',
		    'aria-pressed': days === trendDays, onClick: () => onTrendChange(days) }, t(`range.${days}d`))));
		  const chart = h(OverviewSection, { key: 'trend', area: 'trend', title: t('chart.trend'), extra: period },
		    h(TrendChart, { days: trend, t, selectedDay, trendWindow, offsetMinutes }));
		  const calendar = h(OverviewSection, { key: 'activity', area: 'activity', title: t('activity.title') },
		    calendarDays.length === 0 && selectedDay === null
		      ? h(EmptyState, { title: t('activity.noData') })
		      : h(ActivityCalendar, { days: calendarDays, selectedDay, onSelectDay, onShowSessions, t, rangeWindow, offsetMinutes }));
		  return h(react.Fragment, null,
		    h('div', { className: 'dshTuv_kpis' },
		      h(Kpi, { label: t('kpi.total'), value: totalTokens === undefined ? '—' : formatCompact(totalTokens),
		        exact: totalTokens === undefined ? t('accounting.unknownTokens') : formatInt(totalTokens) }),
		      h(Kpi, { label: t('kpi.sessions'), value: formatInt(sessions) }),
		      h(Kpi, { label: t('kpi.models'), value: formatInt(models) }),
		      h(Kpi, { label: t('kpi.sources'), value: formatInt(sources) }),
		    ),
		    h('div', { className: 'dshTuv_overview', 'data-bills': billing.length > 0 },
		      calendar, chart,
		      h(OverviewSection, { area: 'models', title: t('chart.models'),
		        extra: routeUsage.length > 8 && h('span', null, t('chart.top', { count: 8 })) },
		        h(ModelRanking, { routes: routeUsage, t })),
		      billing.length > 0 && h(OverviewSection, { area: 'billing', title: t('col.cost') },
		        h(BillingTotals, { buckets: billing, t, multiline: true })),
		    ),
		  );
		}

		/** 聊天页统计：桥接宿主详情插槽，兼容 stock composer 和逐轮尾部。 */
		const COMPOSER_BILLING_SLOT = 'conversation.composer.usage.details';
		const TURN_BILLING_SLOT = 'conversation.chat.turnTail.afterTime';
		const CHAT_BILLING_ID = 'dsh-token-usage-view/billing';
		const CHAT_TURN_ID = 'dsh-token-usage-view/turn';

		function useChatStatistics({ sessionId, useProjection, sessionList }) {
		  // All six projections are collected from this Session's strict scope. The
		  // list contributes lineage metadata, not counters from a different prefix.
		  const route = useProjection(PROJECTION_KEYS.route);
		  const day = useProjection(PROJECTION_KEYS.day);
		  const routeDay = useProjection(PROJECTION_KEYS.routeDay);
		  const billing = useProjection(PROJECTION_KEYS.billing);
		  const turns = useProjection(PROJECTION_KEYS.turns);
		  const cut = useProjection(PROJECTION_KEYS.cut);
		  const legacyRoute = useProjection(LEGACY_PROJECTION_KEYS.route);
		  const legacyDay = useProjection(LEGACY_PROJECTION_KEYS.day);
		  const legacyRouteDay = useProjection(LEGACY_PROJECTION_KEYS.routeDay);
		  const legacyBilling = useProjection(LEGACY_PROJECTION_KEYS.billing);
		  const legacyTurns = useProjection(LEGACY_PROJECTION_KEYS.turns);
		  const subscription = react.useCallback(listener => sessionList?.subscribe?.(listener) ?? (() => {}), [sessionList]);
		  const getSnapshot = react.useCallback(() => sessionList?.getSnapshot?.() ?? null, [sessionList]);
		  const snapshot = react.useSyncExternalStore(subscription, getSnapshot, getSnapshot);
		  const session = findSession(snapshot, sessionId) ?? { id: sessionId };
		  return projectRow(session, {
		    [PROJECTION_KEYS.route]: route,
		    [PROJECTION_KEYS.day]: day,
		    [PROJECTION_KEYS.routeDay]: routeDay,
		    [PROJECTION_KEYS.billing]: billing,
		    [PROJECTION_KEYS.turns]: turns,
		    [PROJECTION_KEYS.cut]: cut,
		    [LEGACY_PROJECTION_KEYS.route]: legacyRoute,
		    [LEGACY_PROJECTION_KEYS.day]: legacyDay,
		    [LEGACY_PROJECTION_KEYS.routeDay]: legacyRouteDay,
		    [LEGACY_PROJECTION_KEYS.billing]: legacyBilling,
		    [LEGACY_PROJECTION_KEYS.turns]: legacyTurns,
		  });
		}

		function ChatSessionBilling(props) {
		  return h(ChatSessionBillingBody, { ...props, key: props.sessionId });
		}

		function ChatSessionBillingBody(props) {
		  const row = useChatStatistics(props);
		  return h('div', { className: 'dshTuv_chatDetails' }, h(SessionDetailBody, { row, accountingClient: props.accountingClient, t: props.t }));
		}

		/** Non-modal dialog, with outside click, Escape and a session-local anchor. */
		function TokenPopover({ label, title, children, turn, t }) {
		  const [open, setOpen] = react.useState(false);
		  const anchor = react.useRef(null);
		  const trigger = react.useRef(null);
		  const dialog = react.useRef(null);
		  const id = react.useId();
		  const anchorName = `--dsh-tuv-${id.replace(/[^\w-]/g, '')}`;
		  react.useEffect(() => {
		    if (!open) return;
		    const doc = anchor.current?.ownerDocument;
		    if (!doc) return;
		    const outside = event => {
		      if (!anchor.current?.contains(event.target) && !dialog.current?.contains(event.target)) setOpen(false);
		    };
		    const onKey = event => {
		      if (event.key !== 'Escape' || event.defaultPrevented) return;
		      setOpen(false);
		      if (dialog.current?.contains(doc.activeElement)) trigger.current?.focus({ preventScroll: true });
		    };
		    doc.addEventListener('pointerdown', outside, true);
		    doc.addEventListener('keydown', onKey);
		    return () => {
		      doc.removeEventListener('pointerdown', outside, true);
		      doc.removeEventListener('keydown', onKey);
		    };
		  }, [open]);
		  return h('span', { ref: anchor, className: 'dshTuv_tokenAnchor', 'data-composer-stat': turn ? undefined : 'usage',
		    'data-turn-billing': turn ? '' : undefined, style: { anchorName } },
		    h('button', { type: 'button', ref: trigger, className: 'dshTuv_tokenPill', title: label,
		      'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': open ? id : undefined,
		      onClick: () => setOpen(value => !value) }, label),
		    open && createPortal(h('div', { id, ref: dialog, role: 'dialog', 'aria-label': title,
		      className: 'dshTuv_tokenDialog', style: { positionAnchor: anchorName } },
		      h('div', { className: 'dshTuv_dialogHead' }, h('strong', null, title),
		        h('button', { type: 'button', className: 'dshTuv_range', title: t('accounting.close'), 'aria-label': t('accounting.close'), onClick: () => { setOpen(false); trigger.current?.focus({ preventScroll: true }); } }, '×')),
		      children), document.body));
		}

		function useCompactUsage(form) {
		  const subscribe = react.useCallback(listener => form?.subscribe(listener) ?? (() => {}), [form]);
		  const getSnapshot = react.useCallback(() => form?.getSnapshot()?.value?.performanceUsage === 'compact', [form]);
		  return react.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
		}

		function StockComposerBilling(props) {
		  return h(StockComposerBillingBody, { ...props, key: props.sessionId });
		}

		function StockComposerBillingBody(props) {
		  const { accountingClient, t, useProjection, compactForm } = props;
		  const row = useChatStatistics(props);
		  const native = useProjection('tokenUsage');
		  const summary = useAccountingQuery(accountingClient, accountingInputForRow(row));
		  const merged = mergeAccountingSummary(row, summary.row, summary.state);
		  const compact = useCompactUsage(compactForm);
		  // Only use native legacy usage if no owned route projection has arrived and
		  // no ledger is taking its place. Native totals may include a fork's history.
		  const tokens = knownTokens(merged) ?? (!row.sources.route && !merged.accountingLedger && !row.parentSession ? accountingTokens(native) : undefined);
		  const bills = billSummary(merged.billing?.total, t);
		  if (!tokens && !bills && !rowHasFacts(merged)) return null;
		  const hit = tokens && cacheReadRate(tokens);
		  const cache = hit == null ? undefined : t('accounting.cacheHit', { percent: (hit * 100).toFixed(1) });
		  const count = tokenText(tokens, t, true);
		  const label = compact ? cache ?? count : [count, cache, bills].filter(Boolean).join(' · ');
		  return h(TokenPopover, { label, title: t('accounting.sessionDetails'), t }, h('div', { className: 'dshTuv_chatDetails' },
		    h(SessionDetailBody, { row, accountingClient, t })));
		}

		function ClosedTurnBilling(props) {
		  const { turnNumber, accountingClient, t } = props;
		  const row = useChatStatistics(props);
		  const input = turnAccountingInput(row);
		  const summary = useAccountingQuery(accountingClient, input);
		  const result = useAccountingQuery(accountingClient, input && { ...input, type: 'turns', turn: turnNumber, page: 1, pageSize: 1 });
		  const ready = result.state === 'ready' && summary.state === 'ready' && sameAccountingRevision(result, summary);
		  const ledger = ready ? result.records.find(record => record.turn === turnNumber && record.sessionId === row.id) : undefined;
		  const event = turnEvent(row.eventTurns, readBilling(row.sources.billing), turnNumber);
		  const coverage = summary.row?.coverage;
		  const aggregate = mergeAccountingTurn(event, ledger, event?.billing, coverage, ready);
		  if (!event && !ledger) return null;
		  const label = [tokenText(knownTokens(aggregate), t, true), billSummary(aggregate.billing, t) || t('accounting.unknownCharge')].join(' · ');
		  return h(TokenPopover, { turn: true, label, title: turnLabel(turnNumber, t), t },
		    h(TurnDetails, { aggregate, turn: turnNumber, row, accountingClient, input, summary, t }));
		}

		function PatchedTurnBilling(props) {
		  if (!validTurnNumber(props.turnNumber)) return null;
		  return h(ClosedTurnBilling, { ...props, key: `${props.sessionId}:${props.turnNumber}` });
		}

		// Stock RC5 tail is a sibling extension point. Place the pill immediately
		// after the native end timestamp if that structure is present, otherwise keep
		// it in the tail slot. MutationObserver follows remounts of the host timestamp.
		function findTurnEndInfo(tail) {
		  const info = tail.querySelector(':scope > [data-clock="end"]')?.lastElementChild;
		  if (info?.localName !== 'span') return null;
		  const timestamp = Array.from(info.children).filter(child => !child.hasAttribute('data-turn-billing')).at(-1);
		  return timestamp?.localName === 'span' && timestamp.childElementCount === 0 && timestamp.textContent.trim() ? info : null;
		}

		function StockTurnPlacement({ turnNumber, children }) {
		  const marker = react.useRef(null);
		  const [target, setTarget] = react.useState(null);
		  react.useLayoutEffect(() => {
		    const tail = marker.current?.closest('[data-turn-tail]');
		    if (tail?.getAttribute('data-turn-tail') !== String(turnNumber)) return;
		    const reconcile = () => setTarget(findTurnEndInfo(tail));
		    reconcile();
		    const observer = new MutationObserver(reconcile);
		    observer.observe(tail, { childList: true, subtree: true });
		    return () => observer.disconnect();
		  }, [turnNumber]);
		  return h('span', { ref: marker, className: 'dshTuv_stockTurnMarker' }, target ? createPortal(children, target) : children);
		}

		function StockTurnBilling(props) {
		  const turnNumber = props.turn?.turn;
		  if (props.turn?.status !== 'closed' || !validTurnNumber(turnNumber)) return null;
		  return h(StockTurnPlacement, { key: `${props.sessionId}:${turnNumber}`, turnNumber }, h(ClosedTurnBilling, { ...props, turnNumber }));
		}

		/** Observe the elected registrations, since a declared bridge can still be empty. */
		function hasBillingWinner(slots, name, id) {
		  return slots.entriesOfSlot(name).some(entry => entry.options?.id === id);
		}

		function useComposerBridgeVisible({ useProjection }) {
		  // The patched native UsagePill still returns null for sessions without
		  // reported native token activity (failed or ledger-only requests).
		  const tokens = accountingTokens(useProjection('tokenUsage'));
		  return Boolean(tokens && hasUsage(tokens));
		}

		function installBillingPlacement(ctx, bridgeName, bridgeComponent, stockEntry, stockComponent, shared, useBridgeVisible = () => true) {
		  const slots = ctx.slots;
		  const { id } = stockEntry;
		  const subscribe = listener => slots.subscribe(bridgeName, listener);
		  const getVersion = () => slots.getVersion(bridgeName);
		  function StockFallback(props) {
		    react.useSyncExternalStore(subscribe, getVersion, getVersion);
		    const visible = useBridgeVisible(props);
		    return visible && hasBillingWinner(slots, bridgeName, id) ? null : h(stockComponent, props);
		  }
		  slots.inject(bridgeName, () => slots.register({ name: bridgeName, id, order: 10, locale: NS, inject: () => shared }, bridgeComponent));
		  // The native `usage` cell can itself own the details bridge. Keep the
		  // fallback additive so it cannot collapse that declaration by shadowing it.
		  slots.inject(stockEntry.name, () => slots.register({ ...stockEntry, locale: NS, inject: () => shared }, StockFallback));
		}

		function installChatBilling(ctx, accountingClient) {
		  const shared = { accountingClient, sessionList: ctx.sessions.list, compactForm: ctx.get?.('configForms')?.get('ui-chat') };
		  installBillingPlacement(ctx, COMPOSER_BILLING_SLOT, ChatSessionBilling,
		    { name: 'conversation.composer.dock', id: CHAT_BILLING_ID, order: 2 }, StockComposerBilling, shared, useComposerBridgeVisible);
		  installBillingPlacement(ctx, TURN_BILLING_SLOT, PatchedTurnBilling,
		    { name: 'conversation.chat.turnTail', id: CHAT_TURN_ID, order: 30 }, StockTurnBilling, shared);
		}

		/**
		 * 插槽注册：把面板与聊天页计费挂到宿主界面上。
		 *
		 * 本模块是客户端产物的入口，必须导出 `apply` 与 `inject`。
		 */

		/** 本客户端半需要的服务；缺任一项则整个条目不会被激活。 */
		const inject = ['slots', 'locale', 'sessions', 'uiWorkspace', 'workspaces', 'connection'];

		/**
		 * 注册样式、词典、聊天页计费与侧栏面板。
		 * @param ctx - 浏览器服务。
		 */
		function apply(ctx) {
		  ctx.effect(installStyles, 'dsh-token-usage-view: styles');
		  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-token-usage-view: dictionaries');

		  const accountingClient = createAccountingClient(ctx.get?.('connection'));
		  if (accountingClient) ctx.effect(() => () => accountingClient.dispose(), 'dsh-token-usage-view: accounting cache');
		  installChatBilling(ctx, accountingClient);

		  // 阈值监听：用量越过软阈值时提醒一次。
		  ctx.effect(() => startThresholdWatch(ctx.sessions.list, ctx.locale.bind(NS)), 'dsh-token-usage-view: threshold watch');

		  const openSession = (id) => {
		    ctx.uiWorkspace.openSession(id);
		  };

		  /**
		   * 注册主面板。
		   *
		   * `inject` 把面板需要的服务与回调一次性传入，避免面板自己去猜上下文。
		   */
		  ctx.slots.inject('main', () =>
		    ctx.slots.register(
		      {
		        name: 'main',
		        key: PANEL_ID,
		        locale: NS,
		        inject: () => ({
		          openSession,
		          sessionList: ctx.sessions.list,
		          sessionService: ctx.sessions,
		          accountingClient,
		        }),
		      },
		      TokenUsagePanel,
		    ),
		  );

		  /** 注册侧栏入口。 */
		  ctx.slots.inject('sidebar.panellist', () =>
		    ctx.slots.register(
		      {
		        name: 'sidebar.panellist',
		        id: PANEL_ID,
		        order: 20,
		        locale: NS,
		        label: () => ctx.locale.bind(NS)('panel'),
		      },
		      TokenUsageIcon,
		    ),
		  );
		}

		/**
		 * 侧栏图标。
		 *
		 * 与 `icon.svg` 同一造型：日历外框 + 柱状条，表示「按日看用量」。
		 * @returns 元素。
		 */
		function TokenUsageIcon() {
		  return h('svg', {
		    viewBox: '0 0 64 64',
		    width: 20,
		    height: 20,
		    'aria-hidden': 'true',
		    style: { display: 'block' },
		  },
		    h('rect', { x: 6, y: 12, width: 52, height: 46, rx: 5, fill: 'none', stroke: 'currentColor', strokeWidth: 4 }),
		    h('path', { d: 'M6 24h52', stroke: 'currentColor', strokeWidth: 4 }),
		    h('path', { d: 'M18 8v8M46 8v8', stroke: 'currentColor', strokeWidth: 4, strokeLinecap: 'round' }),
		    h('rect', { x: 15, y: 38, width: 7, height: 13, rx: 1.5, fill: 'currentColor' }),
		    h('rect', { x: 28.5, y: 31, width: 7, height: 20, rx: 1.5, fill: 'currentColor' }),
		    h('rect', { x: 42, y: 34, width: 7, height: 17, rx: 1.5, fill: 'currentColor' }),
		  );
		}

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	},
});
