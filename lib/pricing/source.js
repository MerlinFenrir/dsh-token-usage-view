/**
 * 来源规则：把一个来源标识映射到它使用的计量单位。
 *
 * 「来源」就是 DSH 路由里的 provider 键（如 `openai`、`buddy-switch`、`anthropic`）。
 * 它是一个**开放集合**：profile 可以装任意 LLM 适配器，用户也可以注册自建中转。
 * 因此这里不写死清单，而是按优先级逐层判定：
 *
 *   1. 用户显式配置（`config.sourceUnits`）——覆盖一切。
 *   2. 实报回执里的单位——事实优先于规则。
 *   3. 内置规则表——预置的常见来源。
 *   4. 以上都不成立——`unknown`，只显示 token，不推断金额。
 *
 * 中转可以复用同名模型，价目表里的模型名不能证明来源的计费单位。
 *
 * @module dsh-token-usage-view/pricing/source
 */

/** 金额单位：三字母大写 ISO 4217 代码。 */
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

/**
 * 把配置里的单位值规范化。
 *
 * 接受 `credit`、`token` 与三字母币种（大小写不敏感）；其他输入返回 null，
 * 由调用方回退到后续判定，而不是静默接受一个拼写错误。
 *
 * 这里刻意不复用 `src/15-unit.js` 的同名函数：那是浏览器侧模块，Host 与
 * 客户端是两个独立的产物，互相 import 会让两边都多出一份不该有的依赖。
 *
 * @param value - 配置中的原始值。
 * @returns 规范化后的单位，或 null。
 */
function normalizeUnit(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === 'credit' || trimmed === 'token') return trimmed;
  const upper = trimmed.toUpperCase();
  return CURRENCY_PATTERN.test(upper) ? upper : null;
}

/**
 * 内置规则表。
 *
 * 只收录三类确有把握的来源：积分制网关、人民币直连、美元报价的主流厂商。
 * 其余来源需要明确的单位依据。
 *
 * 每条规则用正则匹配 provider 键。顺序有意义：先匹配者生效。
 */
const BUILTIN_SOURCE_RULES = [
  // 积分：WorkBuddy 网关按积分结算，回执里没有货币金额。
  { match: /^buddy-switch$/, unit: 'credit' },
  // 人民币：DeepSeek 官方直连按人民币报价。
  { match: /^(deepseek|deepseek-official)$/, unit: 'CNY' },
  // 美元：以下厂商的公开价格以美元计。
  {
    match: /^(openai|openrouter|anthropic|google|google-vertex|groq|mistral|xai|cerebras|fireworks|together|azure|perplexity|cohere)$/,
    unit: 'USD',
  },
];

/**
 * 在规则表里查找来源的单位。
 * @param provider - provider 键。
 * @returns 命中的单位，或 null。
 */
function builtinUnitOf(provider) {
  if (typeof provider !== 'string' || provider === '') return null;
  for (const rule of BUILTIN_SOURCE_RULES) if (rule.match.test(provider)) return rule.unit;
  return null;
}

/**
 * 解析一个来源使用的单位。
 *
 * @param provider - provider 键。
 * @param options - 判定所需的上下文。
 * @param options.overrides - 用户配置的 `sourceUnits`。
 * @param options.reportedUnit - 实报回执携带的单位（若有）。
 * @returns `{ unit, origin }`，其中 `origin` 说明判定依据，用于界面标注。
 */
function resolveSourceUnit(provider, options = {}) {
  const { overrides = {}, reportedUnit } = options;

  // 1. 用户显式配置优先级最高：用户知道自己的网关怎么计费。
  if (overrides !== null && typeof overrides === 'object' && Object.hasOwn(overrides, provider)) {
    const configured = normalizeUnit(overrides[provider]);
    if (configured !== null) return { unit: configured, origin: 'configured' };
  }

  // 2. 实报回执是事实，优先于任何规则。
  const reported = normalizeUnit(reportedUnit);
  if (reported !== null) return { unit: reported, origin: 'reported' };

  // 3. 内置规则表。
  const builtin = builtinUnitOf(provider);
  if (builtin !== null) return { unit: builtin, origin: 'builtin' };

  return { unit: 'unknown', origin: 'unknown' };
}

/**
 * 该来源是否应当显示金额。
 *
 * `unknown` 与 `token` 都不显示金额列，界面据此渲染占位符。
 * @param unit - 解析出的单位。
 * @returns 可显示金额时为真。
 */
function showsAmount(unit) {
  return unit !== 'unknown' && unit !== 'token';
}

export { BUILTIN_SOURCE_RULES, builtinUnitOf, resolveSourceUnit, showsAmount };
