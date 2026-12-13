/** 共享 Buddy 账本查询缓存。按会话、事件切点、筛选及账本版本隔离。 */
const ACCOUNTING_RPC = 'usage.accounting.v1';
const ACCOUNTING_REVISION_RPC = 'usage.accountingRevision.v1';
const ACCOUNTING_LOADING = Object.freeze({ state: 'loading' });
const ACCOUNTING_UNAVAILABLE = Object.freeze({ state: 'unavailable' });
const BUDDY_NAMESPACES = new Set(['wb-cn', 'wb-global', 'trae-cn', 'trae-global', 'qoder-cn', 'qoder-global']);

function accountingNamespace(row) {
  if (BUDDY_NAMESPACES.has(row?.namespace)) return row.namespace;
  const prefix = typeof row?.model === 'string' ? row.model.split(/[:/]/, 1)[0] : undefined;
  return BUDDY_NAMESPACES.has(prefix) ? prefix : undefined;
}

function isBuddyAccountingRoute(row) {
  return accountingNamespace(row) !== undefined || row?.provider === 'buddy-switch';
}

function accountingTokens(tokens) {
  if (!tokens || typeof tokens !== 'object') return undefined;
  const out = {
    uncachedInputTokens: tokens.uncachedInputTokens ?? tokens.inputTokens,
    outputTokens: tokens.outputTokens,
    cacheReadTokens: tokens.cacheReadTokens,
    cacheWriteTokens: tokens.cacheWriteTokens,
  };
  return Object.values(out).every(value => Number.isFinite(value) && value >= 0) ? out : undefined;
}

