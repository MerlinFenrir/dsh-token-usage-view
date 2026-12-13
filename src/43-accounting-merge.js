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
