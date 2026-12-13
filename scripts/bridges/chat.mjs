/**
 * 聊天桥接：为宿主的 `@deepseek-ai/dsh-client-ui-chat` 增加两个插槽。
 *
 * 为什么需要它：本插件的会话计费要渲染在「用量弹窗内」与「回复时间戳之后」，
 * 而这两个位置在宿主原始 bundle 里没有插槽声明。宿主不暴露插槽，插件就无法注册到那里。
 *
 * **重要**：本机宿主的聊天 bundle 可能已经被**其它插件**打过等价补丁
 * （历史遗留）。因此本脚本的第一步是**探测插槽是否已存在**：
 *
 *   - 两个插槽都已声明 → 状态记为 `satisfied`，不做任何改动。
 *   - 都没有 → 尝试用本脚本的补丁对。
 *   - 只有一个 → 拒绝，因为无法判断缺的那一半是谁的责任。
 *
 * 这样新插件不会去改一个已经被改过的文件，也不会试图「撤销」别的插件的改动。
 *
 * 用法：
 *   node scripts/bridges/chat.mjs [verify|status|check|apply|revert] [安装目录或文件]
 *
 * `verify`（默认）只做内存校验，不碰磁盘。
 *
 * @module dsh-token-usage-view/bridges/chat
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Script } from 'node:vm'

import { inputPath, isMain, readImage, replaceAtomically, writePolicy } from './runtime.mjs'

/** 宿主的聊天客户端包名。 */
const CHAT = '@deepseek-ai/dsh-client-ui-chat'

/** 聊天 bundle 相对安装根目录的路径。 */
export const CHAT_FILE = `node_modules/${CHAT}/lib/client.js`

/** 用量弹窗详情插槽：渲染本会话计费。 */
export const USAGE_SLOT = 'conversation.composer.usage.details'

/** 回复时间戳之后的插槽：渲染逐轮金额。 */
export const TURN_SLOT = 'conversation.chat.turnTail.afterTime'

/** 摘要工具。 */
const hash = (text) => createHash('sha256').update(text).digest('hex')

/**
 * 探测某个插槽是否已在 bundle 里声明。
 *
 * 两种格式都要认：双引号（美化过）与反引号（压缩后），
 * 因为不同宿主构建产物的字符串引号风格不同。
 * @param source - bundle 文本。
 * @param slot - 插槽名。
 * @returns 已声明时为真。
 */
function hasSlotDeclaration(source, slot) {
  const patterns = [`"${slot}":{kind`, `\`${slot}\`:{kind`, `"${slot}": { kind`, `'${slot}':{kind`]
  return patterns.some((pattern) => source.includes(pattern))
}

/**
 * 探测 bundle 是否已经具备本插件需要的两个插槽。
 * @param source - bundle 文本。
 * @returns `{ usage, turn }`。
 */
export function probeSlots(source) {
  return {
    usage: hasSlotDeclaration(source, USAGE_SLOT),
    turn: hasSlotDeclaration(source, TURN_SLOT),
  }
}

/**
 * 补丁对：每条 `[原文, 替换]` 必须唯一匹配。
 *
 * 这些锚点取自宿主 0.2.2-rc.5 的**原始** bundle。若宿主已被其它插件改过，
 * `inspect` 会先识别为 `satisfied` 而不是硬套这些锚点。
 */
