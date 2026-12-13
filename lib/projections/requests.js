/**
 * 会话事件中的物理请求证据。只保留归属、时间、计数及已验证的计费字段。
 * 各统计单元共用替换规则，分支自有用量以 Host 提供的精确继承事件数为界。
 */
import { createHash } from 'node:crypto';

export const KEYS = Object.freeze({
  route: 'tokenUsageViewByRoute',
  day: 'tokenUsageViewByDay',
  routeDay: 'tokenUsageViewByRouteByDay',
  billing: 'tokenUsageViewBilling',
  turns: 'tokenUsageViewTurns',
  cut: 'tokenUsageViewCut',
});
export const DAY_MS = 86_400_000;
export const DAY_WINDOW_DEFAULT = 1095;
export const BUCKET_FIELDS = ['uncachedInputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens'];
const UNKNOWN_ROUTE = { provider: 'unknown', model: 'unknown' };
const BUDDY_NAMESPACE = /^(wb-cn|wb-global|trae-cn|trae-global|qoder-cn|qoder-global)[:/]\S+$/;
export const SPAN_EVENTS = new Set(['turn/start', 'turn/end', 'user/message', 'assistant/message', 'assistant/attempt', 'request/header', 'compaction/summary', 'session/title-llm-request']);
const REQUEST_EVENTS = new Set([...SPAN_EVENTS, 'step/start', 'llm/retry-started', 'compaction/start', 'compaction/end', 'request/context', 'session/title']);
const TITLE_PENDING_LIMIT = 128;

export const countOK = value => Number.isSafeInteger(value) && value >= 0;
export const amountOK = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
export const objectOK = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const routeOK = value => typeof value?.provider === 'string' && !!value.provider && typeof value.model === 'string' && !!value.model;
export const isBuckets = value => objectOK(value) && BUCKET_FIELDS.every(field => countOK(value[field]));
export const zeroBuckets = () => ({ uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 });

export function bucketsFrom(usage) {
  // 原生 inputTokens 已经排除缓存命中，不能再次扣减缓存桶。
  if (!countOK(usage?.inputTokens) || !countOK(usage.outputTokens)) return null;
  const cacheRead = usage.cacheReadTokens === undefined ? 0 : usage.cacheReadTokens;
  const cacheWrite = usage.cacheWriteTokens === undefined ? 0 : usage.cacheWriteTokens;
  if (!countOK(cacheRead) || !countOK(cacheWrite)) return null;
  return { uncachedInputTokens: usage.inputTokens, outputTokens: usage.outputTokens, cacheReadTokens: cacheRead, cacheWriteTokens: cacheWrite };
}

function lastChunk(stream, type) {
  if (!Array.isArray(stream)) return undefined;
  for (let i = stream.length - 1; i >= 0; i--) {
    const record = stream[i];
    if (record?.type === 'chunk' && record.chunk?.type === type) return record.chunk;
  }
}

export function usageOf(event) {
  const data = event?.data;
  return data?.usage ?? data?.message?.usage ?? lastChunk(data?.stream, 'usage')?.usage ?? null;
}

export function namespaceOf(route) {
  return route.provider === 'buddy-switch' ? BUDDY_NAMESPACE.exec(route.model)?.[1] ?? 'buddy-switch' : route.provider;
}

/** 只有已知请求级供应商回执可以成为实报金额。 */
export function receiptOf(route, usage) {
  const bill = usage?.billing;
  if (!amountOK(bill?.amount) || !routeOK(route)) return null;
  if (route.provider === 'buddy-switch' && /^wb-(?:cn|global)[:/]\S+$/.test(route.model) &&
      bill.unit === 'credit' && bill.source === 'workbuddy.usage.credit') {
    return { amount: bill.amount, unit: 'credit', source: bill.source };
  }
  if (route.provider === 'openrouter' && bill.unit === 'USD' && bill.source === 'openrouter.usage.cost') {
    return { amount: bill.amount, unit: 'USD', source: bill.source };
  }
  return null;
}

export const eventTime = event => countOK(event?.time) ? event.time : null;
export const offsetOf = config => Number.isInteger(config?.utcOffsetMinutes) && Math.abs(config.utcOffsetMinutes) <= 840
  ? config.utcOffsetMinutes : -new Date().getTimezoneOffset();
export const retentionOf = config => countOK(config?.retentionDays) && config.retentionDays > 0 && config.retentionDays <= 3660
  ? config.retentionDays : DAY_WINDOW_DEFAULT;
export const makeDayOf = offset => time => Math.floor((time + (Number.isFinite(offset) ? offset : 0) * 60_000) / DAY_MS);
export const versionOf = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest().readUInt32BE();
// 请求证据或折叠规则变化时，所有依赖的统计单元都必须重放。
export const REQUEST_FOLD_VERSION = 2;

