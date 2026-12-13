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