const EDITS = [
  [
    'function UsagePill({ useProjection, usePerformanceUsage, t }) {',
    'function UsagePill({ useProjection, usePerformanceUsage, useUsageDetails, renderSlot, t }) {\n\t\t\tconst hasDetails = useUsageDetails((value) => value);',
  ],
  ['if (mode === "compact") return cacheHitText === null', 'if (mode === "compact" && !hasDetails) return cacheHitText === null'],
  [
    'children: exactCount(usage.outputTokens, t) })\n\t\t\t\t\t]',
    `children: exactCount(usage.outputTokens, t) }),\n\t\t\t\t\t\trenderSlot("${USAGE_SLOT}", {})\n\t\t\t\t\t]`,
  ],
  [
    'const statPillInject = () => ({ hooks: { performanceUsage } });',
    `const statPillInject = () => ({ hooks: { performanceUsage } });\n\t\t\tconst usageDetails = {\n\t\t\t\tsubscribe: (fn) => ctx.slots.subscribe("${USAGE_SLOT}", fn),\n\t\t\t\tgetSnapshot: () => ctx.slots.entriesOfSlot("${USAGE_SLOT}").length > 0\n\t\t\t};`,
  ],
  [
    'inject: statPillInject\n\t\t\t\t}, UsagePill);',
    `inject: () => ({ hooks: { performanceUsage, usageDetails } }),\n\t\t\t\t\tchildren: { "${USAGE_SLOT}": { kind: "list", scope: "session" } }\n\t\t\t\t}, UsagePill);`,
  ],
  ['className, extraActions, usageAction, t }) {', 'className, extraActions, usageAction, afterTime, t }) {'],
  ['children: [usageAction, clockEl]', 'children: [usageAction, clockEl, afterTime]'],
  [
    'extraActions: assistantActions,\n\t\t\t\t\tusageAction:',
    `extraActions: assistantActions,\n\t\t\t\t\tafterTime: renderSlot("${TURN_SLOT}", { turnNumber: data.turn }),\n\t\t\t\t\tusageAction:`,
  ],
  [
    '"conversation.chat.turnTail": {\n\t\t\t\t\t\tkind: "list",',
    `"${TURN_SLOT}": { kind: "list", scope: "session", inline: true },\n\t\t\t\t\t"conversation.chat.turnTail": {\n\t\t\t\t\t\tkind: "list",`,
  ],
]

/**
 * 严格替换一次。
 * @param source - 源文本。
 * @param from - 原文。
 * @param to - 替换。
 * @returns 新文本。
 */
function replaceOnce(source, from, to) {
  const index = source.indexOf(from)
  if (index < 0) throw new Error(`锚点缺失：${JSON.stringify(from.slice(0, 60))}`)
  if (index !== source.lastIndexOf(from)) throw new Error(`锚点不唯一：${JSON.stringify(from.slice(0, 60))}`)
  return source.slice(0, index) + to + source.slice(index + from.length)
}

/**
 * 正向应用补丁。
 * @param source - 原始文本。
 * @returns 打补丁后的文本。
 */
export function patch(source) {
  return EDITS.reduce((text, [from, to]) => replaceOnce(text, from, to), source)
}

/**
 * 反向撤销补丁。
 * @param source - 已打补丁的文本。
 * @returns 还原后的文本。
 */
export function unpatch(source) {
  return EDITS.reduceRight((text, [from, to]) => replaceOnce(text, to, from), source)
}

/**
 * 判定一个文件的状态。
 *
 * 四种结果：
 *   satisfied  两个插槽都已存在（可能来自其它插件）——无需改动。
 *   pristine   两个插槽都不存在，且能干净打上补丁。
 *   patched    两个插槽都存在且能反向还原为本补丁的原始镜像。
 *   unknown    其它情形——拒绝改动。
 *
 * @param source - 文件内容。
 * @returns `{ state, pristine?, patched? }`。
 */
export function inspect(source) {
  const slots = probeSlots(source)

  // 两个插槽都在：已满足，不需要也不应该改动。
  if (slots.usage && slots.turn) {
    // 若恰好是本补丁的产物，仍记录原始镜像，供 revert 使用。
    try {
      const pristine = unpatch(source)
      if (patch(pristine) === source) return { state: 'patched', pristine, patched: source }
    } catch {
      /* 不是本补丁的产物，来自其它来源 */
    }
    return { state: 'satisfied' }
  }

  // 只有一个存在：责任不明，拒绝。
  if (slots.usage || slots.turn) {
    throw new Error(
      `只找到一半插槽（usage=${slots.usage}, turn=${slots.turn}）。无法判断另一半由谁负责，拒绝改动。`,
    )
  }

  // 都不存在：尝试打补丁。
  try {
    const patched = patch(source)
    return { state: 'pristine', pristine: source, patched }
  } catch (error) {
    throw new Error(`无法识别该聊天 bundle：${error.message}`)
  }
}

