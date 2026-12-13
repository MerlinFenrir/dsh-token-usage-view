/**
 * 传输桥接：确认 LLM 适配器是否会把网关回执里的**实报金额或积分**写进 `usage.billing`。
 *
 * 为什么需要它：DSH 原生不提供任何金额——`dsh-llm-pi-ai` 明确声明
 * 「never reads pi-ai's cost metadata」，且 replay 会把它清零。因此实报金额
 * 只能由插件在流式事件经过时自行采集。
 *
 * 本脚本的定位是**检测与守护**，而不是盲改：
 *
 *   - 采集逻辑已就位 → 状态 `satisfied`，报告可用的采集点，不做任何改动。
 *   - 接线不完整     → 状态 `partial`，报告缺哪一处，不自动修复。
 *   - 采集逻辑缺失   → 状态 `missing`，**拒绝自动改写**并说明原因。
 *
 * 为什么缺失时不自动改：适配器的内部结构随宿主版本变化（本机 0.2.2-rc.5 用
 * `toStreamChunks(snapshot.models.streamSimple(...))`，与更早版本的迭代器写法不同）。
 * 在没有针对该版本验证过锚点的情况下强行插入代码，会把宿主改坏且难以回滚。
 * 采集函数本身随本包提供（`readTransportBilling`），供需要时手工接线。
 *
 * 用法：
 *   node scripts/bridges/transport.mjs [verify|status|check] [安装目录或文件]
 *
 * @module dsh-token-usage-view/bridges/transport
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { inputPath, isMain, readImage } from './runtime.mjs'

/** LLM 适配器包名。 */
const ADAPTER = '@deepseek-ai/dsh-llm-pi-ai'

/** 适配器 bundle 相对安装根目录的路径。 */
export const ADAPTER_FILE = `node_modules/${ADAPTER}/lib/index.js`

/** 摘要工具。 */
const hash = (text) => createHash('sha256').update(text).digest('hex')

/**
 * 采集函数：可被注入适配器的自包含实现。
 *
 * 约束：不引用外部变量，只产出数字与固定标签——它的输出会进入会话日志，
 * 必须能被旧读者安全忽略。
 *
 * @param event - 适配器的流式事件。
 * @param model - 解析后的模型信息（含 provider、api、baseUrl、id）。
 * @returns `{ amount, unit, source }`，或 undefined 表示没有回执。
 */
export function readTransportBilling(event, model) {
  if (!event?.usage && !event?.response?.usage) return
  const base = model?.baseUrl
  // WorkBuddy：本地网关，回执里是积分。
  if (
    model?.provider === 'buddy-switch' &&
    model.api === 'openai-completions' &&
    (base === 'http://127.0.0.1:57892/v1' || base === 'http://127.0.0.1:57892/v1/') &&
    /^wb-(?:cn|global)[:/].+/.test(model.id)
  ) {
    const usage = event.usage
    const amount = usage?.credit
    if (!Number.isFinite(amount) || amount < 0) return
    const hasTokens = (n) => Number.isSafeInteger(n) && n > 0
    // 没有 token 的回执不可信：可能是上一轮的残留。
    if (hasTokens(usage.prompt_tokens) || hasTokens(usage.completion_tokens)) {
      return { amount: Math.abs(amount), unit: 'credit', source: 'workbuddy.usage.credit' }
    }
    return
  }
  // OpenRouter：回执里是美元账户成本。
  if (model?.provider !== 'openrouter' || (base !== 'https://openrouter.ai/api/v1' && base !== 'https://openrouter.ai/api/v1/')) return
  let amount
  if (model.api === 'openai-completions') amount = event.usage?.cost
  if (model.api === 'openai-responses' && (event.type === 'response.completed' || event.type === 'response.incomplete')) {
    amount = event.response?.usage?.cost
  }
  if (Number.isFinite(amount) && amount >= 0) {
    // 明确的零是事实，必须保留，不能与「缺失」混为一谈。
    return { amount: Math.abs(amount), unit: 'USD', source: 'openrouter.usage.cost' }
  }
  return
}