export function schema(label, validate) {
  return { parse(value) {
    if (!validate(value)) throw new TypeError(`Invalid ${label} statistics`);
    return value;
  } };
}

export function initContext(header, cut = 0) {
  const origin = typeof header?.origin === 'string' ? header.origin : null;
  return {
    cut, asOfSeq: -1,
    sessionId: typeof header?.id === 'string' ? header.id : null,
    origin,
    parentSessionId: typeof header?.parentSession === 'string' ? header.parentSession : null,
    route: null, last: null, step: null, retry: null, compaction: null,
    titlePending: [], titlePendingDropped: 0, titlePendingOverflow: false,
  };
}

const sameSlot = (fact, data, owned) => fact !== null && fact.owned === owned && fact.turn === data.turn && fact.step === data.step;
const sameRoute = (a, b) => a.provider === b.provider && a.model === b.model;
const copyRoute = route => ({ provider: route.provider, model: route.model });

function streamStart(stream) {
  const first = Array.isArray(stream) ? stream[0] : undefined;
  const time = first?.type === 'chunk' ? first.time : first?.time0;
  return countOK(time) ? time : null;
}

function chatStatus(event) {
  if (event.data?.interrupted === true) return 'interrupted';
  const reason = lastChunk(event.data?.stream, 'finish')?.reason?.kind;
  if (reason === 'error') return 'failed';
  if (reason === 'aborted') return 'aborted';
  return event.type === 'assistant/message' ? 'complete' : 'unknown';
}

function titleKey(titleProvider, route, messageSeqs) {
  if (typeof titleProvider !== 'string' || !titleProvider || !routeOK(route) ||
      !Array.isArray(messageSeqs) || !messageSeqs.every(countOK)) return null;
  // 只保存有序输入序号、标题 provider 和 route 的指纹，不留标题、提示词或消息。
  return createHash('sha256').update(JSON.stringify([titleProvider, route.provider, route.model, messageSeqs])).digest('hex');
}

function titleSettlementKey(data) {
  if (data?.source?.kind !== 'provider') return null;
  return titleKey(data.source.provider, data.source.model, data.messageSeqs);
}

function requestFact(context, event, data) {
  const owned = event.seq >= context.cut;
  const time = eventTime(event);
  const route = routeOK(data.route) ? data.route : UNKNOWN_ROUTE;
  const receipt = receiptOf(route, data.usage) ?? receiptOf(route, data.fallbackUsage);
  // 失败的适配器有时携带初始化的全零计数，成功使用量或可信回执才证明已报告零。
  function observedTokens(usage) {
    const reported = bucketsFrom(usage);
    if (!reported) return null;
    return data.status === 'complete' || receipt || Object.values(reported).some(n => n > 0) ? reported : null;
  }
  const tokens = observedTokens(data.usage) ?? observedTokens(data.fallbackUsage);
  return {
    id: `${data.purpose}:${event.seq}`, seq: event.seq, eventSeq: event.seq,
    sessionId: context.sessionId,
    ...copyRoute(route), namespace: namespaceOf(route),
    turn: data.turn, step: data.step, retry: data.retry,
    owned, inherited: !owned, purpose: data.purpose, status: data.status,
    anchorSeq: data.anchorSeq,
    startedAt: data.startedAt, endedAt: time,
    time, tokens, receipt,
    reason: data.reason ?? null,
  };
}

/**
 * 从一条持久事件提取请求，返回本次结算及其被替换的旧结算（若存在）。
 * 匹配的 retry-started 结束旧请求的替换范围，已发生的调用仍保留。
 * 继承部分与自有部分的相同轮次、步骤也属于不同替换范围。
 * 普通无关事件沿用原状态引用。全日志切点由独立的小型统计提供。
 */
