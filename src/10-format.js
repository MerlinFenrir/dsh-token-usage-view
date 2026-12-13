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
