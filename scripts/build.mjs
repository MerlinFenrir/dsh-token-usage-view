/**
 * 把 `src/` 下的模块拼装为 `lib/client.js`。
 *
 * 为什么需要本地构建器：DSH 的客户端 bundle 由仓库内部的 tsdown 工具产出，而
 * 已安装的应用里没有 tsdown、esbuild、rollup 或任何构建包。本脚本用零依赖
 * 达到同一产物契约：模块在 `window.__ModuleLoader__.load({ id, factory })`
 * 包装内拼接，浏览器模块系统正是按这个格式加载。
 *
 * 产物是生成的，绝不手工编辑：`--check` 在 `lib/client.js` 落后于 `src/` 时
 * 以非零码退出，自检脚本也调用它，因此提交的产物不会与源码脱节。
 *
 * 用法：
 *   node scripts/build.mjs          # 写入 lib/client.js
 *   node scripts/build.mjs --check  # 产物过期时失败
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

/** 包名；Host 以这个 id 提供产物。 */
export const CLIENT_ID = 'dsh-token-usage-view'

/**
 * 拼接顺序。所有内容都是工厂闭包内的顶层声明，按此顺序求值，
 * 因此一个模块只能在函数体内引用另一模块的绑定，绝不能在求值时引用。
 */
export const MODULES = [
  '00-boot.js',
  '05-constants.js',
  '10-format.js',
  '15-unit.js',
  '20-usage.js',
  '25-source.js',
  '30-filters.js',
  '32-thresholds.js',
  '36-accounting-cache.js',
  '40-data.js',
  '43-accounting-merge.js',
  '41-threshold-watch.js',
  '42-tree.js',
  '50-css.js',
  '55-locales.js',
  '60-atoms.js',
  '65-charts.js',
  '70-table.js',
  '75-details.js',
  '80-panel.js',
  '85-chat.js',
  '99-apply.js',
]

const BANNER = [
  '// 生成文件 —— 请勿编辑。',
  '// 源码：src/*.js。重新生成：node scripts/build.mjs',
  '// 产物一致性由 scripts/verify.mjs 检查。',
].join('\n')

/**
 * 把模块体缩进到工厂闭包内。
 *
 * 只对非空行加缩进；行尾空白被剥掉，这样重新生成的产物与已部署版本逐字节一致，
 * 不会因为编辑器保存时的行尾空格而产生无意义的差异。
 */
function indent(body) {
  return body
    .split('\n')
    .map((line) => (line === '' ? '' : '\t\t' + line.replace(/[ \t]+$/, '')))
    .join('\n')
}

/** 组装完整的浏览器产物文本。 */
export function build() {
  const body = MODULES.map((name) => readFileSync(join(root, 'src', name), 'utf8').replace(/\s+$/, '')).join('\n\n')
  return [
    BANNER,
    'window.__ModuleLoader__.load({',
    `\tid: ${JSON.stringify(CLIENT_ID)},`,
    '\tfactory: (require) => {',
    '\t\tvar module = { exports: {} };',
    '\t\tvar exports = module.exports;',
    '\t\tObject.defineProperty(exports, Symbol.toStringTag, { value: "Module" });',
    '',
    indent(body),
    '',
    '\t\texports.apply = apply;',
    '\t\texports.inject = inject;',
    '\t\treturn module.exports;',
    '\t},',
    '});',
    '',
  ].join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = join(root, 'lib', 'client.js')
  const next = build()
  if (process.argv.includes('--check')) {
    let current
    try {
      current = readFileSync(target, 'utf8')
    } catch {
      console.error('lib/client.js 不存在；请运行：node scripts/build.mjs')
      process.exit(1)
    }
    if (current !== next) {
      console.error('lib/client.js 已过期；请运行：node scripts/build.mjs')
      process.exit(1)
    }
    console.log(`lib/client.js 是最新的（${MODULES.length} 个模块）`)
  } else {
    writeFileSync(target, next)
    console.log(`已从 ${MODULES.length} 个模块写入 lib/client.js（${next.length} 字节）`)
  }
}