/**
 * 采集逻辑的三处必要痕迹。
 *
 * 三者同时存在才认为接线完整：函数定义、流式回调、写回 usage。
 * 只查函数名不够——函数可能被注入却没有被调用。
 */
const EVIDENCE = [
  { key: 'collector', needle: 'readTransportBilling', label: '采集函数定义' },
  { key: 'hook', needle: 'onProviderStreamEvent', label: '流式事件回调' },
  { key: 'writeback', needle: 'usage.billing = observedBilling', label: '写回 usage.billing' },
]

/**
 * 探测适配器是否已接线。
 * @param source - 适配器文本。
 * @returns `{ state, found, missing }`。
 */
export function probe(source) {
  const found = []
  const missing = []
  for (const item of EVIDENCE) {
    if (source.includes(item.needle)) found.push(item.label)
    else missing.push(item.label)
  }
  if (missing.length === 0) return { state: 'satisfied', found, missing }
  // 部分命中说明接线不完整：可能是打补丁中断，也可能是别的实现方式。
  if (found.length > 0) return { state: 'partial', found, missing }
  return { state: 'missing', found, missing }
}

/**
 * 解析适配器路径。
 * @param argument - 显式路径。
 * @returns 绝对路径。
 */
function resolveAdapterFile(argument) {
  const base = inputPath(argument)
  if (base.endsWith('.js')) return base
  return join(base, ADAPTER_FILE)
}

/**
 * 主流程。
 */
async function main() {
  const [command = 'verify', argument] = process.argv.slice(2)
  const target = resolveAdapterFile(argument)

  if (!existsSync(target)) {
    console.error(`找不到适配器：${target}`)
    console.error('提示：用 DSH_INSTALL_DIR 指定安装目录，或直接传入文件路径。')
    process.exit(2)
  }

  const image = readImage(target)
  // 只做轻量的完整性检查：文件非空且含有 ESM 导出标记。
  // 不在这里做完整语法解析——适配器是 ESM，`vm.Script` 会因 import 语句误报，
  // 而 `SourceTextModule` 需要实验性标志，不应把交付脚本绑在一个实验开关上。
  // 真正的语法保证由宿主加载时给出；本脚本只负责判定接线是否完整。
  if (image.source.trim() === '') {
    console.error('适配器文件为空')
    process.exit(4)
  }
  if (!/\bexport\s/.test(image.source)) {
    console.error('适配器文件不像 ESM 模块（没有 export 声明）')
    process.exit(4)
  }

  const result = probe(image.source)

  console.log(`目标：${target}`)
  console.log(`SHA-256：${hash(image.source)}`)
  console.log(`状态：${result.state}`)
  if (result.found.length > 0) console.log(`已就位：${result.found.join('、')}`)
  if (result.missing.length > 0) console.log(`缺失：${result.missing.join('、')}`)
  console.log('')

  if (result.state === 'satisfied') {
    console.log('结论：实报采集已就位，本插件可直接读到 usage.billing。无需改动。')
    return
  }

  if (result.state === 'partial') {
    console.log('结论：接线不完整。这通常意味着补丁只应用了一半。')
    console.log('建议：用宿主安装包重新覆盖该文件，再重新决定是否接线；本脚本不自动修复。')
    process.exit(5)
  }

  console.log('结论：实报采集缺失。本插件仍可工作，但只能显示估算金额或仅 token。')
  console.log('说明：适配器内部结构随宿主版本变化，本脚本不在未验证锚点的版本上自动插入代码。')
  console.log('采集函数已随本包提供（scripts/bridges/transport.mjs 的 readTransportBilling），')
  console.log('需要实报时可据此手工接线，或等待本脚本收录该版本的锚点。')
  if (command === 'check') process.exit(6)
}

if (isMain(import.meta.url)) {
  await main()
}
