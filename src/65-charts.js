/**
 * 图表：活动日历、趋势、模型排名。
 *
 * 日历支持按日、按月、按年导航：
 *   - 点某天 → 只看那天的会话（写入筛选的 `day`）
 *   - 选月份 → 跳到该月
 *   - 翻月按钮 → 前后月
 *
 * 月份游标是**组件本地状态**，不是筛选：翻月不应改变统计范围，
 * 否则用户会看到数字在跳动却不知道原因。
 */

/**
 * 把日索引还原成日历日期。
 * @param day - Host 日索引。
 * @returns `{ year, month, dayOfMonth }`。
 */
function calendarPartsOf(day) {
  const date = new Date(day * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, dayOfMonth: date.getUTCDate() };
}

/**
 * 把日历日期换算成日索引，是 `calendarPartsOf` 的精确逆运算。
 * @param year - 年份。
 * @param month - 月份，1–12。
 * @param dayOfMonth - 日。
 * @returns 日索引。
 */
function dayIndexOfDate(year, month, dayOfMonth) {
  return Math.round(Date.UTC(year, month - 1, dayOfMonth) / DAY_MS);
}

/**
 * 周一在前的星期序号，0 表示周一。
 * @param day - 日索引。
 * @returns 0–6。
 */
function mondayIndexOf(day) {
  // 1970-01-01 是周四，因此偏移 3 天后取模即得以周一为 0。
  return (((day + 3) % 7) + 7) % 7;
}

/**
 * 某月有多少天。
 * @param year - 年份。
 * @param month - 月份，1–12。
 * @returns 天数。
 */
function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * 把数值映射到 0–4 的热度等级。
 * @param value - 当前值。
 * @param max - 该年最大值。
 * @returns 0–4。
 */
function heatLevel(value, max) {
  if (!(value > 0) || !(max > 0)) return 0;
  const ratio = value / max;
  if (ratio >= 0.75) return 4;
  if (ratio >= 0.5) return 3;
  if (ratio >= 0.25) return 2;
  return 1;
}

function statDayAt(time, offsetMinutes) {
  return Math.floor((time + offsetMinutes * 60000) / DAY_MS);
}

// 与按日聚合的相交规则保持一致：不能因为起始日只有部分时间在窗口内就丢掉它。
function dayInWindow(day, window, offsetMinutes) {
  return Number.isSafeInteger(day) && formatStatDay(day) !== '—' && day <= statDayAt(window.to, offsetMinutes) &&
    (window.from === null || day >= statDayAt(window.from, offsetMinutes));
}

function measuredTotal(entry) {
  const tokens = knownTokens(entry);
  return tokens ? totalOf(tokens) : undefined;
}

// 对安全整数保留最多三位有效数字，日历七列中最多占五个字符。详情和读屏仍显示精确值。
const [DAY_USAGE_FORMAT, SHORT_DAY_USAGE_FORMAT] = [3, 2].map(maximumSignificantDigits =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits, useGrouping: false }));

function calendarUsage(byDay, day, narrow = false) {
  if (!byDay.has(day)) return '';
  const value = byDay.get(day);
  if (value === undefined) return '?';
  const label = DAY_USAGE_FORMAT.format(value);
  return narrow && label.length > 4 ? SHORT_DAY_USAGE_FORMAT.format(value) : label;
}

function monthSummary(byDay, year, month, t) {
  let sum;
  let unknown = false;
  const start = dayIndexOfDate(year, month, 1);
  for (let day = start; day < start + daysInMonth(year, month); day++) {
    if (!byDay.has(day)) continue;
    if (byDay.get(day) === undefined) unknown = true;
    else sum = (sum ?? 0) + byDay.get(day);
  }
  if (sum === undefined) return t(unknown ? 'accounting.unknownTokens' : 'activity.emptyDay');
  return `${formatInt(sum)} Token${unknown ? ` · ${t('activity.partial')}` : ''}`;
}

