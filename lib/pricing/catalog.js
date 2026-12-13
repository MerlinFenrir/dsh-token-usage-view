/**
 * 价目表：按来源与模型给出每百万 token 的参考单价。
 *
 * 这里的数据只用于**冷启动兜底**：当某条路由既没有网关实报、也没有用户配置的
 * 价格覆盖时，才用它估算，并且界面必须标注「估算」。
 *
 * 为什么必须标注：价格表会随厂商调价而过期，过期后仍然自信地显示数字，
 * 是比不显示更糟的体验。因此估算值永远不是「事实」，只是「参考」。
 *
 * 单位约定：每条记录声明自己的单位，DeepSeek 用 CNY，海外厂商用 USD。
 * 换算汇率不在本模块处理——跨币种换算会让估算叠加第二层不确定性。
 *
 * @module dsh-token-usage-view/pricing/catalog
 */

/** 每百万 token 的单价。四个桶与 DSH 的 usage 字段一一对应。 */
function perMillion(uncachedInputTokens, cacheReadTokens, outputTokens, cacheWriteTokens) {
  return { uncachedInputTokens, cacheReadTokens, outputTokens, cacheWriteTokens };
}

/**
 * DeepSeek 官方：分时电价式定价，峰谷不同。
 *
 * 谷时：工作日 00:00–09:00、12:00–14:00、18:00–24:00，以及全部周末与法定假日。
 * 峰时：其余工作时段。
 * 单位：CNY / 百万 token。
 */
const DEEPSEEK_FLASH = {
  offPeak: perMillion(1, 0.02, 4),
  peak: perMillion(2, 0.04, 8),
};

const DEEPSEEK_PRO = {
  offPeak: perMillion(4.5, 0.15, 13.5),
  peak: perMillion(9, 0.3, 27),
};

/** 该定价自 2026-09-10 12:00（北京时间）起生效。 */
const DEEPSEEK_START = Date.parse('2026-09-10T12:00:00+08:00');

/**
 * 北京法定假日区间，闭区间，编码为 MMDD。
 * 只收录定价生效之后的年份；缺失年份时返回 null 而不是猜测，
 * 因为「工作日 9–18 点」在假日里同样属于谷时。
 */
const HOLIDAYS = new Map([
  [2026, [[925, 927], [1001, 1007]]],
  [2027, [[101, 103], [205, 213], [403, 405], [501, 505], [609, 609], [915, 915], [1001, 1007]]],
]);

/**
 * 长上下文档位：输入总量超过阈值时，整个请求按更高单价计。
 *
 * 阈值与倍数取自厂商公开规则：超过 272,000 输入 token 后，输入与缓存读翻倍、
 * 输出 1.5 倍，且**整个请求**适用，不是仅超出部分。
 */
const LONG_CONTEXT_THRESHOLD = 272000;

function longContext(standard, long) {
  return { standard, long };
}

/** DeepSeek 模型到定价档的映射。 */
const DEEPSEEK_MODELS = new Map([
  ['deepseek-flash', DEEPSEEK_FLASH],
  ['deepseek-v4-flash', DEEPSEEK_FLASH],
  ['deepseek-v4-flash-vision-exp', DEEPSEEK_FLASH],
  ['deepseek-v4-pro', DEEPSEEK_PRO],
]);

/**
 * 海外厂商参考价，单位 USD / 百万 token。
 *
 * 只收录有公开定价的模型；查不到就返回 null，交由调用方显示「缺失」。
 */
