/** 补齐 Host 启动前已持久化的独立统计。仅使用公开的会话存储及缓存接口。 */
import { setImmediate as yieldTurn, setTimeout as delay } from 'node:timers/promises';
import { KEYS, cutOK } from './requests.js';

const PROJECTION_KEYS = Object.freeze(Object.values(KEYS));
const ACCOUNTING_KEYS = PROJECTION_KEYS.filter(key => key !== KEYS.cut);
const DEFAULTS = Object.freeze({
  startupDelayMs: 2000,
  itemDelayMs: 50,
  batchSize: 8,
  batchDelayMs: 250,
  retryDelayMs: 2000,
  checkpointPollMs: 50,
  checkpointTimeoutMs: 2000,
  maxUnconfirmed: 3,
});

/** 0.2 由缓存服务回放。0.3 把读、折叠、持久化分给三个服务。 */
export function projectionCache(ctx) {
  const cache = ctx.sessionProjectionCache;
  if (typeof cache?.coldSnapshot === 'function' && typeof cache.cachedSnapshot === 'function') return cache;
  const registry = ctx.sessionProjections;
  const data = ctx.get?.('sessionData');
  if (typeof registry?.getProjectionsFromCache !== 'function' || typeof data?.getStates !== 'function' ||
      typeof cache?.write !== 'function' || typeof cache.checkpointRowsForHeader !== 'function') return;
  return {
    cachedSnapshot: (header, keys) => registry.getProjectionsFromCache(header, keys),
    coldSnapshot(header, inheritedEventCount, events) {
      // sessionData.open(read) 会补临时的中断结束事件。仅向 State Map 提供已落盘的连续前缀。
      const seq = events.length;
      if (events.some((event, index) => event?.seq !== index)) throw new Error('non-contiguous session log');
      const view = {
        header, inheritedEventCount, seq, isEmpty: seq === 0,
        snapshotEvents: (from = 0, to = seq) => events.slice(from, to),
        eventAt: index => events[index],
      };
      // write 会替换整条记录，必须折叠所有已注册状态，同时避免覆盖更新或无法重建的检查点。
      const snapshot = data.getStates(view);
      const existing = cache.checkpointRowsForHeader(header) ?? {};
      const canWrite = key => snapshot.meta[key]?.stateVersion !== undefined &&
        snapshot.meta[key].seq === seq - 1 && Object.hasOwn(snapshot.states, key);
      if (Object.values(snapshot.meta).some(row => row.error) || !PROJECTION_KEYS.every(canWrite) ||
          Object.entries(existing).some(([key, row]) => row.seq > seq - 1 || !canWrite(key))) {
        throw new Error('incomplete session checkpoint');
      }
      // RC1 的 write 读取 readonlyView().getStates() 和日志身份。独立载体不进入 SessionStore。
      return cache.write({ id: header.id, header, inheritedEventCount, readonlyView: () => ({ getStates: () => snapshot }) });
    },
  };
}

// 宿主已按生命周期、注册版本和 schema 筛选。这里再检查本插件
// 的独立单位是否属于同一次结算切点，包括合理的空日志与零用量。
export function completeCache(snapshot) {
  const cut = snapshot?.values?.[KEYS.cut];
  if (!cutOK(cut) || cut.asOfSeq !== snapshot.asOfSeq || cut.inheritedEventCount > cut.asOfSeq + 1) return false;
  const accountingSeq = snapshot.values[KEYS.route]?.asOfSeq;
  if (!Number.isSafeInteger(accountingSeq) || accountingSeq < -1 || accountingSeq > cut.asOfSeq) return false;
  return ACCOUNTING_KEYS.every(key => {
    const value = snapshot.values[key];
    return cutOK(value) && value.inheritedEventCount === cut.inheritedEventCount && value.asOfSeq === accountingSeq;
  });
}

function sameHeader(a, b) {
  return a?.id === b?.id && a?.version === b?.version && a?.createdAt === b?.createdAt &&
    a?.cwd === b?.cwd && a?.isSeeded === b?.isSeeded;
}

function current(row) {
  // JSONL 的 pending 行没有 formatStatus；historical 行可能需要昂贵的准备或迁移。
  return row?.formatStatus === 'current' && row.revision !== undefined;
}

function sameRevision(a, b) {
  return current(a) && current(b) && a.revision === b.revision && sameHeader(a.header, b.header);
}

