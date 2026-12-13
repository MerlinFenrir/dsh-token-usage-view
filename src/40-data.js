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
