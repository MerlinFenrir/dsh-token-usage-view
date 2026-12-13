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