function ActivityCalendar({ days, selectedDay, onSelectDay, onShowSessions, t, rangeWindow, offsetMinutes }) {
  const byDay = react.useMemo(() => {
    const map = new Map();
    for (const entry of days) map.set(entry.day, measuredTotal(entry));
    return map;
  }, [days]);

  const billingByDay = react.useMemo(() => new Map(days.filter(entry => entry.billing?.some(billingHasFacts)).map(entry => [entry.day, billSummary(entry.billing, t)])), [days, t]);
  const today = statDayAt(rangeWindow.to, offsetMinutes);
  const initial = dayInWindow(selectedDay, rangeWindow, offsetMinutes) ? selectedDay : today;
  const initialParts = calendarPartsOf(initial);
  const [cursor, setCursor] = react.useState({ year: initialParts.year, month: initialParts.month });

  const yearMax = react.useMemo(() => {
    let max = 0;
    for (const [day, value] of byDay) {
      if (calendarPartsOf(day).year !== cursor.year) continue;
      if (value > max) max = value;
    }
    return max;
  }, [byDay, cursor.year]);

  const step = (delta) => {
    setCursor((previous) => {
      const month = previous.month + delta;
      if (month < 1) return { year: previous.year - 1, month: 12 };
      if (month > 12) return { year: previous.year + 1, month: 1 };
      return { year: previous.year, month };
    });
  };

  const amount = day => {
    if (!byDay.has(day)) return t('activity.emptyDay');
    const value = byDay.get(day);
    return value === undefined ? t('accounting.unknownTokens') : `${formatInt(value)} Token`;
  };
  const current = calendarPartsOf(today);
  const total = daysInMonth(cursor.year, cursor.month);
  const firstIndex = dayIndexOfDate(cursor.year, cursor.month, 1);
  const lead = mondayIndexOf(firstIndex);
  const cells = [];
  let hasUnknown = false;

  // 前置空格：让每月 1 日落在正确的星期列。
  for (let index = 0; index < lead; index += 1) {
    cells.push(h('div', { key: `lead-${index}`, className: 'dshTuv_day', 'data-empty': 'true' }));
  }
  for (let dayOfMonth = 1; dayOfMonth <= total; dayOfMonth += 1) {
    const day = dayIndexOfDate(cursor.year, cursor.month, dayOfMonth);
    const value = byDay.get(day);
    const usage = calendarUsage(byDay, day);
    const short = usage.length > 4 ? calendarUsage(byDay, day, true) : usage;
    if (byDay.has(day) && value === undefined) hasUnknown = true;
    const level = heatLevel(value, yearMax);
    const bill = billingByDay.get(day);
    const description = [formatStatDay(day), day === today && t('activity.today'), amount(day), bill].filter(Boolean).join(' · ');
    cells.push(
      h('button', {
        key: day,
        type: 'button',
        className: 'dshTuv_day',
        'aria-current': today === day ? 'date' : undefined,
        disabled: !byDay.has(day) || !dayInWindow(day, rangeWindow, offsetMinutes),
        'data-level': level,
        'data-billing': Boolean(bill),
        title: description,
        'aria-label': description,
        'aria-pressed': selectedDay === day,
        onClick: () => onSelectDay(selectedDay === day ? null : day),
      },
      h('span', { className: 'dshTuv_dayNumber' }, String(dayOfMonth)),
      h('span', { className: 'dshTuv_dayUsage', 'data-size': short !== usage ? 'full' : undefined }, usage),
      short !== usage && h('span', { className: 'dshTuv_dayUsage', 'data-size': 'short' }, short)),
    );
  }

  const monthButton = delta => {
    const label = t(delta < 0 ? 'activity.prevMonth' : 'activity.nextMonth');
    return h('button', { type: 'button', className: 'dshTuv_range', title: label, 'aria-label': label,
      onClick: () => step(delta) }, h(PanelIcon, { name: 'chevron', rotate: delta < 0 ? 180 : 0 }));
  };
  return h('div', { className: 'dshTuv_calendar' },
    h('div', { className: 'dshTuv_monthNav' },
      monthButton(-1),
      h('select', { className: 'dshTuv_select', 'aria-label': t('activity.months'), value: cursor.month,
        onChange: event => setCursor({ year: cursor.year, month: Number(event.target.value) }) },
        Array.from({ length: 12 }, (_, index) => h('option', { key: index, value: index + 1 }, formatMonthLong(cursor.year, index + 1)))),
      monthButton(1),
      h('button', { type: 'button', className: 'dshTuv_range', onClick: () => setCursor(current),
        disabled: current.year === cursor.year && current.month === cursor.month }, t('activity.today')),
    ),
    h('div', { className: 'dshTuv_monthGrid', role: 'group', 'aria-label': formatMonthLong(cursor.year, cursor.month) },
      WEEKDAY_KEYS.map(key => h('div', { key, className: 'dshTuv_weekday' }, t(key))), cells),
    h('div', { className: 'dshTuv_legend' },
      h('span', null, t('activity.low'), [1, 2, 3, 4].map(level => h('i', { key: level, 'data-level': level })), t('activity.high')),
      hasUnknown && h('span', null, '? ', t('accounting.unknownTokens')),
      billingByDay.size > 0 && h('span', null, h('i', { className: 'dshTuv_billDot' }), t('activity.billed'))),
    h('div', { className: 'dshTuv_monthTotal', 'aria-live': 'polite' },
      h('span', null, t('activity.monthUsage')),
      h('strong', null, monthSummary(byDay, cursor.year, cursor.month, t))),
    selectedDay !== null && h('div', { className: 'dshTuv_dayDetail' },
      h('div', { role: 'status' }, h('strong', null, formatStatDay(selectedDay)), ` · ${amount(selectedDay)}`,
        billingByDay.has(selectedDay) && h('div', null, billingByDay.get(selectedDay))),
      onShowSessions && h('button', { type: 'button', className: 'dshTuv_command', onClick: onShowSessions },
        t('activity.sessions'), h(PanelIcon, { name: 'chevron' })),
      h('button', { type: 'button', className: 'dshTuv_clear', onClick: () => onSelectDay(null) },
        h(PanelIcon, { name: 'clear' }), t('activity.clearDay'))),
  );
}

