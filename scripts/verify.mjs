/**
 * 自检：确认产物与源码一致、契约完整、关键不变量成立。
 *
 * 与测试的分工：测试验证行为，本脚本验证**交付物本身**——
 * 产物是否最新、清单字段是否齐全、语言键是否对齐、图标是否可渲染。
 *
 * 用法：node scripts/verify.mjs
 */
import { readFileSync, existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { createContext, runInContext } from 'node:vm'

import { build, CLIENT_ID, MODULES } from './build.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

let failures = 0
let checks = 0

/**
 * 断言一项检查。
 * @param ok - 是否通过。
 * @param label - 检查项名称。
 * @param detail - 失败时的补充信息。
 */
function check(ok, label, detail) {
  checks += 1
  if (ok) {
    console.log(`  ok   ${label}`)
    return
  }
  failures += 1
  console.log(`  FAIL ${label}${detail === undefined ? '' : `: ${detail}`}`)
}

console.log('# 产物')
const bundlePath = join(root, 'lib', 'client.js')
check(existsSync(bundlePath), 'lib/client.js 存在')
if (existsSync(bundlePath)) {
  const current = readFileSync(bundlePath, 'utf8')
  check(current === build(), 'lib/client.js 与 src/ 一致', '运行 node scripts/build.mjs 刷新')
  check(!current.includes('\r\n'), '产物使用 LF 行尾')
}

console.log('# 模块')
for (const name of MODULES) {
  check(existsSync(join(root, 'src', name)), `src/${name} 存在`)
}

console.log('# 清单')
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
check(manifest.name === CLIENT_ID, `包名与产物 id 一致（${CLIENT_ID}）`, manifest.name)
check(typeof manifest.dsh?.bundle?.patch === 'string', '声明了 dsh.bundle.patch')
check(Array.isArray(manifest.dsh?.client?.inject), '声明了 dsh.client.inject')
check(manifest.dsh?.client?.platform === 'web', 'dsh.client.platform 为 web')
check(existsSync(join(root, manifest.dsh.bundle.patch)), 'patch 文件存在')
check(Array.isArray(manifest.files) && manifest.files.length > 0, 'files 白名单非空')

console.log('# 语言资源')
const localeDir = join(root, 'locale')
for (const name of ['en.json', 'zh.json']) {
  const path = join(localeDir, name)
  check(existsSync(path), `locale/${name} 存在`)
  if (!existsSync(path)) continue
  let meta
  try {
    meta = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    check(false, `locale/${name} 是合法 JSON`, error.message)
    continue
  }
  check(typeof meta?.meta?.title === 'string' && meta.meta.title !== '', `locale/${name} 有 meta.title`)
  check(typeof meta?.meta?.description === 'string' && meta.meta.description !== '', `locale/${name} 有 meta.description`)
}

console.log('# 图标')
const iconPath = join(root, 'icon.svg')
check(existsSync(iconPath), 'icon.svg 存在')
if (existsSync(iconPath)) {
  const icon = readFileSync(iconPath, 'utf8')
  const size = statSync(iconPath).size
  check(size <= 256 * 1024, `图标不超过 256 KiB（${size} 字节）`)
  check(icon.trimStart().startsWith('<svg'), '图标是 SVG')
  check(icon.includes('viewBox'), '图标有 viewBox')
}

console.log('# 产物契约')
{
  let captured = null
  const sandbox = {
    window: { __ModuleLoader__: { load: (definition) => { captured = definition } }, localStorage: { getItem: () => null, setItem: () => {} } },
    console, Date, Math, JSON, Intl, Set, Map, Array, Object, Number, String, Boolean, Symbol, RegExp, Promise,
    document: { createElement: () => ({ setAttribute() {}, remove() {}, textContent: '' }), head: { appendChild() {} } },
  }
  sandbox.globalThis = sandbox
  createContext(sandbox)
  try {
    runInContext(readFileSync(bundlePath, 'utf8'), sandbox)
    check(captured !== null, '产物调用了 __ModuleLoader__.load')
    check(captured?.id === CLIENT_ID, `产物 id 为 ${CLIENT_ID}`, captured?.id)
    const mod = captured?.factory((request) => {
      if (request === 'react') {
        return {
          createElement: () => ({}), Fragment: 'Fragment',
          useMemo: (fn) => fn(), useState: (value) => [typeof value === 'function' ? value() : value, () => {}],
          useEffect: () => {}, useCallback: (fn) => fn, useRef: (value) => ({ current: value }),
          useSyncExternalStore: (_sub, get) => get(),
        }
      }
      if (request === 'react-dom') return { createPortal: (node) => node }
      throw new Error(`unexpected require: ${request}`)
    })
    check(typeof mod?.apply === 'function', '导出 apply 函数')
    check(Array.isArray(mod?.inject), '导出 inject 数组')
    const required = ['slots', 'locale', 'sessions', 'connection']
    for (const service of required) check(mod.inject.includes(service), `inject 包含 ${service}`)
  } catch (error) {
    check(false, '产物可执行', error.message)
  }
}

console.log('# 语言键对齐')
{
  const source = readFileSync(join(root, 'src', '55-locales.js'), 'utf8')
  const zhBlock = source.match(/const zh = \{([\s\S]*?)\n\};/)?.[1] ?? ''
  const enBlock = source.match(/const en = \{([\s\S]*?)\n\};/)?.[1] ?? ''
  const keysOf = (block) => [...block.matchAll(/^\s*'?([\w.]+)'?:/gm)].map((match) => match[1]).sort()
  const zhKeys = keysOf(zhBlock)
  const enKeys = keysOf(enBlock)
  check(zhKeys.length > 0, '中文词典非空')
  check(JSON.stringify(zhKeys) === JSON.stringify(enKeys), '中英词典键集一致', `zh=${zhKeys.length} en=${enKeys.length}`)
  const directKeys = new Set(MODULES.filter(name => name !== '55-locales.js').flatMap(name => {
    const text = readFileSync(join(root, 'src', name), 'utf8')
    return [...text.matchAll(/\bt\(\s*['"]([\w.]+)['"]/g)].map(match => match[1])
  }))
  const missingKeys = [...directKeys].filter(key => !zhKeys.includes(key) || !enKeys.includes(key))
  check(missingKeys.length === 0, '组件直接引用的语言键均存在', missingKeys.join(', '))
}

console.log('')
if (failures === 0) {
  console.log(`全部通过（${checks} 项检查）`)
} else {
  console.log(`${failures} / ${checks} 项检查失败`)
  process.exit(1)
}
