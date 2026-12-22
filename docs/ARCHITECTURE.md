# 架构

适用于 `dsh-token-usage-view 0.2.6`。

## Host 与 Client

Host 在 DSH 进程内通过可选的 `sessionProjections` 服务注册六个独立统计单元。客户端通过原生会话读取模型取得结果，可选读取 Buddy Switch 账本。路由显示名通过可选的 LLM 注册表刷新，默认间隔 5 分钟。统计、显示名与 RPC 均由各自作用域管理生命周期。

```text
Host
  lib/index.js
  lib/projections/requests.js   物理请求折叠与事件切点
  lib/projections/usage.js      三个自有用量统计单元
  lib/projections/billing.js    计费统计
  lib/projections/turns.js      逻辑轮次及物理请求明细
  lib/projections/names.js      路由显示名
  lib/projections/backfill.js   当前格式冷会话的统计缓存回填
  lib/pricing/                 单位、单价与参考价目表
Client
  src/*.js                     按序拼接的模块片段
  lib/client.js                生成的浏览器产物
```

目录名和代码标识符沿用英文，中文统一使用「统计」。Host 与 Client 各自拥有少量来源规则，由两侧测试保证一致性。

## 六个独立统计单元

| 注册键 | 粒度 | 保留与读取 |
|---|---|---|
| `tokenUsageViewByRoute` | 自有消耗按 provider / model 累计 | 全部可读事件 |
| `tokenUsageViewByDay` | 自有消耗按日累计 | `retentionDays` |
| `tokenUsageViewByRouteByDay` | 自有消耗按日 × 路由累计 | `retentionDays` |
| `tokenUsageViewBilling` | 自有、按日及逻辑轮次计费 | 日维度裁剪，保留总量 |
| `tokenUsageViewTurns` | 逻辑轮次、请求用途及物理结算明细 | 详细读取，最多保留 200 个请求 |
| `tokenUsageViewCut` | 所有已读取事件的最大序号 | 初始 `-1`，inclusive 水位 |

新统计键归本插件独立注册。旧数据兼容键为 `tokenUsageByRoute`、`tokenUsageByDay`、`tokenUsageByRouteByDay`、`tokenBilling`、`tokenUsageTurns`。存在任一非空独立统计键时，客户端选择独立数据族。仅在独立键尚未出现时读取整组旧数据，防止重放期间混入不同折叠语义的计数。

### 物理请求折叠

三个用量单元、计费及轮次明细共用物理请求事件推进规则。`assistant/attempt` 可提供独立失败尝试的结算。`llm/retry-started` 划开独立物理尝试的边界。对应同一次调用的结算修正先扣减 previous 再加入新样本。`assistant/message`、压缩摘要及已接受且可确认来源的标题均可提供结算证据。工具调用后的继续请求属于同一逻辑轮次内的独立物理请求。

标题发起与接受依据 provider、路由及有序消息序号的指纹关联。待匹配标题记录有 128 项限制，锚点未结算、截断及跟踪不完整在覆盖中体现。原生 `inputTokens` 映射为 `uncachedInputTokens`，与输出、缓存读取、缓存写入组成四个互斥桶。必需字段缺失或无效时使用 `null`，其余有效计量缺省的缓存字段按 0 处理。失败请求初始化的全零计量需有独立依据才能确认。

会话的 inherited cut 决定自有事实。汇总累计自有结算，分支轮次详情可包含继承事实。轮次明细通过 `wire.summary: false` 仅在完整读取中返回，明确标记事件读取范围、子任务缺口、待结算标题及请求截断。Buddy 的本地账本额外验证子任务及历史归属。

### 统计版本和回放水位

事件折叠版本当前为 2。所有依赖单元随折叠规则升级重新计算。日期统计的 `stateVersion` 包含 UTC 偏移与保留窗口，计费还包含规范化配置指纹及价格版本。窗口按会话已观测最大活动日相对裁剪。窗口变化或版本升级可依据仍保留的源事件重放。

