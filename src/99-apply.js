/**
 * 插槽注册：把面板与聊天页计费挂到宿主界面上。
 *
 * 本模块是客户端产物的入口，必须导出 `apply` 与 `inject`。
 */

/** 本客户端半需要的服务；缺任一项则整个条目不会被激活。 */
const inject = ['slots', 'locale', 'sessions', 'uiWorkspace', 'workspaces', 'connection'];

/**
 * 注册样式、词典、聊天页计费与侧栏面板。
 * @param ctx - 浏览器服务。
 */
function apply(ctx) {
  ctx.effect(installStyles, 'dsh-token-usage-view: styles');
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-token-usage-view: dictionaries');

  const accountingClient = createAccountingClient(ctx.get?.('connection'));
  if (accountingClient) ctx.effect(() => () => accountingClient.dispose(), 'dsh-token-usage-view: accounting cache');
  installChatBilling(ctx, accountingClient);

  // 阈值监听：用量越过软阈值时提醒一次。
  ctx.effect(() => startThresholdWatch(ctx.sessions.list, ctx.locale.bind(NS)), 'dsh-token-usage-view: threshold watch');

  const openSession = (id) => {
    ctx.uiWorkspace.openSession(id);
  };

  /**
   * 注册主面板。
   *
   * `inject` 把面板需要的服务与回调一次性传入，避免面板自己去猜上下文。
   */
  ctx.slots.inject('main', () =>
    ctx.slots.register(
      {
        name: 'main',
        key: PANEL_ID,
        locale: NS,
        inject: () => ({
          openSession,
          sessionList: ctx.sessions.list,
          sessionService: ctx.sessions,
          accountingClient,
        }),
      },
      TokenUsagePanel,
    ),
  );

  /** 注册侧栏入口。 */
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      {
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 20,
        locale: NS,
        label: () => ctx.locale.bind(NS)('panel'),
      },
      TokenUsageIcon,
    ),
  );
}

/**
 * 侧栏图标。
 *
 * 与 `icon.svg` 同一造型：日历外框 + 柱状条，表示「按日看用量」。
 * @returns 元素。
 */
function TokenUsageIcon() {
  return h('svg', {
    viewBox: '0 0 64 64',
    width: 20,
    height: 20,
    'aria-hidden': 'true',
    style: { display: 'block' },
  },
    h('rect', { x: 6, y: 12, width: 52, height: 46, rx: 5, fill: 'none', stroke: 'currentColor', strokeWidth: 4 }),
    h('path', { d: 'M6 24h52', stroke: 'currentColor', strokeWidth: 4 }),
    h('path', { d: 'M18 8v8M46 8v8', stroke: 'currentColor', strokeWidth: 4, strokeLinecap: 'round' }),
    h('rect', { x: 15, y: 38, width: 7, height: 13, rx: 1.5, fill: 'currentColor' }),
    h('rect', { x: 28.5, y: 31, width: 7, height: 20, rx: 1.5, fill: 'currentColor' }),
    h('rect', { x: 42, y: 34, width: 7, height: 17, rx: 1.5, fill: 'currentColor' }),
  );
}
