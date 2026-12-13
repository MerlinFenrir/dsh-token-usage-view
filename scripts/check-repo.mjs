/** 在 Git 检出目录中运行。检查交付范围，不改写源码或构建产物。 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function trackedFiles() {
  return new Set(execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean))
}

const tracked = trackedFiles()
const rules = readFileSync('.gitignore', 'utf8').split('\n')
const allowed = new Set(rules.filter(line => line.startsWith('!/') && !line.endsWith('/')).map(line => line.slice(2)))
const errors = []

function compare(label, expected, actual) {
  for (const file of expected) if (!actual.has(file)) errors.push(label + ' 缺少文件 ' + file)
  for (const file of actual) if (!expected.has(file)) errors.push(label + ' 出现清单外文件 ' + file)
}

compare('Git 与 .gitignore 白名单', allowed, tracked)
for (const file of tracked) {
  const text = readFileSync(file, 'utf8')
  if (text.includes('\r') || !text.endsWith('\n') || /[ \t]+$/m.test(text)) {
    errors.push(file + ' 需要 LF 换行、末尾换行且行尾无空格或制表符')
  }
}

// 使用运行本脚本的 npm，避免在不同平台调用 shell 或依赖网络。
const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const expected = new Set(['package.json', ...manifest.files])
for (const file of expected) {
  if (!tracked.has(file)) errors.push('打包清单中存在未跟踪路径或通配符 ' + file)
}
const [pack] = JSON.parse(execFileSync(process.execPath, [
  process.env.npm_execpath, 'pack', '.', '--dry-run', '--json', '--offline', '--ignore-scripts',
  '--cache', resolve('verification/npm-cache'), '--logs-max=0', '--no-update-notifier',
], { encoding: 'utf8' }))
compare('npm 打包清单', expected, new Set(pack.files.map(file => file.path)))

if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log('Git 文件与格式检查通过，共 %d 个文件，npm 包含 %d 个文件', tracked.size, expected.size)
}
