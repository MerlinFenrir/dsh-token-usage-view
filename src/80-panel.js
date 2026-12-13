/**
 * 面板与聊天页计费。
 *
 * 本模块有两部分：
 *   1. `TokenUsagePanel`：侧栏入口打开的完整面板（概览 + 会话）。
 *   2. 聊天页计费组件：会话弹窗统计与逐轮金额。
 *
 * 计费显示的核心规则：**每个单位一行，积分与金额永不相加**。
 * 非实报的金额必须带「估算」或「配置价」标记，用户才能分辨账单与推测。
 */

/**
 * 读取会话列表并订阅变化。
 *
 * 用 `useSyncExternalStore` 而不是 effect + setState：列表在有任务运行时每帧 tick，
 * 前者能保证渲染与快照一致，且不会丢帧。
 * @param props - `{ sessionList }`。
 * @returns `{ rows, loading }`。
 */
function useSessionRows({ sessionList }) {
  const subscribe = react.useCallback(
    (notify) => {
      if (sessionList === null || typeof sessionList?.subscribe !== 'function') return () => {};
      const dispose = sessionList.subscribe(notify);
      return typeof dispose === 'function' ? dispose : () => {};
    },
    [sessionList],
  );
  const getSnapshot = react.useCallback(() => {
    if (sessionList === null || typeof sessionList?.getSnapshot !== 'function') return null;
    return sessionList.getSnapshot();
  }, [sessionList]);

  const snapshot = react.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const previous = react.useRef(new Map());

  return react.useMemo(() => {
    const next = new Map();
    const rows = [];
    let ready = 0;
    let pending = 0;
    for (const session of catalogSessions(snapshot)) {
      const id = sessionIdOf(session);
      const cached = previous.current.get(id);
      const values = listProjectionValues(snapshot, session);
      const row = projectRow(session, values, cached);
      next.set(id, row);
      rows.push(row);
      if (currentSummaryReady(values)) ready++;
      else if (session.formatStatus !== 'migration-required') pending++;
    }
    previous.current = next;
    return { rows, loading: snapshot === null || snapshot.phase === 'pending', projectionCoverage: { total: rows.length, ready, pending } };
  }, [snapshot]);
}

// Host 端在后台补齐冷会话缓存，RC5 的目录服务不会主动通知这些写回。
// 只在面板打开且当前统计单位缺失时拉取目录。没有进展时逐步降低频率并停止，
// 避免迁移待办、损坏日志或不支持回填的 Host 导致无限刷新。
class CatalogProjectionRefresh {
  constructor(refresh, publish, delays = [8000, 16000, 32000, 64000, 120000]) {
    this.refresh = refresh;
    this.publish = publish;
    this.delays = delays;
    this.attempt = 0;
    this.pollCount = 0;
    this.coverage = undefined;
    this.timer = undefined;
    this.running = false;
    this.failed = false;
    this.disposed = false;
  }

  clearTimer() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  update(coverage) {
    if (this.disposed) return;
    const previous = this.coverage;
    this.coverage = coverage;
    if (!previous || !coverage || previous.ready !== coverage.ready || previous.pending !== coverage.pending || previous.total !== coverage.total) {
      this.attempt = 0;
      this.failed = false;
      this.clearTimer();
    }
    this.schedule();
  }

  schedule() {
    if (this.disposed) return;
    const pending = this.coverage?.pending > 0;
    const paused = pending && (this.attempt >= this.delays.length || this.pollCount >= 40);
    this.publish({ refreshing: this.running, paused, failed: this.failed });
    if (!pending || paused) this.clearTimer();
    else if (!this.running && this.timer === undefined) {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        void this.run();
      }, this.delays[this.attempt]);
    }
  }

  async run(manual = false) {
    if (this.disposed || this.running || (!manual && (!this.coverage?.pending || this.pollCount >= 40 || this.attempt >= this.delays.length))) return;
    this.clearTimer();
    if (manual) {
      this.attempt = 0;
      this.pollCount = 0;
    }
    this.pollCount++;
    this.running = true;
    this.failed = false;
    this.attempt++;
    this.schedule();
    try {
      // The public service coalesces concurrent native list reads.
      await this.refresh();
    } catch {
      this.failed = true;
    } finally {
      this.running = false;
      this.schedule();
    }
  }

  dispose() {
    this.disposed = true;
    this.clearTimer();
  }
}