export function advanceRequest(context, event) {
  if (!countOK(event?.seq) || !REQUEST_EVENTS.has(event.type)) return { context, sample: null, previous: null };
  const data = event.data ?? {};
  const owned = event.seq >= context.cut;
  const time = eventTime(event);
  const settlementKey = event.type === 'session/title' ? titleSettlementKey(data) : null;
  const titleMatches = settlementKey === null || context.titlePendingOverflow
    ? [] : context.titlePending.filter(item => item.owned === owned && item.key === settlementKey);
  if (event.type === 'session/title' && titleMatches.length === 0) return { context, sample: null, previous: null };
  let next = { ...context, asOfSeq: event.seq };
  if (owned && context.asOfSeq < context.cut) {
    // 继承标题尚未结算的前置证据不能阻塞本分支后续的有界匹配。
    next = { ...next, titlePending: [], titlePendingOverflow: false, titlePendingDropped: 0 };
  }
  const noSample = () => ({ context: next, sample: null, previous: null });
  if (event.type === 'request/header' || event.type === 'request/context') {
    const route = event.type === 'request/header' ? data.header?.config : data;
    next = { ...next, route: routeOK(route) ? copyRoute(route) : null };
    return noSample();
  }
  if (event.type === 'step/start' && countOK(data.turn) && countOK(data.step)) {
    next = { ...next, step: { turn: data.turn, step: data.step, owned, seq: event.seq, time }, retry: null };
    return noSample();
  }
  if (event.type === 'llm/retry-started') {
    if (!countOK(data.turn) || !countOK(data.step) || !countOK(data.retry) || data.retry === 0) return noSample();
    if (sameSlot(next.retry, data, owned) && data.retry <= next.retry.retry) return noSample();
    next = {
      ...next,
      last: sameSlot(next.last, data, owned) ? null : next.last,
      retry: { turn: data.turn, step: data.step, owned, seq: event.seq, time, retry: data.retry },
    };
    return noSample();
  }
  if (event.type === 'compaction/start') {
    if (typeof data.compactionId === 'string') {
      next = { ...next, compaction: { id: data.compactionId, turn: countOK(data.turn) ? data.turn : null, owned, seq: event.seq, time } };
    }
    return noSample();
  }
  if (event.type === 'compaction/end') {
    if (next.compaction?.id === data.compactionId) next = { ...next, compaction: null };
    return noSample();
  }
  if (event.type === 'session/title-llm-request') {
    // 前置事件仅提供匹配证据，必须见到唯一对应的实际标题结果才能计入请求。
    const key = titleKey(data.titleProvider, data.route, data.messageSeqs);
    if (key === null || next.titlePendingOverflow || next.titlePending.length >= TITLE_PENDING_LIMIT) {
      if (owned) next.titlePendingDropped += 1;
      if (key !== null) next.titlePendingOverflow = true;
    } else {
      next.titlePending = [...next.titlePending, { key, owned, seq: event.seq, time }];
    }
    return noSample();
  }
  if (event.type === 'session/title') {
    // 多个相同派发记录无法唯一归属，保留未知状态。分支继承与自有结算不能互相匹配。
    if (titleMatches.length !== 1) return noSample();
    const start = titleMatches[0];
    next.titlePending = next.titlePending.filter(item => item.seq !== start.seq);
    const sample = requestFact(next, event, {
      route: data.source.model, usage: data.usage, purpose: 'title', turn: null, step: null, retry: null,
      status: 'complete', startedAt: start.time, anchorSeq: start.seq,
      reason: data.usage ? null : 'title-usage-unavailable',
    });
    return { context: next, sample, previous: null };
  }
  if (event.type === 'compaction/summary') {
    // llmStreamCall 标记确认一次 LLM 调用。旧 summary 如有计量仍可保留，并标记证据不足。
    if (data.llmStreamCall !== true && !bucketsFrom(data.usage) && !receiptOf(data, data.usage)) return noSample();
    const start = next.compaction?.id === data.compactionId && next.compaction.owned === owned ? next.compaction : null;
    const sample = requestFact(next, event, {
      route: data, usage: data.usage, purpose: 'compaction', turn: start?.turn ?? null,
      step: null, retry: null, status: 'complete', startedAt: start?.time ?? null, anchorSeq: start?.seq ?? null,
      reason: data.llmStreamCall !== true ? 'compaction-call-unverified' : start ? null : 'compaction-owner-unavailable',
    });
    return { context: next, sample, previous: null };
  }
  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return noSample();
  if (!countOK(data.turn) || !countOK(data.step)) return noSample();
  const previous = sameSlot(next.last, data, owned) ? next.last : null;
  const retry = sameSlot(next.retry, data, owned) ? next.retry : null;
  const step = sameSlot(next.step, data, owned) ? next.step : null;
  let sample = requestFact(next, event, {
    route: routeOK(data.message?.source) ? data.message.source : next.route ?? previous,
    usage: data.usage ?? data.message?.usage, fallbackUsage: lastChunk(data.stream, 'usage')?.usage,
    purpose: 'chat', turn: data.turn, step: data.step,
    retry: retry ? retry.retry : step ? 0 : null,
    status: chatStatus(event), startedAt: retry?.time ?? step?.time ?? streamStart(data.stream),
    anchorSeq: retry?.seq ?? step?.seq ?? null,
  });
  if (previous) {
    // 重复结算可能缺字段。没有新计量或可信回执的路由变更不足以移动旧计量。
    if (!sameRoute(previous, sample) && sample.tokens === null && (previous.tokens !== null || previous.receipt !== null)) {
      if (sample.receipt === null) {
        sample = {
          ...sample, ...copyRoute(previous), namespace: previous.namespace,
          tokens: previous.tokens, receipt: previous.receipt,
        };
      }
      sample = { ...sample, reason: 'route-correction-without-usage' };
    } else if (sameRoute(previous, sample)) {
      sample = { ...sample, tokens: sample.tokens ?? previous.tokens, receipt: sample.receipt ?? previous.receipt };
    }
    sample = {
      ...sample, id: previous.id, eventSeq: previous.eventSeq,
      status: sample.status === 'unknown' ? previous.status : sample.status,
      retry: previous.retry ?? sample.retry, startedAt: previous.startedAt ?? sample.startedAt,
      anchorSeq: previous.anchorSeq ?? sample.anchorSeq,
      time: sample.time ?? previous.time, endedAt: sample.endedAt ?? previous.endedAt,
    };
  }
  return { context: { ...next, last: sample }, sample, previous };
}