function sumAccountingTokens(rows) {
  const result = { uncachedInputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
  for (const row of rows) {
    const tokens = accountingTokens(row);
    if (!tokens) continue;
    for (const key of Object.keys(result)) result[key] += tokens[key];
  }
  return result;
}

function hasAccountingFacts(aggregate) {
  return aggregate?.requestCount > 0 || aggregate?.tokenCount > 0 ||
    aggregate?.billing?.some(row => row.actualCount > 0 || row.pending > 0 || row.missing > 0);
}

function chooseLedger(aggregate, coverage) {
  return Boolean(aggregate && (coverage?.complete === true || hasAccountingFacts(aggregate)));
}

// A query identifies one Session and a consistent event cut. The cache batches
// compatible summary queries but preserves the identity of each session's result.
function normalizeAccountingQuery(input) {
  if (!input || typeof input.sessionId !== 'string' || !input.sessionId) return undefined;
  const type = input.type ?? 'summary';
  if (!['summary', 'turns', 'requests', 'bills'].includes(type)) return undefined;
  const query = { sessionId: input.sessionId, type };
  for (const key of ['turn', 'model', 'startDate', 'endDate', 'offsetMinutes']) {
    if (input[key] !== undefined) query[key] = input[key];
  }
  if (Number.isSafeInteger(input.asOfSeq) && input.asOfSeq >= -1) query.asOfSeq = input.asOfSeq;
  if (type !== 'summary') {
    query.page = Number.isSafeInteger(input.page) && input.page > 0 ? input.page : 1;
    query.pageSize = Number.isSafeInteger(input.pageSize) ? Math.max(1, Math.min(100, input.pageSize)) : 20;
  }
  return query;
}

function accountingQueryKey(input) {
  const query = normalizeAccountingQuery(input);
  return query && JSON.stringify(query);
}

function summaryBatchKey(input) {
  const { sessionId, asOfSeq, ...filters } = input;
  return JSON.stringify(filters);
}

function isAccountingRevision(value) {
  return value?.version === 1 && typeof value.epoch === 'string' && value.epoch.length > 0 &&
    Number.isSafeInteger(value.revision) && value.revision >= 0;
}

function sameAccountingRevision(a, b) {
  return typeof a?.epoch === 'string' && Number.isSafeInteger(a.revision) &&
    a.epoch === b?.epoch && a.revision === b?.revision;
}

class AccountingClient {
  constructor(call, options = {}) {
    this.call = call;
    this.batchSize = Math.max(1, Math.min(100, options.batchSize ?? 32));
    this.concurrency = Math.max(1, options.concurrency ?? 3);
    this.pollMs = options.pollMs ?? 5000;
    this.cacheSize = options.cacheSize ?? 256;
    this.entries = new Map();
    this.jobs = new Set();
    this.revision = undefined;
    this.revisionUnavailable = false;
    this.revisionJob = undefined;
    this.timer = undefined;
    this.subscribers = 0;
    this.disposed = false;
    this.pumpQueued = false;
  }

  subscribe(input, listener) {
    const query = normalizeAccountingQuery(input);
    if (!query || this.disposed) {
      listener(ACCOUNTING_UNAVAILABLE);
      return () => {};
    }
    const key = JSON.stringify(query);
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { key, query, snapshot: this.revisionUnavailable ? ACCOUNTING_UNAVAILABLE : ACCOUNTING_LOADING, listeners: new Set(), job: undefined };
      this.entries.set(key, entry);
    }
    // Each subscription has its own identity, even when callers share a callback.
    const subscription = snapshot => listener(snapshot);
    entry.listeners.add(subscription);
    this.subscribers++;
    listener(entry.snapshot);
    if (this.subscribers === 1) {
      this.pollRevision();
      this.timer = setInterval(() => this.pollRevision(), this.pollMs);
    }
    this.schedulePump();
    return () => {
      if (!entry.listeners.delete(subscription)) return;
      this.subscribers--;
      // A mixed batch can continue for its remaining subscribers. If every seat
      // left, cancel the actual request and fence even transports ignoring AbortSignal.
      const job = entry.job;
      if (job && !job.entries.some(item => item.listeners.size > 0)) this.cancelJob(job);
      if (this.subscribers === 0) this.stop();
      else {
        this.trimCache();
        this.schedulePump();
      }
    };
  }

  publish(entry, snapshot) {
    if (entry.snapshot === snapshot) return;
    entry.snapshot = snapshot;
    for (const listener of entry.listeners) listener(snapshot);
  }

  trimCache() {
    let inactive = 0;
    for (const entry of this.entries.values()) if (!entry.listeners.size && !entry.job) inactive++;
    for (const [key, entry] of this.entries) {
      if (inactive <= this.cacheSize) break;
      if (entry.listeners.size || entry.job) continue;
      this.entries.delete(key);
      inactive--;
    }
  }

  async rpc(method, input, signal) {
    const result = await this.call(method, input, signal);
    if (!result?.ok) throw new Error('accounting RPC unavailable');
    return result.value;
  }

  updateRevision(value) {
    this.revisionUnavailable = value === undefined;
    if (sameAccountingRevision(this.revision, value) && this.revision) {
      this.revision = value;
      // Retry transient failures on the next successful revision poll.
      for (const entry of this.entries.values()) {
        if (entry.listeners.size && (entry.snapshot.state === 'error' || entry.snapshot.state === 'unavailable')) {
          this.publish(entry, ACCOUNTING_LOADING);
        }
      }
    } else {
      for (const job of [...this.jobs]) this.cancelJob(job);
      this.revision = value;
      for (const [key, entry] of this.entries) {
        if (entry.listeners.size) this.publish(entry, value ? ACCOUNTING_LOADING : ACCOUNTING_UNAVAILABLE);
        else this.entries.delete(key);
      }
    }
    this.schedulePump();
  }

  async pollRevision() {
    if (!this.subscribers || this.disposed || this.revisionJob) return;
    const controller = new AbortController();
    this.revisionJob = controller;
    try {
      const value = await this.rpc(ACCOUNTING_REVISION_RPC, {}, controller.signal);
      if (this.revisionJob !== controller) return;
      this.updateRevision(isAccountingRevision(value) ? value : undefined);
    } catch {
      if (this.revisionJob === controller) this.updateRevision(undefined);
    } finally {
      if (this.revisionJob === controller) this.revisionJob = undefined;
    }
  }

  schedulePump() {
    if (this.pumpQueued || this.disposed) return;
    this.pumpQueued = true;
    queueMicrotask(() => {
      this.pumpQueued = false;
      this.pump();
    });
  }

  pump() {
    if (!this.revision || this.disposed || !this.subscribers) return;
    while (this.jobs.size < this.concurrency) {
      const pending = [...this.entries.values()].filter(entry => entry.listeners.size && !entry.job && entry.snapshot.state === 'loading');
      // Interactive requests and turns should not wait behind the entire catalog.
      const first = pending.find(entry => entry.query.type !== 'summary') ?? pending[0];
      if (!first) break;
      const entries = [first];
      if (first.query.type === 'summary') {
        const batchKey = summaryBatchKey(first.query);
        const ids = new Set([first.query.sessionId]);
        for (const entry of pending) {
          if (entries.length >= this.batchSize) break;
          if (entry.query.type !== 'summary' || ids.has(entry.query.sessionId) || summaryBatchKey(entry.query) !== batchKey) continue;
          ids.add(entry.query.sessionId);
          entries.push(entry);
        }
      }
      // Same Session at different event cuts must never be collapsed into one RPC.
      // Keep the earliest queued cut in this batch and service the others separately.
      this.startJob(entries);
    }
  }

  async startJob(entries) {
    const controller = new AbortController();
    const revision = this.revision;
    const job = { controller, revision, entries };
    this.jobs.add(job);
    for (const entry of entries) entry.job = job;
    const { sessionId, asOfSeq, ...filters } = entries[0].query;
    const input = { ...filters, sessionIds: entries.map(entry => entry.query.sessionId), epoch: revision.epoch, revision: revision.revision };
    const cuts = entries.filter(entry => entry.query.asOfSeq !== undefined).map(entry => [entry.query.sessionId, entry.query.asOfSeq]);
    if (cuts.length) input.asOfSeq = Object.fromEntries(cuts);
    if (input.type === 'summary') Object.assign(input, { page: 1, pageSize: entries.length });
    try {
      const result = await this.rpc(ACCOUNTING_RPC, input, controller.signal);
      if (!this.jobs.has(job) || !sameAccountingRevision(this.revision, revision)) return;
      if (!isAccountingRevision(result)) throw new Error('unsupported accounting response');
      if (result.changed || !sameAccountingRevision(revision, result)) {
        // A concurrent commit invalidated the cut. Discard every old response,
        // including any older revision RPC still resolving on another channel.
        this.revisionJob?.abort();
        this.revisionJob = undefined;
        if (sameAccountingRevision(revision, result)) throw new Error('inconsistent accounting response');
        this.updateRevision({ version: 1, epoch: result.epoch, revision: result.revision });
        return;
      }
      if (!Array.isArray(result.records) || result.type !== input.type) throw new Error('invalid accounting response');
      for (const entry of entries) {
        // Only summaries are batched across sessions. Other pages are already
        // scoped by the RPC, including inherited and unmatched bill records.
        const records = input.type === 'summary'
          ? result.records.filter(record => record?.sessionId === entry.query.sessionId)
          : result.records;
        if (input.type === 'summary' && result.hasMore) throw new Error('incomplete summary batch');
        const snapshot = input.type === 'summary'
          ? { state: 'ready', epoch: result.epoch, revision: result.revision, row: records[0] }
          : { state: 'ready', epoch: result.epoch, revision: result.revision, records, page: result.page, total: result.total, hasMore: result.hasMore === true };
        this.publish(entry, snapshot);
      }
    } catch {
      if (this.jobs.has(job)) {
        for (const entry of entries) this.publish(entry, { state: 'error' });
      }
    } finally {
      if (this.jobs.delete(job)) {
        for (const entry of entries) if (entry.job === job) entry.job = undefined;
        this.trimCache();
        this.schedulePump();
      }
    }
  }

  cancelJob(job) {
    this.jobs.delete(job);
    job.controller.abort();
    for (const entry of job.entries) if (entry.job === job) entry.job = undefined;
  }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.revisionJob?.abort();
    this.revisionJob = undefined;
    for (const job of [...this.jobs]) this.cancelJob(job);
    this.entries.clear();
    this.revision = undefined;
    this.revisionUnavailable = false;
  }

  dispose() {
    this.disposed = true;
    this.stop();
  }
}

function createAccountingClient(connection) {
  if (typeof connection?.rpc?.call !== 'function') return undefined;
  return new AccountingClient((method, input, signal) => connection.rpc.call('/buddy-switch', method, input, signal));
}