function useCatalogProjectionRefresh(service, coverage, loading) {
  const controller = react.useRef(null);
  const [state, setState] = react.useState({ refreshing: false, paused: false, failed: false });
  react.useEffect(() => {
    if (typeof service?.refresh !== 'function') return undefined;
    const instance = new CatalogProjectionRefresh(() => service.refresh(), next => {
      setState(previous => previous.refreshing === next.refreshing && previous.paused === next.paused && previous.failed === next.failed ? previous : next);
    });
    controller.current = instance;
    return () => {
      instance.dispose();
      if (controller.current === instance) controller.current = null;
    };
  }, [service]);
  react.useEffect(() => {
    controller.current?.update(loading ? undefined : coverage);
  }, [service, loading, coverage.total, coverage.ready, coverage.pending]);
  const refresh = react.useCallback(() => { void controller.current?.run(true); }, []);
  return { ...state, refresh: typeof service?.refresh === 'function' ? refresh : undefined };
}

function ProjectionCoverage({ coverage, refreshState, t }) {
  if (coverage.ready === coverage.total) return null;
  return h('div', { className: 'dshTuv_pageControls dshTuv_billNote', role: 'status' },
    h('span', null, t('accounting.projectionProgress', { ready: formatInt(coverage.ready), total: formatInt(coverage.total) }),
      refreshState.paused ? ` · ${t('accounting.projectionPaused')}` : '',
      refreshState.failed ? ` · ${t('accounting.projectionRefreshFailed')}` : ''),
    refreshState.refresh && h('button', { type: 'button', className: 'dshTuv_range', disabled: refreshState.refreshing, onClick: refreshState.refresh },
      t(refreshState.refreshing ? 'accounting.projectionRefreshing' : 'accounting.projectionRefresh')),
  );
}

/**
 * 完整面板。
 * @param props - 插槽注入的 props。
 * @returns 元素。
 */
