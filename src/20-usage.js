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