// 输入为 mergeDayUsage 的升序、唯一日索引。M 在空缺后另起线段，孤点仍单独绘制。
function trendSeries(days, first, last) {
  const points = [];
  let peak;
  for (const entry of days) {
    const value = measuredTotal(entry);
    if (value === undefined || entry.day < first || entry.day > last) continue;
    const point = { day: entry.day, value };
    points.push(point);
    if (!peak || peak.value < value) peak = point;
  }
  const ceiling = Math.max(1, peak?.value ?? 0);
  let path = '';
  points.forEach((point, index) => {
    point.x = last === first ? 50 : (point.day - first) * 100 / (last - first);
    point.y = 100 - point.value * 100 / ceiling;
    const adjacent = points[index - 1]?.day === point.day - 1;
    path += `${adjacent ? 'L' : 'M'}${point.x},${point.y}`;
  });
  return { points, peak, ceiling, path };
}

function TrendChart({ days, t, selectedDay, trendWindow, offsetMinutes }) {
  const [inspected, setInspected] = react.useState(null);
  const first = selectedDay ?? statDayAt(trendWindow.from, offsetMinutes);
  const last = selectedDay ?? statDayAt(trendWindow.to, offsetMinutes);
  const { points, peak, ceiling, path } = trendSeries(days, first, last);
  const period = h('div', { className: 'dshTuv_period' }, first === last ? formatStatDay(first)
    : `${formatStatDay(first)} – ${formatStatDay(last)}`);
  if (!peak) return h(react.Fragment, null, period, h(EmptyState, { title: t(days.length ? 'accounting.unknownTokens' : 'chart.noData') }));
  if (points.length === 1) return h(react.Fragment, null, period,
    h('div', { className: 'dshTuv_single' },
      first !== last && h('span', null, `${t('chart.single')} · ${formatStatDay(peak.day)}`),
      h('strong', null, `${formatInt(peak.value)} Token`)));

  const activeDay = inspected !== null && inspected >= first && inspected <= last ? inspected : peak.day;
  const active = points.find(point => point.day === activeDay);
  const missing = days.some(entry => entry.day === activeDay) ? 'accounting.unknownTokens' : 'activity.emptyDay';
  const report = `${formatStatDay(activeDay)} · ${active ? `${formatInt(active.value)} Token` : t(missing)}`;
  const inspect = event => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width > 0) setInspected(Math.round(first + (last - first) * Math.max(0, Math.min(1, (event.clientX - left) / width))));
  };
  const keyDown = event => {
    const target = { Home: first, End: last, ArrowLeft: activeDay - 1, ArrowRight: activeDay + 1,
      ArrowDown: activeDay - 1, ArrowUp: activeDay + 1 }[event.key];
    if (!Number.isFinite(target)) return;
    event.preventDefault();
    setInspected(Math.max(first, Math.min(last, target)));
  };
  const levels = ceiling > 1 ? [ceiling, Math.round(ceiling / 2), 0] : [ceiling, 0];
  return h('div', { className: 'dshTuv_chart' }, period,
    h('div', { className: 'dshTuv_readout' }, h('span', null, t(activeDay === peak.day ? 'chart.peak' : 'chart.dailyUsage')),
      h('strong', null, report)),
    h('div', { className: 'dshTuv_plot', role: 'slider', tabIndex: 0, 'aria-label': t('chart.dailyUsage'),
      'aria-valuemin': first, 'aria-valuemax': last, 'aria-valuenow': activeDay, 'aria-valuetext': report,
      onPointerDown: inspect, onPointerMove: inspect, onKeyDown: keyDown,
      onPointerLeave: event => { if (event.pointerType === 'mouse' && !event.currentTarget.matches(':focus-visible')) setInspected(null); },
      onBlur: () => setInspected(null) },
      levels.map(value => h('div', { key: value, className: 'dshTuv_guide', style: { top: `${100 - value * 100 / ceiling}%` } },
        h('span', null, formatCompact(value)))),
      h('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': true },
        h('path', { d: path, fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke' })),
      h('span', { className: 'dshTuv_marker', style: { left: `${(activeDay - first) * 100 / (last - first)}%` } }),
      points.map(p => h('i', { key: p.day, className: 'dshTuv_point', 'data-current': p === active,
        style: { left: `${p.x}%`, top: `${p.y}%` } }))),
    h('div', { className: 'dshTuv_ticks' }, [0, .25, .5, .75, 1].map(fraction => h('span', { key: fraction },
      formatStatDay(first + Math.round(fraction * (last - first)), true)))),
  );
}

function ModelRanking({ routes, t }) {
  if (!routes.length) return h(EmptyState, { title: t('chart.noData') });
  const top = routes.slice(0, 8);
  const max = Math.max(1, ...top.map(row => totalOf(row.tokens)));
  return h('ol', { className: 'dshTuv_ranking' }, top.map((row, index) => {
    const total = measuredTotal(row);
    return h('li', { key: routeKey(row) },
      h('span', { className: 'dshTuv_place', 'aria-hidden': true }, index + 1),
      h('div', null, h('bdi', null, row.model || t('bill.unknownModel')),
        h('bdi', { className: 'dshTuv_provider' }, row.provider || t('bill.unknownProvider'))),
      h('strong', { 'aria-label': tokenText(knownTokens(row), t) }, total === undefined ? '—' : formatInt(total)),
      h('div', { className: 'dshTuv_track', 'aria-hidden': true },
        h('div', { style: { width: `${(total ?? 0) * 100 / max}%` } })),
    );
  }));
}
