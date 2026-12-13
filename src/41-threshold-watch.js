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