function cached(cache, row) {
  const snapshot = cache.cachedSnapshot(row.header, PROJECTION_KEYS);
  return completeCache(snapshot) && (!Number.isSafeInteger(row.eventCount) || snapshot.asOfSeq === row.eventCount - 1);
}

function committed(cache, { header, endSeq, inheritedEventCount }) {
  try {
    const snapshot = cache.cachedSnapshot(header, PROJECTION_KEYS);
    return completeCache(snapshot) && snapshot.asOfSeq >= endSeq &&
      snapshot.values[KEYS.cut].inheritedEventCount === inheritedEventCount;
  } catch {
    return false;
  }
}

// 0.2 的写回是 fail-soft、fire-and-forget。观察内存表的更新即可确认
// 持久化完成。有限等待后保留小型元数据，限制未知状态的写入数量。
async function waitForCommit(cache, pending, signal, pacing) {
  const deadline = Date.now() + pacing.checkpointTimeoutMs;
  do {
    signal.throwIfAborted();
    if (committed(cache, pending)) return true;
    if (Date.now() >= deadline) return false;
    await delay(pacing.checkpointPollMs, undefined, { signal });
  } while (true);
}

// 只在完整当前日志上调用 coldSnapshot。SessionQuery 的被动观察会加上尚未
// 持久化的 interrupted-turn closers，因此此处直接使用 persistence 的 read。
// 比较读取前后的版本，并避开本次回填期间出现过 live 所有者的会话。
async function foldCold({ persistence, cache, isLive }, listed, retry, signal) {
  const { id } = listed.header;
  const options = { signal };
  const before = await persistence.stat(id, options);
  signal.throwIfAborted();
  if (isLive(id)) return { status: 'live' };
  if (!before) return { status: 'retry' };
  if (!current(before)) return { status: before.formatStatus === 'migration-required' ? 'migration' : 'unavailable' };
  if (cached(cache, before)) return { status: 'cached' };
  if (!retry && !sameRevision(listed, before)) return { status: 'retry' };
  if (!sameHeader(listed.header, before.header)) return { status: 'unavailable' };

  let handle;
  let header;
  let inheritedEventCount;
  let events;
  try {
    handle = await persistence.open(id, 'read', options);
    signal.throwIfAborted();
    if (isLive(id)) return { status: 'live' };
    header = handle.header;
    if (!sameHeader(before.header, header)) return { status: 'retry' };
    inheritedEventCount = handle.inheritedEventCount;
    ({ events } = await handle.read(0, undefined, options));
  } finally {
    await handle?.close();
  }
  signal.throwIfAborted();
  if (isLive(id)) return { status: 'live' };
  const after = await persistence.stat(id, options);
  signal.throwIfAborted();
  if (isLive(id)) return { status: 'live' };
  if (!sameRevision(before, after)) return { status: 'retry' };
  const endSeq = events.length - 1;
  if ((events.at(-1)?.seq ?? -1) !== endSeq || (events[0]?.seq ?? 0) !== 0 ||
      !Number.isSafeInteger(inheritedEventCount) || inheritedEventCount < 0 || inheritedEventCount > events.length ||
      (Number.isSafeInteger(after.eventCount) && after.eventCount !== events.length)) return { status: 'retry' };
  const existing = cache.cachedSnapshot(header, PROJECTION_KEYS);
  if (existing?.asOfSeq > endSeq) return { status: 'retry' };
  if (completeCache(existing) && existing.asOfSeq === endSeq &&
      existing.values[KEYS.cut].inheritedEventCount === inheritedEventCount) return { status: 'cached' };
  // 此后到写入已排队之间没有 await，同进程的 live attach 与新检查点不能插入。
  // 公共 read 接口只能观察稳定日志前缀，无法对尚未发布的外部写者建立 fsync 屏障。
  // 这是可重建的派生缓存，后续 live 与精确历史回放仍以各自的日志切点为准。
  try {
    await cache.coldSnapshot(header, inheritedEventCount, events);
  } catch {
    // 折叠或 schema 验证失败通常是确定性的，避免再次读取同一大日志。
    return { status: 'failed' };
  }
  return { status: 'pending', header, endSeq, inheritedEventCount };
}

function permanentReadError(error) {
  return error?.name === 'SessionPersistenceCorruptionError' || error?.name === 'SessionFormatUnsupportedError';
}