const nullableCount = v => v === null || countOK(v);
const nullableString = v => v === null || typeof v === 'string';
export function factOK(f) {
  return routeOK(f) && typeof f.id === 'string' && f.namespace === namespaceOf(f) &&
    nullableString(f.sessionId) && nullableString(f.reason) &&
    countOK(f.seq) && countOK(f.eventSeq) && nullableCount(f.anchorSeq) &&
    nullableCount(f.turn) && nullableCount(f.step) && nullableCount(f.retry) &&
    nullableCount(f.time) && nullableCount(f.startedAt) && nullableCount(f.endedAt) &&
    typeof f.owned === 'boolean' && f.inherited === !f.owned &&
    (f.tokens === null || isBuckets(f.tokens)) && (f.receipt === null || receiptOf(f, { billing: f.receipt }) !== null) &&
    ['chat', 'title', 'compaction'].includes(f.purpose) && ['complete', 'failed', 'aborted', 'interrupted', 'unknown'].includes(f.status);
}

function anchorOK(value) {
  return value === null || (objectOK(value) && countOK(value.seq) &&
    nullableCount(value.turn) && typeof value.owned === 'boolean' && nullableCount(value.time));
}
export function contextOK(context) {
  return objectOK(context) && countOK(context.cut) && Number.isSafeInteger(context.asOfSeq) && context.asOfSeq >= -1 &&
    nullableString(context.sessionId) && nullableString(context.origin) && nullableString(context.parentSessionId) &&
    (context.route === null || routeOK(context.route)) && (context.last === null || factOK(context.last)) &&
    anchorOK(context.step) && anchorOK(context.retry) && anchorOK(context.compaction) &&
    Array.isArray(context.titlePending) && context.titlePending.length <= TITLE_PENDING_LIMIT &&
    context.titlePending.every(item => typeof item?.key === 'string' && /^[0-9a-f]{64}$/.test(item.key) &&
      typeof item.owned === 'boolean' && countOK(item.seq) && nullableCount(item.time)) &&
    countOK(context.titlePendingDropped) && typeof context.titlePendingOverflow === 'boolean';
}

export function cutView(context) {
  return { owned: true, inheritedEventCount: context.cut, asOfSeq: context.asOfSeq };
}

export function cutOK(value) {
  return objectOK(value) && value.owned === true && countOK(value.inheritedEventCount) && Number.isSafeInteger(value.asOfSeq) && value.asOfSeq >= -1;
}

/** 窗口内只保留新近观测到的日期，并且不分配空日期。 */
export function pruneDays(days, maxDay, window = DAY_WINDOW_DEFAULT) {
  if (maxDay === null) return days;
  const floor = maxDay - window + 1;
  let next = days;
  for (const key of Object.keys(days)) {
    if (Number(key) >= floor) continue;
    if (next === days) next = { ...days };
    delete next[key];
  }
  return next;
}

export function maxDayOf(previous, day) {
  return previous === null ? day : day === null ? previous : Math.max(previous, day);
}

export const requestDay = (fact, dayOf) => fact.time === null ? null : dayOf(fact.time);

/** 小型全日志切点，避免每条无关事件重复发送大体积累计与明细。 */
export function createCutStats() {
  const cutSchema = schema(KEYS.cut, value => cutOK(value) && value.version === 1);
  return {
    key: KEYS.cut, stateVersion: versionOf('tokenUsageViewCut-v1'), stateSchema: cutSchema,
    init(_header, cut = 0) { return { version: 1, owned: true, inheritedEventCount: cut, asOfSeq: -1 }; },
    apply(state, event) {
      return countOK(event?.seq) && event.seq !== state.asOfSeq ? { ...state, asOfSeq: event.seq } : state;
    },
    wire: { viewSchema: cutSchema, view: state => state },
  };
}