function TokenUsagePanel(props) {
  const { t } = props;
  const [filters, setFilters] = react.useState(loadFilters);
  const [width, setWidth] = react.useState(WIDE_PANEL);
  const [filtersOpen, setFiltersOpen] = react.useState(false);
  const filterCount = [filters.model, filters.source, filters.query, filters.usedOnly, filters.cwd, filters.topLevelOnly].filter(Boolean).length;
  const containerRef = react.useRef(null);
  const titleRef = react.useRef(null);
  const { rows: eventRows, loading, projectionCoverage } = useSessionRows(props);
  const refreshState = useCatalogProjectionRefresh(props.sessionService, projectionCoverage, loading);
  const rows = useAccountingRows(props.accountingClient, eventRows);

  // 持久化筛选：只在变化时写，避免每帧写 localStorage。
  react.useEffect(() => {
    saveFilters(filters);
  }, [filters]);

  // 测量容器宽度，用于决定隐藏哪些列。用 ResizeObserver 而不是 window.resize，
  // 因为侧栏宽度变化不触发窗口事件。
  react.useLayoutEffect(() => {
    const element = containerRef.current;
    if (element === null) return undefined;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setWidth(panelBand(entry.contentRect.width));
    });
    observer.observe(element);
    setWidth(panelBand(element.clientWidth));
    return () => observer.disconnect();
  }, []);

  const now = Date.now();
  const window = windowOf(filters.range, now);
  const datedRow = rows.find(row => row.dayUsage || row.routeDayUsage || row.billing?.days);
  const offsetMinutes = datedRow?.offsetMinutes ?? 0;
  // 上次保留的选日可能已滑出滚动窗口，等待统计时区就绪后再检查。
  const expired = !loading && !!datedRow && filters.day !== null && !dayInWindow(filters.day, window, offsetMinutes);
  react.useEffect(() => {
    if (expired) setFilters(previous => ({ ...previous, day: null }));
  }, [expired]);

  const scoped = react.useMemo(() => rows.map(row => scopeSessionRow(row, filters, window)), [rows, filters, window.from, window.to]);
  const filtered = react.useMemo(() => scoped.filter(row => matchesScopedFilters(row, filters, window)), [scoped, filters, window.from, window.to]);
  const ordered = react.useMemo(() => treeOrder(filtered, filters), [filtered, filters]);
  const models = react.useMemo(() => enumerateModels(rows), [rows]);
  const sources = react.useMemo(() => enumerateSources(rows), [rows]);

  const dayUsage = react.useMemo(() => mergeDayUsage(ordered), [ordered]);
  const calendarDays = react.useMemo(() => {
    if (filters.day === null) return dayUsage;
    const calendarFilters = { ...filters, day: null };
    const candidates = rows.map(row => scopeSessionRow(row, calendarFilters, window));
    return mergeDayUsage(candidates.filter(row => matchesScopedFilters(row, calendarFilters, window)));
  }, [rows, filters, window.from, window.to, dayUsage]);
  const routeUsage = react.useMemo(() => mergeRouteUsage(ordered), [ordered]);
  const billing = react.useMemo(() => mergeBilling(ordered).filter(bucket => billingHasFacts(bucket) || bucket.unallocated > 0), [ordered]);
  const totalTokens = react.useMemo(() => ordered.some(row => knownTokens(row))
    ? ordered.reduce((sum, row) => sum + totalOf(row.usage), 0) : undefined, [ordered]);

  // 深度用于表格缩进，反映会话树层级。
  const depths = react.useMemo(() => depthOf(ordered), [ordered]);
  const withDepth = react.useMemo(() => ordered.map((row) => ({ ...row, depth: depths.get(row.id) ?? 0 })), [ordered, depths]);

  const update = (patch) => setFilters((previous) => ({ ...previous, ...patch }));
  const onSort = (key) =>
    setFilters((previous) => ({
      ...previous,
      sortKey: key,
      // 点同一列切换方向，换列时回到降序——数字列默认看最大的。
      sortDesc: previous.sortKey === key ? !previous.sortDesc : true,
    }));

  const showSessions = () => {
    update({ view: 'sessions' });
    containerRef.current.scrollTop = 0;
    titleRef.current.focus({ preventScroll: true });
  };

  const header = h('header', { className: 'dshTuv_header' },
    h('h2', { className: 'dshTuv_title', ref: titleRef, tabIndex: -1 }, t('panel')),
    h(ViewSwitch, { value: filters.view, onChange: (view) => update({ view }), t }),
    h(RangeSwitch, { value: filters.range, t, onChange: range => update({ range,
      day: dayInWindow(filters.day, windowOf(range, now), offsetMinutes) ? filters.day : null }) }),
    h('button', { type: 'button', className: 'dshTuv_filterToggle', 'aria-expanded': filtersOpen,
      onClick: () => setFiltersOpen(open => !open), title: t('filter.label') },
      h(PanelIcon, { name: 'filters' }), t('filter.label'), filterCount > 0 && h('strong', null, filterCount)),
  );

  const toolbar = h('div', { className: 'dshTuv_filters', 'data-open': filtersOpen },
      h('select', {
        className: 'dshTuv_select',
        value: filters.model,
        'aria-label': t('filter.model'),
        onChange: (event) => update({ model: event.target.value }),
      },
        h('option', { value: '' }, t('filter.allModels')),
        models.map((model) => h('option', { key: model, value: model }, model)),
      ),
      h('select', {
        className: 'dshTuv_select',
        value: filters.source,
        'aria-label': t('filter.source'),
        onChange: (event) => update({ source: event.target.value }),
      },
        h('option', { value: '' }, t('filter.allSources')),
        sources.map((source) => h('option', { key: source, value: source }, source)),
      ),
      h('input', {
        className: 'dshTuv_input',
        type: 'search',
        value: filters.query,
        placeholder: t('filter.search'),
        'aria-label': t('filter.search'),
        onChange: (event) => update({ query: event.target.value }),
      }),
      h('label', { className: 'dshTuv_usedOnly' },
        h('input', {
          type: 'checkbox', checked: filters.usedOnly,
          onChange: (event) => update({ usedOnly: event.target.checked }),
        }),
        t('filter.usedOnly'),
      ),
      filters.view === 'sessions' && width >= WIDE_PANEL && h('label', { className: 'dshTuv_usedOnly' },
        h('input', { type: 'checkbox', checked: filters.showBuckets,
          onChange: event => update({ showBuckets: event.target.checked }) }), t('filter.buckets')),
      h('button', { type: 'button', className: 'dshTuv_clear', title: t('filter.reset'),
        disabled: !filtersDirty(filters), onClick: () => setFilters(resetFilters(filters)) },
        h(PanelIcon, { name: 'reset' }), t('filter.reset')),
  );

  return h('div', { className: 'dshTuv_root', ref: containerRef },
    h('div', { className: 'dshTuv_frame' }, header, toolbar,
      filters.day !== null && h('div', { className: 'dshTuv_selection' },
        h('strong', null, formatStatDay(filters.day)),
        h('span', null, totalTokens === undefined ? t(ordered.length ? 'accounting.unknownTokens' : 'activity.emptyDay')
          : `${formatInt(totalTokens)} Token`),
        h('button', { className: 'dshTuv_clear', type: 'button', onClick: () => update({ day: null }) },
          h(PanelIcon, { name: 'clear' }), t('activity.clearDay'))),
      !loading && h(ProjectionCoverage, { coverage: projectionCoverage, refreshState, t }),
      !loading && h(CatalogCoverage, { rows: scoped.filter(row => matchesScopedFilters(row, { ...filters, usedOnly: false, day: null, model: '', source: '' }, { from: null, to: window.to })), t }),
      loading
        ? h(EmptyState, { title: t('bill.pending') })
        : filters.view === 'overview'
          ? h(OverviewView, {
              key: `${filters.range}:${offsetMinutes}`,
              t, dayUsage, calendarDays, routeUsage, billing, totalTokens,
              sessions: ordered.length, models: new Set(routeUsage.map(route => route.model)).size, sources: new Set(routeUsage.map(route => route.provider)).size,
              trendDays: filters.range === '7d' ? 7 : filters.trendDays, offsetMinutes, rangeWindow: window,
              onTrendChange: filters.range === '7d' ? null : trendDays => update({ trendDays }),
              selectedDay: filters.day, onSelectDay: (day) => update({ day }), onShowSessions: ordered.length ? showSessions : null,
            })
          : h(SessionTable, { rows: withDepth, filters, onSort, t, width, sessionService: props.sessionService, sessionList: props.sessionList, accountingClient: props.accountingClient, openSession: props.openSession }),
    ),
  );
}