const USD_MODELS = new Map([
  ['gpt-6.2-astra', longContext(perMillion(8, 0.4, 40, 10), perMillion(16, 0.8, 60, 20))],
  ['gpt-6.2-sol', longContext(perMillion(2, 0.1, 10, 2.5), perMillion(4, 0.2, 15, 5))],
  ['gpt-6.1-sol', longContext(perMillion(2, 0.1, 10, 2.5), perMillion(4, 0.2, 15, 5))],
  ['gpt-6.1-terra', longContext(perMillion(1, 0.05, 5, 1.25), perMillion(2, 0.1, 7.5, 2.5))],
  ['gpt-6-astra', longContext(perMillion(10, 1, 50, 12.5), perMillion(20, 2, 75, 25))],
  ['gpt-6-sol', longContext(perMillion(2, 0.2, 10, 2.5), perMillion(4, 0.4, 15, 5))],
  ['gpt-6-luna', longContext(perMillion(0.1, 0.01, 0.5, 0.125), perMillion(0.2, 0.02, 0.75, 0.25))],
  ['gpt-5.5', longContext(perMillion(5, 0.5, 30), perMillion(10, 1, 45))],
  ['gpt-5.5-pro', longContext(perMillion(30, undefined, 180), perMillion(60, undefined, 270))],
  ['gpt-5.4', longContext(perMillion(2.5, 0.25, 15), perMillion(5, 0.5, 22.5))],
  ['gpt-5.4-pro', longContext(perMillion(30, undefined, 180), perMillion(60, undefined, 270))],
  ['gpt-5.4-mini', { standard: perMillion(0.75, 0.075, 4.5) }],
  ['gpt-5.4-nano', { standard: perMillion(0.2, 0.02, 1.25) }],
  ['gpt-5.3-codex', { standard: perMillion(1.75, 0.175, 14) }],
  ['gpt-5.2', { standard: perMillion(1.75, 0.175, 14) }],
  ['gpt-5.2-pro', { standard: perMillion(21, undefined, 168) }],
  ['gpt-5.1', { standard: perMillion(1.25, 0.125, 10) }],
  ['gpt-5', { standard: perMillion(1.25, 0.125, 10) }],
  ['gpt-5-codex', { standard: perMillion(1.25, 0.125, 10) }],
  ['gpt-5-mini', { standard: perMillion(0.25, 0.025, 2) }],
  ['gpt-5-nano', { standard: perMillion(0.05, 0.005, 0.4) }],
  ['gpt-4.1', { standard: perMillion(2, 0.5, 8) }],
  ['gpt-4.1-mini', { standard: perMillion(0.4, 0.1, 1.6) }],
  ['gpt-4.1-nano', { standard: perMillion(0.1, 0.025, 0.4) }],
  ['gpt-4o', { standard: perMillion(2.5, 1.25, 10) }],
  ['gpt-4o-2024-08-06', { standard: perMillion(2.5, 1.25, 10) }],
  ['gpt-4o-mini', { standard: perMillion(0.15, 0.075, 0.6) }],
  ['gpt-4o-mini-2024-07-18', { standard: perMillion(0.15, 0.075, 0.6) }],
]);

/**
 * 判断一个时刻在 DeepSeek 的峰谷定价里属于哪一档。
 * @param model - 模型 id。
 * @param time - 事件时间戳（毫秒）。
 * @returns 定价档，或 null 表示不适用。
 */
function deepSeekTariff(model, time) {
  const tariff = DEEPSEEK_MODELS.get(model);
  if (!tariff || !Number.isSafeInteger(time) || time < DEEPSEEK_START) return null;
  // 换算到北京时间再判断时段：定价规则按北京时区表述。
  const beijing = new Date(time + 8 * 3600000);
  if (!Number.isFinite(beijing.getTime())) return null;
  const day = beijing.getUTCDay();
  const hour = beijing.getUTCHours();
  if (day === 0 || day === 6 || hour < 9 || (hour >= 12 && hour < 14) || hour >= 18) return tariff.offPeak;
  const holidays = HOLIDAYS.get(beijing.getUTCFullYear());
  // 缺该年份假日表时无法判断是否为假日，返回 null 而不是按峰时计价。
  if (!holidays) return null;
  const monthDay = (beijing.getUTCMonth() + 1) * 100 + beijing.getUTCDate();
  return holidays.some(([start, end]) => start <= monthDay && monthDay <= end) ? tariff.offPeak : tariff.peak;
}

/**
 * 查一个模型的参考单价。
 *
 * 返回的是「档位表」而不是单一单价：带长上下文档位的模型有两套费率，
 * 由调用方按本次请求的输入总量选择，因为选择依据是 token 数而非时间。
 *
 * @param provider - provider 键。
 * @param model - 模型 id。
 * @param time - 事件时间戳，用于峰谷定价。
 * @returns `{ unit, standard, long }`，`long` 可能为 undefined；
 *          目录里没有该模型时返回 null。
 */
function catalogRates(provider, model, time) {
  if (typeof provider !== 'string' || typeof model !== 'string') return null;
  if (provider === 'deepseek-official' || provider === 'deepseek') {
    const rates = deepSeekTariff(model, time);
    return rates === null ? null : { unit: 'CNY', standard: rates };
  }
  const entry = USD_MODELS.get(model);
  if (entry === undefined) return null;
  return { unit: 'USD', standard: entry.standard, long: entry.long };
}

export { LONG_CONTEXT_THRESHOLD, catalogRates, deepSeekTariff };