客户端首先检查路由、日、路由日、计费等所需统计的 `asOfSeq` 是否一致。有效的全事件水位可把一致前缀推进到已确认的非结算事件。聊天页六个数据键均来自当前会话的严格读取作用域，会话列表仅提供树及归属元数据。RPC 按该 cut 读取。

### 历史统计缓存

DSH `0.2.2-rc.5` 和 `0.3.0-rc.1` 的冷会话目录摘要来自缓存。注册新版统计后，需要读取源日志才能生成缺少的新键。六个统计单元注册完成且可选的 `sessions`、`sessionPersistence`、`sessionProjectionCache` 服务可用时，Host 延迟 2 秒启动一次后台回填。

- 按创建日期从近到远处理，跳过已具备有效统计的会话、在线会话、待迁移会话及无当前持久化日志的目录项。读取前后检查生命周期和持久化 revision，使用 `read` 句柄的原始完整事件及精确 inherited cut。当前回填期间出现过 live 所有者的会话由原生在线写回处理。
- `0.2.2-rc.5` 在释放读取句柄并核对切点后调用原生 `coldSnapshot` 折叠并写回派生缓存，通过 `cachedSnapshot` 确认提交。
- `0.3.0-rc.1` 通过 `getProjectionsFromCache` 读取统计。缺失时将连续的物理事件交给 `sessionData.getStates` 回放，避免将只读打开时生成的临时结束事件写入检查点。`sessionProjectionCache.write` 会替换整条记录，因此回放包含所有已注册状态。遇到折叠失败、缺失的持久化状态或超前的检查点时跳过写回。写入使用独立只读视图，不挂载在线会话。
- 两种路径每次处理一份日志。逐项间隔 50 毫秒，每 8 项间隔 250 毫秒。瞬时失败最多重试一次，未确认提交上限 3 项。卸载时取消等待和读取，清理生命周期监听器。
- 缓存是可重建的持久化派生数据。原生读接口以当时可见的稳定日志前缀为依据。对于尚未发布的外部写者没有跨进程刷盘屏障，随后由原生准确历史读取及在线检查点校正。公用接口采用完整日志解析，单份大日志的解码内存取决于其实际大小。任务队列只保留轻量元数据，进程内原生解码缓存和其他并发读取仍会占用内存。
- 客户端统计目录内非空会话中具有一致四个摘要键及 Cut 的数量。`Turns` 为完整读取键，迁移待办项不触发持续自动刷新。面板打开且还有可继续回填的目录项时，使用原生会话服务 `refresh()` 合并目录读取。无进展时按 8、16、32、64、120 秒退避，自动读取上限 40 次。可手动重新读取。统计缓存可读状态与 Token、账单及归属的实际完整性分别报告。

## 定价与单位

`chargeFor` 对每个物理请求按以下顺序提供数据：可信回执 `actual`、有效配置价 `override`、匹配目录的参考价 `estimate`、金额缺失 `missing`。WorkBuddy 回执限定 Buddy 的 WB 命名空间、`credit` 单位及 `workbuddy.usage.credit` 来源，OpenRouter 限定相应 provider、`USD` 及 `openrouter.usage.cost`。实报单位优先于所有配置。已报告的零金额仍为实报。

无实报时，由 `sourceUnits`、有效路由价格规则、内置来源表依次确定单位。不能根据同名模型推断未知来源的币种。计价版本 2 使费用和逐轮统计重新计算，其他四项状态版本不变。配置价匹配精确 provider/model 且价格单位须相符。存在正数计量的桶必须给出有效单价。重复路由配置视为无效覆盖，允许回退到匹配目录。Buddy 不使用内置货币价格。未知或仅 Token 的来源显示金额缺失。目录峰谷价格使用请求时间选择，长上下文档位依据所有输入桶总量选择并覆盖整个请求。