/**
 * 概览视图。
 * @param props - 各项合计与回调。
 * @returns 元素。
 */
function OverviewView({ t, dayUsage, calendarDays, routeUsage, billing, totalTokens, sessions, models, sources, selectedDay, onSelectDay, onShowSessions, offsetMinutes, trendDays, onTrendChange, rangeWindow }) {
  const trendWindow = windowOf(`${trendDays}d`, rangeWindow.to);
  const trend = selectedDay === null ? clipDaysToWindow(dayUsage, trendWindow, offsetMinutes) : dayUsage;
  const period = selectedDay === null && onTrendChange && h('div', {
    className: 'dshTuv_ranges', role: 'group', 'aria-label': t('chart.range'),
  }, TREND_RANGES.map(days => h('button', { key: days, type: 'button', className: 'dshTuv_range',
    'aria-pressed': days === trendDays, onClick: () => onTrendChange(days) }, t(`range.${days}d`))));
  const chart = h(OverviewSection, { key: 'trend', area: 'trend', title: t('chart.trend'), extra: period },
    h(TrendChart, { days: trend, t, selectedDay, trendWindow, offsetMinutes }));
  const calendar = h(OverviewSection, { key: 'activity', area: 'activity', title: t('activity.title') },
    calendarDays.length === 0 && selectedDay === null
      ? h(EmptyState, { title: t('activity.noData') })
      : h(ActivityCalendar, { days: calendarDays, selectedDay, onSelectDay, onShowSessions, t, rangeWindow, offsetMinutes }));
  return h(react.Fragment, null,
    h('div', { className: 'dshTuv_kpis' },
      h(Kpi, { label: t('kpi.total'), value: totalTokens === undefined ? '—' : formatCompact(totalTokens),
        exact: totalTokens === undefined ? t('accounting.unknownTokens') : formatInt(totalTokens) }),
      h(Kpi, { label: t('kpi.sessions'), value: formatInt(sessions) }),
      h(Kpi, { label: t('kpi.models'), value: formatInt(models) }),
      h(Kpi, { label: t('kpi.sources'), value: formatInt(sources) }),
    ),
    h('div', { className: 'dshTuv_overview', 'data-bills': billing.length > 0 },
      calendar, chart,
      h(OverviewSection, { area: 'models', title: t('chart.models'),
        extra: routeUsage.length > 8 && h('span', null, t('chart.top', { count: 8 })) },
        h(ModelRanking, { routes: routeUsage, t })),
      billing.length > 0 && h(OverviewSection, { area: 'billing', title: t('col.cost') },
        h(BillingTotals, { buckets: billing, t, multiline: true })),
    ),
  );
}
