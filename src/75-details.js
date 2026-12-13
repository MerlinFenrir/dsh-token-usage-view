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
