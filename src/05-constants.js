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
