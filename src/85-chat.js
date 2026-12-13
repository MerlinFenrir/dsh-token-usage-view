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
  const shared = { accountingClient, sessionList: ctx.sessions.list, compactForm: ctx.get?.('configForms')?.get?.('ui-chat') };
  installBillingPlacement(ctx, COMPOSER_BILLING_SLOT, ChatSessionBilling,
    { name: 'conversation.composer.dock', id: CHAT_BILLING_ID, order: 2 }, StockComposerBilling, shared, useComposerBridgeVisible);
  installBillingPlacement(ctx, TURN_BILLING_SLOT, PatchedTurnBilling,
    { name: 'conversation.chat.turnTail', id: CHAT_TURN_ID, order: 30 }, StockTurnBilling, shared);
}
