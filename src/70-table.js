/**
 * 会话明细表。
 *
 * 列可排序、可按视图配置隐藏。窄面板优先保留会话、总量和费用，
 * 表格及展开的明细共用面板宽度，避免产生横向滚动条。
 */

// 只在跨档时触发 React 渲染，其余尺寸变化由 CSS 容器查询处理。
const WIDE_PANEL = 1000;
const TABLE_PANEL = 600;
function panelBand(width) {
  return width >= WIDE_PANEL ? WIDE_PANEL : width >= TABLE_PANEL ? TABLE_PANEL : 0;
}

/**
 * 判断列是否在当前视口宽度下隐藏。
 * @param column - 列定义。
 * @param width - 容器宽度。
 * @returns 隐藏时为真。
 */
function columnHidden(column, width) {
  if (width < TABLE_PANEL) return column.key !== 'session';
  return column.hideBelow === true && width < WIDE_PANEL;
}

/**
 * 计算要渲染的列。
 * @param filters - 筛选（读取 `showBuckets`）。
 * @param width - 容器宽度。
 * @returns 列定义数组。
 */
function visibleColumns(filters, width) {
  return COLUMNS.filter((column) => {
    if (columnHidden(column, width)) return false;
    if (!filters.showBuckets && BUCKET_COLUMN_KEYS.has(column.key)) return false;
    return true;
  });
}

/**
 * 单元格内容。
 * @param props - `{ column, row, total, t }`。
 * @returns 元素或文本。
 */
function Cell({ column, row, total, t, expanded, toggle, buckets }) {
  if (column.key === 'session') {
    return h('div', { className: 'dshTuv_session' },
      h('button', { type: 'button', className: 'dshTuv_sessionTitle', 'aria-expanded': expanded, onClick: toggle, title: `${t('accounting.sessionDetails')} · ${row.title || row.id}` },
        h(PanelIcon, { name: 'chevron', rotate: expanded ? 90 : 0 }), h('bdi', null, row.title || row.id)),
      row.depth > 0 && h('span', { className: 'dshTuv_sourceTag' }, t('session.child')),
      row.archived && h('span', { className: 'dshTuv_sourceTag' }, t('session.archived')),
    );
  }
  const tokens = knownTokens(row);
  if (column.key === 'total') return tokens ? formatCompact(totalOf(tokens)) : '—';
  if (column.key === 'source') {
    if (!buckets.length) return h('span', { className: 'dshTuv_muted' }, '—');
    return h('span', null, buckets.map(bucket => bucket.unit === 'credit'
      ? h('span', { key: bucket.key, className: 'dshTuv_sourceTag' }, billingLabel(bucket, t))
      : h(SourceTag, { key: bucket.key, unit: bucket.unit, t })));
  }
  if (column.key === 'cost') {
    return buckets.length ? h('span', { className: 'dshTuv_cellCost' }, buckets.map(bucket => h(ChargeLines, { key: bucket.key, bucket, t })))
      : h('span', { className: 'dshTuv_muted' }, '—');
  }
  if (column.key === 'updated') return formatTime(row.updatedAt);
  if (column.key === 'share') {
    if (!tokens || !(total > 0)) return '—';
    const share = (totalOf(tokens) / total) * 100;
    return `${share < 1 && share > 0 ? share.toFixed(1) : Math.round(share)}%`;
  }
  const field = { input: 'uncachedInputTokens', cacheRead: 'cacheReadTokens', cacheWrite: 'cacheWriteTokens', output: 'outputTokens' }[column.key];
  return field && tokens ? formatCompact(tokens[field]) : '—';
}

function SessionSummary({ row, t, buckets, expanded, toggle }) {
  const value = measuredTotal(row);
  return h('div', { className: 'dshTuv_summary' },
    h(Cell, { column: { key: 'session' }, row, t, expanded, toggle }),
    h('div', { className: 'dshTuv_summaryMeta' },
      h('strong', null, value === undefined ? t('accounting.unknownTokens') : `${formatInt(value)} Token`),
      h('span', null, formatTime(row.updatedAt))),
    h('div', { className: 'dshTuv_summaryMeta' },
      h(Cell, { column: { key: 'source' }, row, buckets, t }),
      h(Cell, { column: { key: 'cost' }, row, buckets, t })),
  );
}