汇总按单位及积分命名空间分组。`actual`、`override`、`estimate`、`missing` 分别维护金额与观测数量，避免把缺失视作实报 0。官方账单额外携带账务归属、`pending`、`conflict`、`unallocated` 及粒度。

## 可选 Buddy Switch 账本

客户端 [accounting-cache](../src/36-accounting-cache.js) 通过现有会话连接调用 `/buddy-switch` 的 `usage.accountingRevision.v1` 及 `usage.accounting.v1`。宿主 RPC 返回本地 SQLite 快照，提供时间、模型、轮次筛选及详情分页。

- 缓存按规范化查询、epoch、revision 和回放 cut 管理。默认 summary 批量 32 个会话，单批至多 100，并发上限 3。活跃订阅每 5 秒检查版本，非活跃缓存上限 256。订阅释放、切换或卸载时取消过期读取并丢弃迟到结果。
- [合并模块](../src/43-accounting-merge.js) 经同会话、同 cut 和一致版本校验后用账本替代 Buddy 部分，保留可安全归属的普通路由数据。历史未完成的账本量作为已知部分，原本事件统计可作为独立参考。遇到同槽位修正等混合归属歧义，暂缓使用不明确的普通路由合计，提示覆盖缺口。
- 汇总、逐轮及详情请求使用同一版本及回放前缀。revision 更新时保留已显示轮次的标识及展开详情控件，显示等待更新状态，只有同版本明细可参与展示。按日数据保留物理请求时点与独立官方会话账单时点。分支继承沿原拥有者的 cut 显示。父会话含子任务的合计作为补充展示，全局仍累加 owning session 的自有数据。
- RPC 缺失、版本不支持、请求失败或回放水位不足时保留独立本地统计与相应提示。该账本属于可选增强。

查询字段由 `normalizeAccountingQuery` 限定，不传递会话标题、工作目录或自由搜索词。

## 客户端模块

| 模块 | 职责 |
|---|---|
| `00`–`25` | 引导、常量、格式化、单位、用量桶、来源 |
| `30`–`36` | 筛选、阈值和记账共享缓存 |
| `40`–`43` | 统计读取、一致 cut、阈值提醒、会话树和记账合并 |
| `50`–`55` | 宿主主题样式及文案 |
| `60`–`85` | 原子组件、图表、表格、详情、面板及聊天 |
| `99` | 插槽注册、会话订阅及生命周期 |

客户端按 `react` 和 `react-dom` 模块名取得宿主实例。`0.2.2-rc.5` 由 Web 外壳提供，`0.3.0-rc.1` 由 `ui-react` 提供。面板通过 `uiWorkspace` 打开会话，聊天配置表单为可选服务。

源码片段在浏览器模块工厂内共享闭包。通过 `node scripts/build.mjs` 生成产物，由 `--check` 检查一致性。测试借助 `vm` 执行拼接后的代码。会话行统计引用未变化时复用已有对象。样式采用宿主主题 token 和稳定模型色板，类名前缀 `dshTuv_`。会话树作为辅助导航及继承展示依据。

## 聊天入口与可选桥接

原生专用插槽为 `conversation.composer.usage.details` 及 `conversation.chat.turnTail.afterTime`。缺少专用插槽时，`conversation.composer.dock` 与 `conversation.chat.turnTail` 提供额外入口。两种入口共享同一详情组件及账本缓存。支持点击外部、Esc 关闭通用弹窗。

已有宿主桥接可以继续使用，切换插件允许保留现有接线。探测脚本 `scripts/bridges/chat.mjs verify` 检查专用插槽，`scripts/bridges/transport.mjs verify` 检查回执采集痕迹。实报缺失时，独立统计显示其他已知计量及覆盖状态。桥接脚本仅在已确认责任和兼容锚点的情况下支持改动。`runtime.mjs` 的写入策略拒绝 ASAR 内文件、符号链接及不可写目标，通过权限保留、并发校验与原子替换管理支持的改动。部署需要遵循[迁移说明](MIGRATION.md)。
