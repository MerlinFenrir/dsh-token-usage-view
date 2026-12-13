/**
 * 单位体系。
 *
 * 用量可以按三种互不相通的单位计量，它们**永远不能相加**：
 *
 *   token     无量纲计数。所有来源可比，因此是日历与总量的主视图。
 *   credit    积分。WorkBuddy 一类网关按积分结算，没有对应的货币。
 *   currency  金额，带 ISO 4217 代码（USD、CNY…）。不同币种同样不能相加。
 *
 * 此外有一个 `unknown`：来源未被识别时使用。它表示「只知道 token，不知道钱」，
 * 此时金额一律不显示，绝不猜测。
 *
 * 把单位当作一等类型的原因：一旦允许 `credit + USD` 这样的加法，任何汇总都可能
 * 静默产出无意义的数字。因此所有汇总函数都按单位分桶，跨单位读取只会得到多行，
 * 而不是一个错误的合计。
 *
 * @module dsh-token-usage-view/unit
 */

/** 金额单位：三字母大写 ISO 代码。 */
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

/**
 * 判断一个单位是否为金额。
 * @param unit - 候选单位。
 * @returns 是金额时为真。
 */
function isCurrency(unit) {
  return typeof unit === 'string' && CURRENCY_PATTERN.test(unit);
}

/**
 * 判断一个单位是否为积分。
 * @param unit - 候选单位。
 * @returns 是积分时为真。
 */
function isCredit(unit) {
  return unit === 'credit';
}

/**
 * 判断一个单位是否可参与数值汇总。
 *
 * `unknown` 与空值都不可汇总：前者表示未识别，后者表示缺失，
 * 把它们当作 0 相加会让「不知道」伪装成「零花费」。
 * @param unit - 候选单位。
 * @returns 可汇总时为真。
 */
function isSummable(unit) {
  return isCurrency(unit) || isCredit(unit);
}
