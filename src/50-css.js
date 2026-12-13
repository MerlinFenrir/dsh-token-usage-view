/** 面板跟随宿主主题。共享详情样式的面板专用调整限定在根节点下。 */
const STYLESHEET = `
.dshTuv_root{container:tuv / inline-size;height:100%;min-height:0;min-width:0;overflow:auto;scrollbar-gutter:stable;
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5;letter-spacing:0;
  --dsh-tuv-hairline:1px;--dsh-tuv-fs-sm:14px;--dsh-tuv-fs-xs:13px;--dsh-tuv-fs-2xs:12px;
  --tuv-rule:1px solid var(--dsw-alias-border-l2);--tuv-faint:var(--dsw-alias-label-secondary);
  --tuv-accent:var(--dsw-alias-link,var(--dsw-alias-brand-primary));
  --tuv-ink:color-mix(in srgb,var(--tuv-accent) 70%,var(--dsw-alias-label-primary));
  --tuv-tint:color-mix(in srgb,var(--tuv-accent) 11%,var(--dsw-alias-bg-base))}
.dshTuv_root,.dshTuv_root *{box-sizing:border-box}
.dshTuv_root :is(button,input,select){font-family:inherit;letter-spacing:0;max-width:100%;min-width:0}
.dshTuv_root :is(button,select,summary){cursor:pointer}
.dshTuv_root :is(button:disabled,select:disabled){opacity:.48;cursor:default}
.dshTuv_root :is(button,select,input,summary,[role=slider]):focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:1px;z-index:1}
.dshTuv_root button svg{flex:none;vertical-align:middle}
.dshTuv_frame{max-width:2160px;margin-inline:auto;padding:10px 20px 32px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.dshTuv_header,.dshTuv_views,.dshTuv_ranges,.dshTuv_filters,.dshTuv_selection,.dshTuv_usedOnly,.dshTuv_sectionHead{
  display:flex;align-items:center;flex-wrap:wrap;min-width:0;gap:8px}
.dshTuv_header{gap:6px 24px;padding-block:0 8px;border-bottom:var(--tuv-rule)}
.dshTuv_title{font-size:18px;font-weight:600;margin:0}
.dshTuv_views{gap:4px}
.dshTuv_ranges{gap:2px;padding:2px;border-radius:8px;background:var(--dsw-alias-bg-layer-2)}
.dshTuv_header>.dshTuv_ranges{margin-inline-start:auto}
.dshTuv_range{padding:4px 10px;border-radius:6px;border:none;background:transparent;color:var(--dsw-alias-label-secondary);
  font-size:var(--dsh-tuv-fs-sm);cursor:pointer;transition:background ${MOTION.stagger} ${MOTION.ease}}
.dshTuv_range:hover{background:var(--dsw-alias-bg-layer-2)}
.dshTuv_range[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}

.dshTuv_root :is(.dshTuv_range,.dshTuv_clear,.dshTuv_filterToggle,.dshTuv_command){
  display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:min(44px,100%);
  padding:6px 12px;border:none;border-radius:6px;background:transparent;color:var(--tuv-faint);font-size:14px;white-space:normal;overflow-wrap:anywhere}
.dshTuv_root :is(.dshTuv_range,.dshTuv_clear,.dshTuv_filterToggle):enabled:hover{background:var(--tuv-tint);color:var(--tuv-ink)}
.dshTuv_root .dshTuv_range[aria-pressed=true]{background:var(--tuv-tint);color:var(--tuv-ink);font-weight:600;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--tuv-accent) 42%,transparent)}
.dshTuv_views .dshTuv_range{border-radius:0}
.dshTuv_views .dshTuv_range[aria-pressed=true]{background:transparent;box-shadow:inset 0 -2px var(--tuv-accent)}
.dshTuv_root .dshTuv_filterToggle{display:none}
.dshTuv_root .dshTuv_command,.dshTuv_root .dshTuv_filterToggle[aria-expanded=true]{background:var(--tuv-tint);color:var(--tuv-ink);font-weight:600}
.dshTuv_root .dshTuv_command:hover{box-shadow:inset 0 0 0 1px var(--tuv-accent)}
.dshTuv_filters{padding-block:10px;gap:8px 12px}
.dshTuv_select,.dshTuv_input{min-height:44px;padding:7px 10px;border-radius:6px;border:var(--tuv-rule);text-overflow:ellipsis;
  background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:14px}
.dshTuv_filters .dshTuv_select{flex:1 1 150px;width:0;max-width:290px}
.dshTuv_filters .dshTuv_input{flex:2 1 180px;width:0;max-width:420px}
.dshTuv_usedOnly{min-height:44px;cursor:pointer}
.dshTuv_usedOnly input{width:17px;height:17px;accent-color:var(--tuv-accent);margin:0}
.dshTuv_filters .dshTuv_clear{margin-inline-start:auto}
.dshTuv_selection{gap:4px 12px;padding-inline:10px;background:var(--tuv-tint);border-inline-start:3px solid var(--tuv-accent)}
.dshTuv_frame>.dshTuv_billNote{margin:0 0 10px;color:var(--tuv-faint);font-size:13px}
.dshTuv_kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding-block:16px;row-gap:14px;
  border-block:var(--tuv-rule);background:var(--dsw-alias-bg-layer-1)}
.dshTuv_kpi{min-width:0;padding-inline:20px;border-inline-start:var(--tuv-rule)}
.dshTuv_kpi:first-child{border:0}
.dshTuv_kpiLabel{margin:0 0 4px;color:var(--tuv-faint);font-size:13px}
.dshTuv_kpiValue{margin:0;font-size:26px;line-height:1.25;font-weight:600}
.dshTuv_exact{font-size:13px;color:var(--tuv-faint);margin-top:2px}
.dshTuv_kpi:first-child .dshTuv_kpiValue{color:var(--tuv-accent)}
.dshTuv_overview{display:grid;grid-template-columns:minmax(0,1fr);gap:14px 28px;padding-top:10px;align-items:start}
.dshTuv_section{min-width:0;container:section / inline-size}
.dshTuv_sectionHead{min-height:48px;justify-content:space-between;margin-bottom:10px;gap:6px}
.dshTuv_sectionHead h3{margin:0;font-size:16px;font-weight:600}
.dshTuv_sectionHead>span{font-size:13px;color:var(--tuv-faint)}
.dshTuv_section+.dshTuv_section{border-top:var(--tuv-rule);padding-top:8px}
@container tuv (min-width:800px){
  .dshTuv_overview{grid-template-columns:repeat(2,minmax(0,1fr))}
  .dshTuv_trendSection,.dshTuv_activitySection,.dshTuv_overview[data-bills=false] .dshTuv_modelsSection{grid-column:1/-1}
}
@container tuv (min-width:1000px){
  .dshTuv_overview{grid-template-columns:minmax(0,1.08fr) minmax(0,.92fr);column-gap:32px}
  .dshTuv_overview .dshTuv_activitySection{grid-area:1/1;border:0;padding:0}
  .dshTuv_overview .dshTuv_trendSection{grid-area:1/2;border:0;padding:0}
}
@container tuv (min-width:1600px){
  .dshTuv_frame{padding:16px 32px 40px}
  .dshTuv_kpi{padding-inline:28px}
  .dshTuv_kpiValue{font-size:30px}
  .dshTuv_overview{grid-template-columns:minmax(0,1.32fr) minmax(0,1.14fr) minmax(0,1fr);column-gap:40px}
  .dshTuv_overview .dshTuv_activitySection{grid-row:1/3}
  .dshTuv_overview .dshTuv_modelsSection,.dshTuv_overview[data-bills=false] .dshTuv_modelsSection{grid-area:1/3/3/4;border:0;padding:0}
  .dshTuv_billingSection{grid-area:2/2}
  .dshTuv_overview[data-bills=false] .dshTuv_trendSection{grid-row:1/3}
}
@container tuv (width < 800px){
  .dshTuv_frame{padding-inline:16px}
  .dshTuv_filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  .dshTuv_filters :is(.dshTuv_input,.dshTuv_select){width:100%;max-width:none}
  .dshTuv_input{grid-column:1/-1}
  .dshTuv_header{column-gap:10px}
}
@container tuv (width < 720px){
  .dshTuv_kpis{grid-template-columns:repeat(2,minmax(0,1fr));padding-block:12px}
  .dshTuv_kpi{padding-inline:12px}
  .dshTuv_kpi:nth-child(odd){border:0}
  .dshTuv_kpiValue{font-size:24px}
}
@container tuv (width < 600px){
  .dshTuv_frame{padding:6px 12px 24px}
  .dshTuv_header{display:grid;grid-template-columns:auto minmax(0,1fr) auto;margin-bottom:8px;gap:4px}
  .dshTuv_header>.dshTuv_views{grid-column:2/-1;justify-self:end;justify-content:flex-end}
  .dshTuv_header>.dshTuv_ranges{grid-column:1/3;justify-self:start;margin:0}
  .dshTuv_root .dshTuv_filterToggle{display:inline-flex}
  .dshTuv_filters[data-open=false]{display:none}
  .dshTuv_filters{padding-top:0}
  .dshTuv_root :is(.dshTuv_range,.dshTuv_filterToggle,.dshTuv_clear){padding-inline:8px}
  .dshTuv_root :is(.dshTuv_select,.dshTuv_input){font-size:16px}
  .dshTuv_sectionHead{margin-bottom:6px}
  .dshTuv_overview{padding-top:8px}
}
@container tuv (width < 360px){
  .dshTuv_frame{padding-inline:8px}
  .dshTuv_root .dshTuv_header :is(.dshTuv_range,.dshTuv_filterToggle){padding-inline:5px;font-size:13px}
  .dshTuv_title{font-size:16px}
}

.dshTuv_monthNav,.dshTuv_monthTotal,.dshTuv_legend,.dshTuv_dayDetail,.dshTuv_readout{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dshTuv_monthNav{gap:2px;margin-bottom:6px}
.dshTuv_monthNav .dshTuv_select{flex:1 1 100px;max-width:210px;text-align:center;font-weight:600;background:transparent;border-color:transparent;padding-inline:4px}
.dshTuv_monthNav .dshTuv_select:hover{border:var(--tuv-rule)}
.dshTuv_monthNav .dshTuv_range:last-child{margin-inline-start:auto}
.dshTuv_monthGrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;text-align:center}
.dshTuv_weekday,.dshTuv_legend,.dshTuv_period,.dshTuv_provider{font-size:13px;color:var(--tuv-faint)}
.dshTuv_weekday{padding-block:4px}
.dshTuv_day{position:relative;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;align-content:center;gap:5px;
  min-height:64px;border:0;border-radius:8px;padding:6px 0;font-size:14px;line-height:1.2;font-variant-numeric:tabular-nums;
  color:inherit;background:var(--dsw-alias-bg-layer-2)}
.dshTuv_dayUsage{font-size:14px;min-height:1.2em;font-weight:600;white-space:nowrap}
.dshTuv_dayUsage[data-size=short]{display:none}
.dshTuv_day:is([data-level='0'],[data-level='1']) .dshTuv_dayUsage{color:var(--tuv-ink)}
.dshTuv_day[data-empty]{background:none}
.dshTuv_calendar [data-level='1']{--heat:12%}
.dshTuv_calendar [data-level='2']{--heat:24%}
.dshTuv_calendar [data-level='3']{--heat:36%}
.dshTuv_calendar [data-level='4']{--heat:48%}
.dshTuv_calendar [data-level]:not([data-level='0']){background:color-mix(in srgb,var(--tuv-accent) var(--heat),var(--dsw-alias-bg-base))}
.dshTuv_day[aria-current=date] .dshTuv_dayNumber{font-weight:700;text-decoration:underline;text-underline-offset:2px}
.dshTuv_day[data-billing=true]::after{content:'';position:absolute;top:5px;inset-inline-end:5px;width:5px;height:5px;border-radius:50%;background:currentColor}
.dshTuv_day:enabled:hover{box-shadow:inset 0 0 0 1px var(--tuv-accent)}
.dshTuv_calendar .dshTuv_day[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--tuv-ink);font-weight:700}
@container section (min-width:680px){
  .dshTuv_day{min-height:70px;font-size:15px}
  .dshTuv_dayUsage{font-size:16px}
}
@container section (width < 500px){
  .dshTuv_day{min-height:54px;border-radius:6px;gap:4px}
  .dshTuv_dayUsage{font-size:12px}
  .dshTuv_monthGrid{gap:3px}
}
@container section (width < 360px){
  .dshTuv_dayUsage[data-size=full]{display:none}
  .dshTuv_dayUsage[data-size=short]{display:block}
  .dshTuv_monthGrid{gap:3px 2px}
  .dshTuv_day[data-billing=true]::after{width:4px;height:4px;inset-inline-end:3px;top:4px}
}
.dshTuv_legend,.dshTuv_monthTotal,.dshTuv_readout{justify-content:space-between}
.dshTuv_legend{margin-block:10px 8px;gap:6px 12px}
.dshTuv_legend span{display:flex;align-items:center;gap:4px}
.dshTuv_legend i{width:14px;height:12px;border-radius:3px}
.dshTuv_legend .dshTuv_billDot{width:5px;height:5px;border-radius:50%;background:currentColor}
.dshTuv_monthTotal{padding-block:8px;border-top:var(--tuv-rule)}
.dshTuv_dayDetail{padding-top:8px;border-top:var(--tuv-rule)}
.dshTuv_dayDetail>div{width:100%}
.dshTuv_dayDetail>div>div{color:var(--tuv-faint);margin-top:4px;font-size:13px}
.dshTuv_single{display:grid;gap:6px;margin-top:16px;border-inline-start:3px solid var(--tuv-accent);padding:8px 14px;background:var(--tuv-tint)}
.dshTuv_single strong{font-size:20px}
.dshTuv_readout{margin-top:6px}
.dshTuv_readout>span,.dshTuv_monthTotal>span{color:var(--tuv-faint)}
.dshTuv_chart{--axis:64px;--end:18px}
.dshTuv_plot{position:relative;height:196px;margin:26px var(--end) 14px var(--axis);touch-action:pan-y pinch-zoom;cursor:crosshair;color:var(--tuv-accent)}
.dshTuv_plot svg{position:absolute;width:100%;height:100%;inset:0;overflow:visible}
.dshTuv_guide{position:absolute;width:100%;height:1px;background:var(--dsw-alias-border-l2)}
.dshTuv_guide>span{position:absolute;right:calc(100% + 8px);width:calc(var(--axis) - 8px);transform:translateY(-50%);text-align:right;font-size:12px;color:var(--tuv-faint)}
.dshTuv_marker{position:absolute;height:100%;border-left:1px dashed var(--tuv-faint)}
.dshTuv_point{position:absolute;border-radius:50%;background:currentColor;width:6px;height:6px;transform:translate(-50%,-50%)}
.dshTuv_point[data-current=true]{z-index:1;width:12px;height:12px;border:2px solid var(--dsw-alias-bg-base);box-shadow:0 0 0 1px currentColor}
.dshTuv_ticks{display:flex;justify-content:space-between;margin:0 var(--end) 12px var(--axis);color:var(--tuv-faint);font-size:12px}
.dshTuv_ticks span{width:0;display:flex;justify-content:center;white-space:nowrap}
.dshTuv_ranking{list-style:none;display:grid;gap:14px 32px;margin:0;padding:0}
.dshTuv_ranking li{display:grid;grid-template-columns:20px minmax(0,1fr) fit-content(46%);gap:5px 8px;align-items:baseline}
.dshTuv_ranking strong{text-align:right}
.dshTuv_provider{display:block}
.dshTuv_place{color:var(--tuv-faint);font-size:13px}
.dshTuv_track{grid-column:2/-1;background:var(--dsw-alias-bg-layer-2)}
.dshTuv_track,.dshTuv_track>div{height:5px;border-radius:3px}
.dshTuv_track>div{background:var(--tuv-accent)}
.dshTuv_charges,.dshTuv_charges>span{display:block;overflow-wrap:anywhere}
.dshTuv_billingSection .dshTuv_billLine{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);font-size:14px;padding:8px 0}
.dshTuv_billingSection .dshTuv_billLine+.dshTuv_billLine{border-top:var(--tuv-rule)}
.dshTuv_billingSection .dshTuv_billLine bdi{color:var(--tuv-faint)}
.dshTuv_billingSection .dshTuv_charges{text-align:right}
@container section (min-width:800px){
  .dshTuv_ranking{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container section (width < 420px){
  .dshTuv_ticks span:nth-child(even){display:none}
  .dshTuv_readout{display:grid;justify-content:start;gap:2px}
  .dshTuv_plot{height:156px}
  .dshTuv_billingSection .dshTuv_billLine{display:block}
  .dshTuv_billingSection .dshTuv_charges{text-align:start;margin-top:4px}
}
@container tuv (min-width:1000px) and (width < 1600px){
  .dshTuv_plot{height:264px}
}
@container tuv (min-width:1600px){
  .dshTuv_overview[data-bills=false] .dshTuv_plot{height:300px}
}

.dshTuv_table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:var(--dsh-tuv-fs-sm)}
.dshTuv_th,.dshTuv_td{padding:8px 10px;white-space:normal;overflow-wrap:anywhere;border-bottom:var(--dsh-tuv-hairline) solid var(--dsw-alias-border-l2)}
.dshTuv_th{text-align:left;font-weight:600;font-size:var(--dsh-tuv-fs-xs);color:var(--dsw-alias-label-secondary);position:relative}
.dshTuv_th[data-numeric="true"]{text-align:right}
.dshTuv_th button{background:none;border:none;color:inherit;font:inherit;cursor:pointer;padding:0;min-height:44px;min-width:min(44px,100%);max-width:100%;white-space:normal;overflow-wrap:anywhere}
.dshTuv_td{vertical-align:top}
.dshTuv_td[data-numeric="true"]{text-align:right;font-variant-numeric:tabular-nums}
.dshTuv_row:hover{background:var(--dsw-alias-bg-layer-2)}
.dshTuv_row[data-expanded=true]{background:var(--tuv-tint)}
.dshTuv_row .dshTuv_td{vertical-align:middle}
.dshTuv_session{display:flex;align-items:center;flex-wrap:wrap;gap:2px 6px;min-width:0}
.dshTuv_sessionTitle{display:flex;align-items:center;gap:6px;min-height:44px;flex:1 1 110px;white-space:normal;overflow-wrap:anywhere}
.dshTuv_sessionTitle bdi{min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.dshTuv_sessionTitle[aria-expanded=true] bdi{display:block}
.dshTuv_summaryMeta,.dshTuv_sort,.dshTuv_sort label{display:flex;align-items:center;justify-content:space-between;gap:6px 10px;flex-wrap:wrap}
.dshTuv_summaryMeta{font-size:13px;color:var(--tuv-faint);margin-block:4px;align-items:baseline}
.dshTuv_summaryMeta>*{min-width:0;max-width:100%}
.dshTuv_summaryMeta strong,.dshTuv_summaryMeta .dshTuv_cellCost{color:var(--dsw-alias-label-primary);font-size:14px}
.dshTuv_sortCaption{padding:6px 0;border-block:var(--tuv-rule);text-align:start}
.dshTuv_sort label{flex:auto;justify-content:flex-start}
.dshTuv_sort .dshTuv_select{flex:1 1 90px;max-width:min(180px,100%)}
.dshTuv_sourceTag{display:inline-block;box-sizing:border-box;max-width:100%;padding:1px 6px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);
  font-size:var(--dsh-tuv-fs-2xs);color:var(--dsw-alias-label-secondary);white-space:normal;overflow-wrap:anywhere}
@container (width < 720px){
  .dshTuv_th,.dshTuv_td{padding-inline:6px}
}

.dshTuv_empty{padding:32px 16px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:var(--dsh-tuv-fs-sm)}
.dshTuv_muted{color:var(--dsw-alias-label-secondary)}

.dshTuv_billSection{margin-top:12px;padding-top:10px;border-top:var(--dsh-tuv-hairline) solid var(--dsw-alias-border-l2)}
.dshTuv_billHeading{font-size:var(--dsh-tuv-fs-xs);color:var(--dsw-alias-label-secondary);margin:0 0 6px}
.dshTuv_billTotal{margin:0 0 6px;font-weight:600;font-variant-numeric:tabular-nums}
.dshTuv_billRows{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.dshTuv_billLine{display:flex;justify-content:space-between;gap:10px;font-size:var(--dsh-tuv-fs-xs)}
.dshTuv_billNote{margin:6px 0 0;font-size:var(--dsh-tuv-fs-2xs);color:var(--dsw-alias-label-secondary)}
.dshTuv_billTurn{font-variant-numeric:tabular-nums;font-size:var(--dsh-tuv-fs-2xs);color:var(--dsw-alias-label-secondary)}
.dshTuv_billKind{font-size:var(--dsh-tuv-fs-2xs);color:var(--dsw-alias-label-secondary);margin-left:4px}

.dshTuv_sessionTitle{border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:2px 0;max-width:100%;min-width:0}
.dshTuv_sessionTitle:hover{text-decoration:underline}
.dshTuv_root .dshTuv_turnToggle,.dshTuv_root .dshTuv_observation summary{min-height:44px;padding-block:10px}
.dshTuv_root .dshTuv_record{border-radius:0;border:0;border-bottom:var(--tuv-rule);padding:2px 0}
.dshTuv_sourceTag{margin:1px 2px}
.dshTuv_cellCost{white-space:normal;overflow-wrap:anywhere}
.dshTuv_expandedCell{padding:10px 16px;border-bottom:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}
.dshTuv_sessionDetails{min-width:0;overflow-wrap:anywhere;text-align:left}
.dshTuv_sessionDetails .dshTuv_billLine>*{min-width:0}
.dshTuv_sessionDetails .dshTuv_range,.dshTuv_sessionDetails .dshTuv_turnToggle{max-width:100%;white-space:normal;overflow-wrap:anywhere}
.dshTuv_sessionDetails .dshTuv_turnToggle>*{min-width:0}
.dshTuv_sessionDetails .dshTuv_tabs{display:flex;flex-wrap:wrap;gap:4px}
@container (width < 600px){
  .dshTuv_td{padding:6px 0 10px}
  .dshTuv_sessionTitle{font-weight:600}
  .dshTuv_summaryMeta .dshTuv_cellCost{text-align:start}
  .dshTuv_expandedCell{padding-inline:8px}
  .dshTuv_sessionDetails .dshTuv_billLine,.dshTuv_sessionDetails .dshTuv_turnToggle{flex-direction:column;gap:2px}
  .dshTuv_sessionDetails .dshTuv_turnToggle span{text-align:left}
}
.dshTuv_pageControls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0}
.dshTuv_range:disabled{opacity:.45;cursor:default}
.dshTuv_records{list-style:none;margin:6px 0;padding:0;display:flex;flex-direction:column;gap:5px}
.dshTuv_record{padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;overflow-wrap:anywhere}
.dshTuv_recordPage{min-width:0;margin:10px 0}
.dshTuv_recordPage h4,.dshTuv_children h4{margin:5px 0;font-size:12px;font-weight:600}
.dshTuv_turnToggle{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;width:100%;text-align:left;background:none;color:inherit;border:0;padding:2px 0;font:inherit;cursor:pointer}
.dshTuv_turnToggle span{text-align:right}
.dshTuv_turnDetails{padding-top:10px}
.dshTuv_fact{display:flex;flex-direction:column;gap:4px}
.dshTuv_factTokens{font-variant-numeric:tabular-nums}
.dshTuv_observation{margin:8px 0;color:var(--dsw-alias-label-secondary)}
.dshTuv_observation summary{cursor:pointer}
.dshTuv_chatDetails,.dshTuv_tokenDialog{--dsh-tuv-fs-xs:12px;--dsh-tuv-fs-2xs:11px;--dsh-tuv-fs-sm:13px;--dsh-tuv-hairline:1px;color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.5}
.dshTuv_chatDetails{max-height:min(420px,60vh);overflow:auto;min-width:0}
.dshTuv_tokenAnchor{display:inline-flex;align-items:center;min-width:0;max-width:100%;vertical-align:middle}
.dshTuv_tokenPill{font:inherit;color:var(--dsw-alias-label-secondary);border:0;background:transparent;border-radius:4px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;padding:2px 4px}
.dshTuv_tokenPill:hover,.dshTuv_tokenPill[aria-expanded=true]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dshTuv_tokenDialog{position:fixed;z-index:10000;box-sizing:border-box;width:min(460px,calc(100vw - 24px));max-height:min(540px,70vh);overflow:auto;padding:12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);box-shadow:0 6px 28px color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent);bottom:12px;right:12px;overflow-wrap:anywhere;text-align:left}
@supports (position-area:top right){.dshTuv_tokenDialog{inset:auto;position-area:top span-left;position-try-fallbacks:flip-block,flip-inline,flip-block flip-inline;margin:6px}}
.dshTuv_dialogHead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.dshTuv_stockTurnMarker:empty{display:none}

@media (prefers-reduced-motion:reduce){
  .dshTuv_day,.dshTuv_range{transition:none}
}
`;

/**
 * 注入样式。
 * @returns 清理函数。
 */
function installStyles() {
  const element = document.createElement('style');
  element.setAttribute('data-dsh-tuv', '');
  element.textContent = STYLESHEET;
  document.head.appendChild(element);
  return () => element.remove();
}
