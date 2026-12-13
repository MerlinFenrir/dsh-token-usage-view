/**
 * 原子组件：面板里反复出现的小部件。
 *
 * 每个组件都自己处理空值与退化情况——面板会在数据尚未到达时渲染，
 * 组件必须能显示占位符而不是抛错。
 */

/* Lucide Static v0.468.0 (ISC) · chevron-right, arrow-down, x,
 * rotate-ccw, sliders-horizontal. Paths combined for inline use.
 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as
 * part of Feather (MIT). All other copyright (c) for Lucide are held by
 * Lucide Contributors 2022.
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
const PANEL_ICONS = {
  chevron: 'm9 18 6-6-6-6',
  arrow: 'M12 5v14 M19 12l-7 7-7-7',
  clear: 'M18 6 6 18 M6 6l12 12',
  reset: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8 M3 3v5h5',
  filters: 'M21 4H14 M10 4H3 M21 12H12 M8 12H3 M21 20H16 M12 20H3 M14 2V6 M8 10V14 M16 18V22',
};

function PanelIcon({ name, rotate = 0 }) {
  return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
  }, h('path', { d: PANEL_ICONS[name], transform: `rotate(${rotate} 12 12)` }));
}

function Kpi({ label, value, exact }) {
  return h('div', { className: 'dshTuv_kpi' },
    h('p', { className: 'dshTuv_kpiLabel' }, label),
    h('p', { className: 'dshTuv_kpiValue' }, value),
    exact && exact !== value && h('div', { className: 'dshTuv_exact' }, exact),
  );
}

function OverviewSection({ area, title, extra, children }) {
  return h('section', { className: `dshTuv_section dshTuv_${area}Section` },
    h('div', { className: 'dshTuv_sectionHead' },
      h('h3', null, title),
      extra,
    ),
    children,
  );
}

/**
 * 时间档位切换。
 * @param props - `{ value, onChange, t }`。
 * @returns 元素。
 */
function RangeSwitch({ value, onChange, t }) {
  return h('div', { className: 'dshTuv_ranges', role: 'group', 'aria-label': t('range.label') },
    HEADER_RANGES.map((range) =>
      h('button', {
        key: range,
        type: 'button',
        className: 'dshTuv_range',
        'aria-pressed': value === range,
        onClick: () => onChange(range),
      }, t(`range.${range}`)),
    ),
  );
}

/**
 * 视图切换。
 * @param props - `{ value, onChange, t }`。
 * @returns 元素。
 */
function ViewSwitch({ value, onChange, t }) {
  return h('div', { className: 'dshTuv_views', role: 'group', 'aria-label': t('panel') },
    VIEWS.map((view) =>
      h('button', {
        key: view,
        type: 'button',
        className: 'dshTuv_range',
        'aria-pressed': value === view,
        onClick: () => onChange(view),
      }, t(`view.${view}`)),
    ),
  );
}

/**
 * 空状态提示。
 * @param props - `{ title, hint }`。
 * @returns 元素。
 */
function EmptyState({ title, hint }) {
  return h('div', { className: 'dshTuv_empty' },
    h('p', null, title),
    hint === undefined ? null : h('p', { className: 'dshTuv_muted' }, hint),
  );
}

/**
 * 来源标签。
 *
 * 显示来源的单位类别（积分/金额/仅 token），而不是猜测厂商名——
 * 数据里只有 provider 键，厂商名会是猜测。
 * @param props - `{ unit, t }`。
 * @returns 元素。
 */
function SourceTag({ unit, t }) {
  const key = sourceLabelKey(unit);
  return h('span', { className: 'dshTuv_sourceTag', title: t(key) }, t(key));
}

/**
 * 计费摘要：把一个单位分桶渲染成一句可读文本。
 *
 * 关键规则：**非实报的金额必须带标记**，用户才能分辨账单与猜测。
 * @param props - `{ bucket, t }`。
 * @returns 元素或 null。
 */
function billingLabel(bucket, t) {
  if (bucket.unit === 'credit') return `${bucket.namespace ?? t('bill.unknownProvider')} ${t('bill.creditLabel')}`;
  if (!isSummable(bucket.unit)) return t('bill.tokenOnly');
  return bucket.unit;
}

function billingAmount(value, bucket, t) {
  return formatAmount(value, bucket.unit, billingLabel(bucket, t));
}

function billingParts(bucket, t) {
  const parts = [];
  if (isSummable(bucket.unit)) {
    for (const kind of ['actual', 'override', 'estimate']) {
      if (!(bucket[`${kind}Count`] > 0)) continue;
      parts.push(t(`bill.${kind}`, { value: billingAmount(bucket[kind], bucket, t) }));
    }
    if (bucket.unallocated > 0) parts.push(t('accounting.unallocated', { value: billingAmount(bucket.unallocated, bucket, t) }));
  }
  if (bucket.pending > 0) parts.push(t('accounting.pendingCount', { label: billingLabel(bucket, t), count: formatInt(bucket.pending) }));
  if (bucket.missing > 0) parts.push(t('bill.missing', { label: billingLabel(bucket, t), count: formatInt(bucket.missing) }));
  return parts;
}

function billingText(bucket, t) {
  return billingParts(bucket, t).join(' · ');
}

function ChargeLines({ bucket, t }) {
  const parts = billingParts(bucket, t);
  return h('span', { className: 'dshTuv_charges' }, parts.length
    ? parts.map((text, index) => h('span', { key: index }, text))
    : t('accounting.unknownCharge'));
}

function billSummary(rows, t) {
  return bucketBilling(rows).map(bucket => billingText(bucket, t)).filter(Boolean).join(' · ');
}

function BillingSummary({ bucket, t }) {
  return h('span', null, billingText(bucket, t) || t('accounting.unknownCharge'));
}

/**
 * 一组计费分桶的合计行。
 *
 * 每个单位一行：积分与金额永不相加，因此这里不产出单一合计。
 * @param props - `{ buckets, t }`。
 * @returns 元素。
 */
function BillingTotals({ buckets, t, multiline = false }) {
  if (buckets === undefined || buckets.length === 0) {
    return h('p', { className: 'dshTuv_billNote' }, t('bill.empty'));
  }
  return h('ul', { className: 'dshTuv_billRows' },
    buckets.map((bucket) =>
      h('li', { key: bucket.key ?? billingBucketKey(bucket), className: 'dshTuv_billLine' },
        h('bdi', null, billingLabel(bucket, t)),
        h(multiline ? ChargeLines : BillingSummary, { bucket, t }),
      ),
    ),
  );
}
