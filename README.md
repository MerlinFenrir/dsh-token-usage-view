# dsh-token-usage-view

本项目源自 [JAYTDD/dsh-token-usage-panel](https://github.com/JAYTDD/dsh-token-usage-panel)，由 **MerlinFenrir** 在原有 Token 用量统计的基础上继续开发并独立维护。

DeepSeek Harness 插件，当前版本 `0.2.6`。从侧边栏「Token 统计」入口查看物理请求的 Token、费用、活动日期与所属会话。聊天页和面板共用会话详情。

- **概览**列出筛选后的 Token、会话、模型和来源数量，提供活动月历、每日趋势、模型排名及分单位费用。
- **会话**支持筛选、排序及展开详情。宽屏可增显占比和四个 Token 桶，手机摘要保留精确总量、更新时间和费用。
- **聊天页**点击输入框下方的 Token 数字查看本会话费用。点击已结束轮次时间戳附近的费用入口查看对应明细。
- **Buddy Switch 联动**可选使用本地记账 RPC v1，查看历史与实时请求、已证实积分、官方账单、未分配积分及已确认的子任务归属。普通模型使用本插件独立统计。无需 Buddy Switch 也可使用。

## 统计口径

每次有独立结算证据的物理请求计一次。重试、工具继续调用、生成标题、上下文压缩均可能产生独立消耗。相同调用的结算修正归并为同一事实。Token 采用宿主原生四个互斥桶，`inputTokens` 已排除缓存命中，直接映射为未缓存输入。缺失计量显示未知。

会话汇总累计自有消耗，全局汇总以实际拥有者为准。分支的继承轮次仅用于逻辑明细。Buddy 账本在有唯一归属证据时关联子任务开销，并提供含子任务的合计供父会话查看。日期和模型筛选使用实际请求或账单的日期、路由维度。

## 单位与金额依据

| 单位 | 含义 | 典型来源 |
|---|---|---|
| `token` | 无量纲计数 | 全部 |
| `credit` | 积分，按平台区域区分 | WorkBuddy、TRAE 等 |
| 金额 | 带币种代码（`USD`、`CNY` 等） | OpenAI、DeepSeek 等 |

积分按平台区域分开累计。积分与金额、不同币种始终分开显示。来源是开放集合，推断不出单位时只显示 Token。

| 金额标记 | 依据 |
|---|---|
| 实报 | 可信请求级回执，或独占归属已验证的官方账单 |
| 配置价 | `billingRules` 中的逐路由单价 |
| 估算 | 内置参考价目表 |
| 缺失 | 已知计量中缺少可靠金额依据 |

本地事件可识别 WorkBuddy 的 `workbuddy.usage.credit` 及 OpenRouter 的 `openrouter.usage.cost` 回执。TRAE 中国区账单为会话级，在账号、时间、模型、历史与会话独占归属均得到验证后计入实际金额。跨多个轮次且无法细分的积分作为未分配金额展示，已包含在会话实际费用中。TRAE 国际区、Qoder 的官方明细目前存在覆盖缺口。显式报告的零费用是实报，缺失费用显示 `—`。

### 常见来源的单位

| 来源 | 单位 |
|---|---|
| `buddy-switch` | 按命名空间区分积分 |
| `deepseek`、`deepseek-official` | `CNY` |
| `openai`、`openrouter`、`anthropic`、`google`、`google-vertex`、`groq`、`mistral`、`xai`、`cerebras`、`fireworks`、`together`、`azure`、`perplexity`、`cohere` | `USD` |

未知来源默认只记 Token，即使模型同名也不会套用美元价格。明确设置 `sourceUnits` 或路由单价后，才按相符的单位计价。Buddy 模型排除内置货币价目表。用户可通过 `billingRules` 配置参考单价，仍优先使用可信实报。

## 安装与升级

已在 DSH `0.3.0-rc.1`（JSONL、SQLite）和 `0.2.2-rc.5`（JSONL）验证历史统计回填。新版 DSH 要求 Node.js `^24.22.3 || >=26.13.1`。使用默认 Web 组合即可。自定义组合请保留共享 React 的 `ui-react` 提供方。

本插件是标准 DSH bundle。将校验通过的本地发布包 `dsh-token-usage-view-0.2.6.tgz` 添加到插件管理器，或使用 CLI（替换为实际发布包绝对路径和 profile 名）。

```sh
dsh plugin --profile web add /绝对路径/dsh-token-usage-view-0.2.6.tgz
```

从 0.2.3 至 0.2.5 的任一版本升级，沿用原有筛选偏好和统计缓存，不更改统计键、计价规则或记账接口。

从 0.1.0 升级时保留同名插件条目、配置和浏览器偏好。本版使用新的六个独立统计键，按新版口径从已有事件重新折叠。从旧 `dsh-token-usage-panel` 切换时停用旧插件，保留 `1.0.4-local.4` 发布包用于回滚。两套包与偏好独立，同时启用会带来重复用量入口和费用区域。

已有支持记账 RPC v1 的 Buddy Switch 时，只需升级视图。有关备份、启用顺序、宿主重新加载和验证要求，见[迁移说明](docs/MIGRATION.md)。保留历史会话日志和旧插件统计数据即可重新统计。RPC 尚不可用或历史仍在导入时，界面提供本地事件的已知信息及覆盖提示。

从 0.2.1 或 0.2.2 升级保留六个统计键。费用和逐轮统计需要重新计算，其他四项可复用原缓存。新版在支持的 Host 上后台补齐缺少独立统计的历史会话。面板显示统计缓存已读取的数量，并可手动刷新目录。

## 配置

全部可选，写在 profile 的 `cordis.patch.yml` 对应行下。

```yaml
- id: dsh-token-usage-view
  name: 'dsh-token-usage-view'
  config:
    utcOffsetMinutes: 480
    retentionDays: 1095
    sourceUnits:
      my-relay: USD
    billingRules:
      - provider: my-relay
        model: my-model
        unit: USD
        perMillion:
          uncachedInputTokens: 1
          cacheReadTokens: 0.1
          outputTokens: 4
```

`utcOffsetMinutes` 指定日期分桶时区，默认取 Host 的本地偏移。`retentionDays` 控制按日统计保留窗口，默认 1095 天。改变日期、保留或价格配置会使相应统计重新计算。`sourceUnits` 与 `billingRules` 用于实报缺失时的计价，已证实金额保留其原始单位。四桶有正数计量但缺少对应单价时，无法计算完整价格。详见[配置参考](docs/CONFIG.md)。

## 交互与覆盖状态

面板按可用宽度（CSS 像素）调整布局，侧栏、分屏和浏览器缩放都会影响列数。内容最大宽度为 2160px。

| 面板宽度 | 概览及会话 |
|---|---|
| 1600px 起 | 三栏：月历、趋势与费用、模型排名。会话可展开占比和四桶 |
| 1000–1599px | 月历与趋势并排，下方为排名和费用。会话可展开占比和四桶 |
| 600–999px | 月历优先，800px 起排名与费用并排。会话显示五列 |
| 不足 600px | 单栏月历优先，筛选可折叠，摘要列表配独立排序。指标在不足 720px 时改为两行 |

月历在每个日期下显示筛选后的 Token 用量，使用 K（千）、M（百万）、B（十亿）、T（万亿）缩写。`0` 表示实测为零，`?` 表示计量未知，无记录时留空。蓝色色阶表示用量高低，右上角圆点表示有费用记录。

| 操作 | 行为 |
|---|---|
| 点月历某天 | 查看精确用量和费用，筛选当天的会话，再点一次取消 |
| 选月份、翻月或回到今天 | 只改变浏览月份，不改变筛选 |
| 查看多日趋势 | 悬停、触摸或用方向键逐日查看。缺少计量时断开曲线，实测零仍显示为零 |
| 点列标题 | 排序，再点切换方向；手机使用排序菜单和方向按钮 |
| 时间档位 | 7 天 / 30 天 / 全部。滚动窗口按相交的统计日汇总，首尾可能各占一天；选日超出窗口时自动清除 |
| 会话费用或逐轮详情 | 查看汇总、Token 桶、请求及官方账单、缺失或未分配费用 |
| 查看更多 / 翻页 | 分页查看账本详情，并校验同一 revision 和回放 cut。同步时保留当前展开的明细及翻页位置 |
| 刷新历史统计 | 重新读取目录中的当前统计缓存，以查看后台回填的进度 |

Buddy 后台历史扫描与官方采集可能处于未扫描、部分完成、等待结算或失败状态。界面按当前本地账本版本展示，并在可证实范围不足时提示缺口。读取详情无需执行模型推理。非 Buddy 模型以及旧版宿主仍可使用独立事件统计。事件统计的逐请求详情仅保留有限条目，覆盖提示会区分截断和未结算。

相关说明见[会话详情](docs/DETAIL.md)和[架构](docs/ARCHITECTURE.md)。

## 公开发布与安全

只支持审计后的 GitHub Release/tgz 或源码分发，保持 `private: true`，不发布 npm。必须从干净 checkout 发布；禁止上传整个工作区、verification、backups、node_modules、旧包、真实日志/截图、会话数据、绝对路径、生产地址或凭据。疑似泄露时停止并人工复核，详见 [公开发布安全清单](docs/PUBLICATION_CHECKLIST.md) 和 [安全政策](SECURITY.md)。

## 公开发布与安全

只支持审计后的 GitHub Release/tgz 或源码分发，保持 `private: true`，不发布 npm。必须从干净 checkout 发布；禁止上传整个工作区、verification、backups、node_modules、旧包、真实日志/截图、会话数据、绝对路径、生产地址或凭据。疑似泄露时停止并人工复核，详见 [公开发布安全清单](docs/PUBLICATION_CHECKLIST.md) 和 [安全政策](SECURITY.md)。

## 数据与隐私

- 宿主读取会话历史，在 DSH 统计缓存中保存会话标识、模型、时间、用量和费用等信息。统计不复制对话正文或请求头。按日保留窗口不负责清理原始会话日志。
- 浏览器从 DSH 获取会话标题、工作目录和统计。查询 Buddy Switch 账本时，通过现有 DSH 连接发送会话 ID、统计版本和查询条件，不向模型服务商提交对话。远程使用 DSH 时请启用加密传输并限制访问。
- 筛选偏好可能包含搜索词和目录，保存在当前站点的浏览器本地存储中。共用设备上可清除[偏好键](docs/CONFIG.md#持久化偏好)。分享截图或控制台日志前请遮盖会话、路径、用量和金额。

## 开发与验收

协作流程、代码约定、测试范围和发布步骤见[贡献指南](https://github.com/MerlinFenrir/dsh-token-usage-view/blob/main/CONTRIBUTING.md)。在 Git 检出目录中使用 Node.js 24 和 npm，无需安装额外依赖。

```sh
npm run check       # 基础检查和独立测试，无需 DSH
npm run build       # 修改客户端源码后重建产物
npm run check:full  # 基础检查和 DSH 宿主集成测试
```

`src/*.js` 是拼接进浏览器模块工厂的源码片段，生成产物为 `lib/client.js`。请在源码修改后运行构建。

宿主缺少专用聊天插槽时可使用原生插槽的独立入口。本插件提供可选的桥接探测，已有兼容接线可直接沿用。

```sh
node scripts/bridges/chat.mjs verify
node scripts/bridges/transport.mjs verify
```

验收日志、截图、备份和历史发布包不随源码分发。发布前请从已审查的源码重新打包，检查包内文件和元数据。

## 作者与许可

本项目作者：**MerlinFenrir**。原项目作者：**JAYTDD**。

本项目采用 [MIT 许可证](LICENSE)，允许使用、修改、分发和商用。分发本软件的副本或实质性部分时，请保留相应的版权声明和许可声明。上游代码的使用范围及完整许可原文见[第三方许可声明](THIRD_PARTY_NOTICES.md)。