/** 一次启动回填。单次目录读取、至多一条日志同时读取/折叠，每条瞬时失败最多重试一次。 */
export async function backfillProjections(services, signal, options = {}) {
  const { persistence, cache, isLive } = services;
  const pacing = { ...DEFAULTS, ...options };
  const counts = { listed: 0, cached: 0, warmed: 0, live: 0, migration: 0, unavailable: 0, failed: 0, unconfirmed: 0, deferred: 0 };
  const retryRows = [];
  const unconfirmed = [];

  function checkUnconfirmed() {
    for (let i = unconfirmed.length - 1; i >= 0; i--) {
      if (committed(cache, unconfirmed[i])) {
        counts.warmed++;
        unconfirmed.splice(i, 1);
      }
    }
  }

  await delay(pacing.startupDelayMs, undefined, { signal });
  const rows = await persistence.list({ signal });
  signal.throwIfAborted();
  // 最近的历史先可用。队列只保留原生轻量元数据，不缓存原始日志或统计值。
  const ordered = [...rows].sort((a, b) => b.header.createdAt - a.header.createdAt);
  counts.listed = ordered.length;
  let attempted = 0;
  // 分两次串行遍历，重试只访问有瞬时失败的 id，不重新扫描目录。
  for (const [pass, queue] of [ordered, retryRows].entries()) {
    if (!queue.length) break;
    if (pass) await delay(pacing.retryDelayMs, undefined, { signal });
    for (const row of queue) {
      signal.throwIfAborted();
      let status;
      try {
        if (isLive(row.header.id)) status = 'live';
        else if (!current(row)) status = row.formatStatus === 'migration-required' ? 'migration' : 'unavailable';
        else if (cached(cache, row)) status = 'cached';
        else {
          checkUnconfirmed();
          if (unconfirmed.length >= pacing.maxUnconfirmed) {
            status = 'deferred';
          } else {
            const result = await foldCold(services, row, pass > 0, signal);
            status = result.status;
            if (status === 'pending') {
              if (await waitForCommit(cache, result, signal, pacing)) status = 'warmed';
              else {
                unconfirmed.push(result);
                status = 'unconfirmed';
              }
            }
            attempted++;
            await delay(attempted % pacing.batchSize === 0 ? pacing.batchDelayMs : pacing.itemDelayMs, undefined, { signal });
          }
        }
      } catch (error) {
        signal.throwIfAborted();
        status = permanentReadError(error) ? 'failed' : 'retry';
        await delay(pacing.itemDelayMs, undefined, { signal });
      }
      if ((status === 'retry' || status === 'deferred') && !pass) retryRows.push(row);
      else if (status === 'retry') counts.failed++;
      else if (status !== 'unconfirmed') counts[status]++;
      // 即使整个目录的缓存都已经命中，也定期交还事件循环。
      await yieldTurn(undefined, { signal });
    }
  }
  checkUnconfirmed();
  counts.unconfirmed = unconfirmed.length;
  return counts;
}

/** 注入作用域拥有回填任务及取消；不延长插件的启动临界路径。 */
export function startProjectionBackfill(ctx) {
  const { sessionPersistence: persistence, sessions } = ctx;
  const cache = projectionCache(ctx);
  if (!cache ||
      typeof persistence?.list !== 'function' || typeof persistence?.stat !== 'function' || typeof persistence?.open !== 'function') return;
  const controller = new AbortController();
  const touched = new Set(sessions.list().map(session => session.id));
  const rememberLive = session => touched.add(session.id);
  const offCreated = ctx.on('session/created', rememberLive);
  const offDisposed = ctx.on('session/disposed', rememberLive);
  const isLive = id => touched.has(id) || sessions.get(id) !== undefined;

  ctx.effect(() => {
    const task = backfillProjections({ persistence, cache, isLive }, controller.signal).then(counts => {
      if (!controller.signal.aborted && counts.listed > counts.cached) {
        // 仅汇报汇总数量；避免把历史内容、路径或会话标识写进插件日志。
        ctx.logger.info(`token usage view: projection backfill ${JSON.stringify(counts)}`);
      }
    }).finally(async () => {
      try {
        await Promise.all([offCreated(), offDisposed()]);
      } finally {
        touched.clear();
      }
    }).catch(() => {
      if (!controller.signal.aborted) ctx.logger.warn('token usage view: projection backfill interrupted');
    });
    return async () => {
      controller.abort();
      await task;
    };
  }, 'dsh-token-usage-view: projection backfill');
}
