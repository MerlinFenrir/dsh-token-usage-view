# 配置参考

全部配置项都可选。写在 profile 的 `cordis.patch.yml` 对应行下：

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

## `utcOffsetMinutes`

| 项 | 值 |
|---|---|
| 类型 | 整数 |
| 范围 | −840 到 840 |
| 默认 | 本进程时区偏移 |

把用量归入某一天时使用的时区，单位是「东经 UTC 分钟数」。北京时间为 `480`。

**为什么需要显式配置**：统计必须确定，而时区无法从会话日志恢复。默认取进程偏移是因为 Host 运行在你自己的机器上，那就是你的时区。

改动此值会让已有的按日统计重新分桶——历史事件的日期归属会变化，因此按日图表会重排。

## `retentionDays`

| 项 | 值 |
|---|---|
| 类型 | 整数 |
| 范围 | 1 到 3660 |
| 默认 | 1095（3 年） |

精确按日及按日 × 路由的统计保留窗口。以会话已观测的最大活动日为基准，`pruneDays` 裁剪越界键，按实际出现的日期分配空间。窗口值参与相应统计版本，调大或调小会根据可读取的历史事件重放。源事件的实际可读范围决定重算覆盖。该配置控制本插件的按日统计，Buddy 本地 SQLite 账本另有独立的历史及官方记录覆盖。

## `sourceUnits`

| 项 | 值 |
|---|---|
| 类型 | 映射（来源 → 单位） |
| 默认 | `{}` |

显式指定实报缺失时某个来源使用的单位。依次采用 `sourceUnits`、路由价格规则单位、内置来源规则。价格目录只提供对应单位的单价，不能单凭模型名称判定来源单位。可信实报始终保留回执的原始单位。

```yaml
sourceUnits:
  my-relay: USD        # 让未知来源按美元显示
  ollama: token        # 只显示 token，不显示金额
  some-credit-gw: credit
```

单位接受小写 `credit`、`token` 或三字母币种代码（自动转换为大写）。币种彼此独立，积分也按平台区域分组。

**为什么需要它**：来源是开放集合。内置规则表只预置了确有把握的来源，其余未配置的来源默认只显示 Token。如果你知道自己的网关怎么计费，在这里声明一次即可永久生效。

非法值（如 `dollars`）会被忽略并回退到后续判定，不会报错。

## `billingRules`

| 项 | 值 |
|---|---|
| 类型 | 数组 |
| 默认 | `[]` |

为价目表里没有的模型指定单价。

```yaml
billingRules:
  - provider: my-relay
    model: my-model
    unit: USD
    perMillion:
      uncachedInputTokens: 1.5
      cacheReadTokens: 0.15
      cacheWriteTokens: 1.875
      outputTokens: 6
```

| 字段 | 说明 |
|---|---|
| `provider` | provider 键，必须与日志里的完全一致 |
| `model` | 模型 id，必须完全一致 |
| `unit` | `credit` 或三字母币种 |
| `perMillion` | 每百万 token 的单价，四个桶都可缺省 |

配置价的单位须与实际解析单位相符。`perMillion` 至少提供一个有效单价，所有给出的单价必须为非负有限数字。含正数 Token 的每个桶均需单价，显式零表示该项免费。

同一路由重复声明、单位不符或价格无效时，该配置价不可用。定价尝试使用单位匹配且可完整定价的参考价，仍无法计算时记录 `missing`。Buddy 路由不使用内置参考价目表，已确认实际积分优先。

## 改动配置后会发生什么

- `utcOffsetMinutes`、`retentionDays`：统计会重新折叠，历史数据按新参数重算
- `sourceUnits`、`billingRules`：计费统计的 `stateVersion` 包含它们的指纹，因此**历史计费会重算**——这是刻意的，改了价格就该看到新结果

## 持久化偏好

以下偏好存在浏览器 `localStorage`，不进配置：

| 键 | 内容 |
|---|---|
| `dsh-token-usage-view.filters.v1` | 筛选、排序、列宽、命名视图 |
| `dsh-token-usage-view.thresholds.v1` | 软阈值 |
| `dsh-token-usage-view.notified.v1` | 已提醒记录 |

这些键带独立前缀，因此与旧插件 `dsh-token-usage-panel` 的偏好互不覆盖。面板配色跟随宿主主题。
