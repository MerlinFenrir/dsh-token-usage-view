/** 逐轮统计及有界的最近物理请求明细。会话列表只读取紧凑的汇总统计。 */
import {
  KEYS, REQUEST_FOLD_VERSION, BUCKET_FIELDS, countOK, objectOK, isBuckets, zeroBuckets, routeOK, namespaceOf,
  versionOf, schema, initContext, contextOK, advanceRequest, cutView, cutOK, factOK,
} from './requests.js';
import { pricingConfigOf, pricingVersionOf, chargeFor, adjustBilling, rowsOK } from './billing.js';

export const REQUEST_LIMIT = 200;
const empty = () => ({
  tokens: zeroBuckets(), requestCount: 0, tokenCount: 0, billing: [],
  ownedRequestCount: 0, inheritedRequestCount: 0, inherited: false,
});
const emptyAggregate = () => ({ ...empty(), byRoute: [] });
const baseOK = value => objectOK(value) && isBuckets(value.tokens) && rowsOK(value.billing) &&
  [value.requestCount, value.tokenCount, value.ownedRequestCount, value.inheritedRequestCount].every(countOK) &&
  value.tokenCount <= value.requestCount && value.requestCount === value.ownedRequestCount + value.inheritedRequestCount &&
  value.inherited === (value.inheritedRequestCount > 0);
const aggregateOK = value => baseOK(value) && Array.isArray(value.byRoute) &&
  value.byRoute.every(route => routeOK(route) && route.namespace === namespaceOf(route) && baseOK(route));
const aggregatesOK = turns => objectOK(turns) &&
  Object.entries(turns).every(([turn, aggregate]) => /^(0|[1-9]\d*)$/.test(turn) && aggregateOK(aggregate));
const displayFactOK = value => routeOK(value) && typeof value.id === 'string' && countOK(value.seq) &&
  (value.tokens === null || isBuckets(value.tokens)) && rowsOK(value.billing) && typeof value.owned === 'boolean';

function adjust(aggregate, fact, charge, sign) {
  const tokens = { ...aggregate.tokens };
  if (fact.tokens) {
    for (const field of BUCKET_FIELDS) tokens[field] = Math.max(0, tokens[field] + sign * fact.tokens[field]);
  }
  const inheritedRequestCount = aggregate.inheritedRequestCount + (fact.owned ? 0 : sign);
  return {
    ...aggregate, tokens,
    requestCount: aggregate.requestCount + sign,
    tokenCount: aggregate.tokenCount + (fact.tokens === null ? 0 : sign),
    ownedRequestCount: aggregate.ownedRequestCount + (fact.owned ? sign : 0),
    inheritedRequestCount, inherited: inheritedRequestCount > 0,
    billing: adjustBilling(aggregate.billing, charge, sign),
  };
}

function adjustAggregate(aggregate, fact, charge, sign) {
  const next = adjust(aggregate, fact, charge, sign);
  const byRoute = aggregate.byRoute.slice();
  const index = byRoute.findIndex(route => route.provider === fact.provider && route.model === fact.model && route.namespace === fact.namespace);
  const route = index < 0 ? { ...empty(), provider: fact.provider, model: fact.model, namespace: fact.namespace } : byRoute[index];
  const updated = adjust(route, fact, charge, sign);
  if (index < 0) byRoute.push(updated);
  else if (updated.requestCount === 0) byRoute.splice(index, 1);
  else byRoute[index] = updated;
  return { ...next, byRoute };
}

export function createTurnStats(config = {}) {
  const pricing = pricingConfigOf(config);
  const stateVersion = versionOf(KEYS.turns, REQUEST_FOLD_VERSION, pricingVersionOf(pricing), REQUEST_LIMIT, 1);
  const stateOK = value => contextOK(value?.context) && aggregateOK(value.total) && aggregateOK(value.auxiliary) &&
    aggregatesOK(value.turns) && countOK(value.requestCount) && Array.isArray(value.requests) &&
    value.requests.length <= REQUEST_LIMIT && value.requests.length <= value.requestCount && value.requests.every(factOK);
  const viewOK = value => cutOK(value) && value.version === 1 && aggregateOK(value.total) && aggregateOK(value.auxiliary) &&
    aggregatesOK(value.turns) && value.coverage?.complete === false && countOK(value.coverage.requestCount) &&
    Array.isArray(value.requests) && value.requests.length <= REQUEST_LIMIT && value.requests.every(displayFactOK);

  function change(state, fact, sign) {
    const charge = chargeFor(fact, pricing);
    const total = fact.owned ? adjustAggregate(state.total, fact, charge, sign) : state.total;
    const auxiliary = fact.turn === null ? adjustAggregate(state.auxiliary, fact, charge, sign) : state.auxiliary;
    let turns = state.turns;
    if (fact.turn !== null) {
      const aggregate = adjustAggregate(state.turns[fact.turn] ?? emptyAggregate(), fact, charge, sign);
      turns = { ...turns, [fact.turn]: aggregate };
      if (aggregate.requestCount === 0) delete turns[fact.turn];
    }
    return { ...state, total, auxiliary, turns };
  }
  function displayFact(fact) {
    const { receipt, time, ...request } = fact;
    return { ...request, billing: adjustBilling([], chargeFor(fact, pricing), 1) };
  }
  return {
    key: KEYS.turns, stateVersion,
    stateSchema: schema(`${KEYS.turns} state`, stateOK),
    init(header, cut) {
      return {
        context: initContext(header, cut), total: emptyAggregate(), auxiliary: emptyAggregate(),
        turns: {}, requestCount: 0, requests: [],
      };
    },
    apply(state, event) {
      const { context, sample, previous } = advanceRequest(state.context, event);
      if (context === state.context) return state;
      let next = { ...state, context };
      if (!sample) return next;
      if (previous) next = change(next, previous, -1);
      next = change(next, sample, 1);
      const requests = [...next.requests.filter(request => request.id !== sample.id), sample].slice(-REQUEST_LIMIT);
      return { ...next, requestCount: state.requestCount + (previous ? 0 : 1), requests };
    },
    wire: {
      summary: false,
      viewSchema: schema(`${KEYS.turns} view`, viewOK),
      view: state => ({
        version: 1, ...cutView(state.context),
        sessionId: state.context.sessionId, origin: state.context.origin, parentSessionId: state.context.parentSessionId,
        total: state.total, turns: state.turns, auxiliary: state.auxiliary,
        requests: state.requests.map(displayFact),
        coverage: {
          source: 'session-events', complete: false, reason: 'event-log-partial',
          requestCount: state.requestCount, retainedRequestCount: state.requests.length,
          truncated: state.requestCount > state.requests.length, requestLimit: REQUEST_LIMIT,
          childrenExcluded: true, titleUsageUnavailable: true, unsettledRequestsExcluded: true,
          unsettledTitleRequests: state.context.titlePending.filter(item => item.owned).length,
          titleRequestTrackingIncomplete: state.context.titlePendingOverflow || state.context.titlePendingDropped > 0,
          firstRetainedSeq: state.requests[0]?.seq ?? null,
        },
      }),
    },
  };
}