function SessionSort({ filters, onSort, t }) {
  const direction = t(filters.sortDesc ? 'sort.desc' : 'sort.asc');
  return h('caption', { className: 'dshTuv_sortCaption' },
    h('div', { className: 'dshTuv_sort' },
      h('label', null, t('sort.label'),
        h('select', { className: 'dshTuv_select', value: filters.sortKey, onChange: e => onSort(e.target.value) },
          COLUMNS.filter(c => c.sortKey).map(c => h('option', { key: c.key, value: c.sortKey }, t(c.labelKey))))),
      h('button', { type: 'button', className: 'dshTuv_range', onClick: () => onSort(filters.sortKey),
        title: t(filters.sortDesc ? 'sort.asc' : 'sort.desc') },
        h(PanelIcon, { name: 'arrow', rotate: filters.sortDesc ? 0 : 180 }), direction),
    ),
  );
}

/**
 * 会话明细表。
 * @param props - `{ rows, filters, onSort, t, width }`。
 * @returns 元素。
 */
function SessionTable({ rows, filters, onSort, t, width, sessionService, sessionList, accountingClient, openSession }) {
  const columns = visibleColumns(filters, width);
  // 费用包含多个独立的计费单位和状态，分给它更多空间。按可见列归一化，
  // 列宽之和始终为 100%，不受计费文本的最小内容宽度影响。
  const columnWeights = columns.map(column => column.key === 'cost' ? 220 : COLUMN_DEFAULT_WIDTHS[column.key]);
  const widthTotal = columnWeights.reduce((sum, value) => sum + value, 0);
  const total = rows.reduce((sum, row) => sum + totalOf(row.usage), 0);
  const [expandedId, setExpandedId] = react.useState(undefined);

  if (rows.length === 0) {
    return h(EmptyState, { title: t('empty.sessions'), hint: t('empty.hint') });
  }

  const compact = columns.length === 1;
  const needsSort = compact || !columns.some(c => c.sortKey === filters.sortKey);
  return h('table', { className: 'dshTuv_table', 'aria-label': t('view.sessions') },
    needsSort && h(SessionSort, { filters, onSort, t }),
    h('colgroup', null, columns.map((column, index) => h('col', {
      key: column.key, style: { width: `${100 * columnWeights[index] / widthTotal}%` },
    }))),
    !compact && h('thead', null,
      h('tr', null,
        columns.map((column) => {
          const numeric = column.key !== 'session' && column.key !== 'source' && column.key !== 'updated';
          const sortable = column.sortKey !== undefined;
          const active = sortable && filters.sortKey === column.sortKey;
          return h('th', {
            key: column.key,
            className: 'dshTuv_th',
            'data-numeric': numeric,
            scope: 'col',
            'aria-sort': active ? (filters.sortDesc ? 'descending' : 'ascending') : 'none',
          }, sortable
            ? h('button', {
                type: 'button',
                onClick: () => onSort(column.sortKey),
                title: t(column.labelKey),
              }, t(column.labelKey), active && h(PanelIcon, { name: 'arrow', rotate: filters.sortDesc ? 0 : 180 }))
            : t(column.labelKey));
        }),
      ),
    ),
    h('tbody', null,
      rows.map(row => {
        const expanded = expandedId === row.id;
        const toggle = () => setExpandedId(value => value === row.id ? undefined : row.id);
        const buckets = bucketBilling(row.billing?.total);
        return h(react.Fragment, { key: row.id },
          h('tr', { className: 'dshTuv_row', 'data-expanded': expanded },
            columns.map(column => {
              const numeric = column.key !== 'session' && column.key !== 'source' && column.key !== 'updated';
              return h('td', { key: column.key, className: 'dshTuv_td', 'data-numeric': numeric },
                h(compact ? SessionSummary : Cell, { column, row, total, t, expanded, toggle, buckets }));
            })),
          expanded && h('tr', null, h('td', { className: 'dshTuv_expandedCell', colSpan: columns.length },
            h(SessionTableDetails, { row, sessionService, sessionList, openSession, accountingClient, t }))));
      }),
    ),
  );
}