/**
 * 校验文本仍是合法脚本。
 * @param source - 文本。
 */
function assertParses(source) {
  new Script(source, { filename: 'client.js' })
}

/**
 * 解析聊天 bundle 路径。
 * @param argument - 显式路径。
 * @returns 绝对路径。
 */
function resolveChatFile(argument) {
  const base = inputPath(argument)
  if (base.endsWith('.js')) return base
  return join(base, CHAT_FILE)
}

/**
 * 打印状态。
 * @param target - 文件路径。
 * @param image - 已读取的镜像。
 * @param inspected - 判定结果。
 */
function report(target, image, inspected) {
  const label = {
    satisfied: '已满足（两个插槽都已存在，无需改动）',
    pristine: '原始（需要打补丁）',
    patched: '已由本脚本打补丁',
    unknown: '未知',
  }[inspected.state]
  console.log(`目标：${target}`)
  console.log(`当前 SHA-256：${hash(image.source)}`)
  console.log(`状态：${label}`)
  if (inspected.patched !== undefined) console.log(`补丁后 SHA-256：${hash(inspected.patched)}`)
}

/**
 * 主流程。
 */
async function main() {
  const [command = 'verify', argument] = process.argv.slice(2)
  const target = resolveChatFile(argument)

  if (!existsSync(target)) {
    console.error(`找不到聊天 bundle：${target}`)
    console.error('提示：用 DSH_INSTALL_DIR 指定安装目录，或直接传入文件路径。')
    process.exit(2)
  }

  const image = readImage(target)
  const inspected = inspect(image.source)

  // 任何命令都先做解析校验：不能把语法坏掉的 bundle 写回去。
  assertParses(image.source)
  if (inspected.patched !== undefined) assertParses(inspected.patched)

  if (command === 'verify' || command === 'status' || command === 'check') {
    report(target, image, inspected)
    if (inspected.state === 'satisfied') {
      console.log('结论：宿主已具备所需插槽，本插件可直接使用，无需桥接。')
    } else if (inspected.state === 'pristine') {
      console.log('结论：需要打补丁。运行 apply 写入，revert 回滚。')
    } else {
      console.log('结论：补丁已就位。')
    }
    return
  }

  if (command === 'apply') {
    if (inspected.state === 'satisfied') {
      report(target, image, inspected)
      console.log('宿主已具备所需插槽，跳过。')
      return
    }
    if (inspected.state === 'patched') {
      report(target, image, inspected)
      console.log('已经是补丁状态，无需改动。')
      return
    }
    const denial = writePolicy(target, command)
    if (denial !== undefined) {
      console.error(`拒绝写入：${denial}`)
      process.exit(3)
    }
    replaceAtomically(image, inspected.patched)
    console.log(`已打补丁：${target}`)
    console.log('重启 DSH 后生效。回滚：node scripts/bridges/chat.mjs revert')
    return
  }

  if (command === 'revert') {
    if (inspected.state === 'satisfied') {
      report(target, image, inspected)
      console.log('该文件的插槽不是本脚本添加的，不执行回滚以免破坏其它插件。')
      return
    }
    if (inspected.state === 'pristine') {
      report(target, image, inspected)
      console.log('已经是原始状态，无需回滚。')
      return
    }
    const denial = writePolicy(target, command)
    if (denial !== undefined) {
      console.error(`拒绝写入：${denial}`)
      process.exit(3)
    }
    replaceAtomically(image, inspected.pristine)
    console.log(`已回滚：${target}`)
    console.log('重启 DSH 后生效。')
    return
  }

  console.error(`未知命令：${command}`)
  console.error('用法：node scripts/bridges/chat.mjs [verify|status|check|apply|revert] [安装目录或文件]')
  process.exit(2)
}

if (isMain(import.meta.url)) {
  await main()
}
