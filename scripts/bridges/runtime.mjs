/**
 * 桥接运行时：改宿主安装文件的公共设施。
 *
 * 本模块只做三件事，每件都刻意保守：
 *
 *   1. **定位**：从 `dsh` 的 bin 或 `DSH_INSTALL_DIR` 找到安装根目录。
 *   2. **策略**：拒绝 ASAR 内、符号链接、不可写目录——避免在只读或打包环境里
 *      留下半成品。
 *   3. **原子替换**：写临时文件、fsync、保留权限与属主、再 rename；
 *      替换前再次校验目标未被他人改动。
 *
 * 所有桥接脚本共用这里，因此安全策略只有一处实现。
 *
 * @module dsh-token-usage-view/bridges/runtime
 */
import {
  accessSync, closeSync, constants, existsSync, fchmodSync, fchownSync, fstatSync, fsyncSync,
  lstatSync, openSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** DSH CLI 包名。 */
export const CLI = '@deepseek-ai/dsh';

/** DSH 桌面运行时包名。 */
export const DESKTOP = '@deepseek-ai/dsh-desktop-runtime';

/**
 * 从可执行文件位置反推安装根目录。
 * @returns 安装根目录，或 undefined。
 */
function discoverRoot() {
  // 桌面环境：优先用 Electron 的 resources 路径。
  const electron = globalThis.process?.resourcesPath;
  if (typeof electron === 'string' && electron !== '') {
    const candidate = resolve(electron, '..');
    if (existsSync(join(candidate, 'node_modules', CLI))) return candidate;
  }
  // CLI 环境：从 dsh 的 bin 反推。
  const entry = globalThis.process?.argv?.[1];
  if (typeof entry === 'string' && entry !== '') {
    const bin = basename(entry);
    const roots = [resolve(dirname(entry), '..'), join(entry, 'node_modules', CLI)];
    if (bin === '.bin') roots.push(resolve(entry, '..', CLI));
    for (const root of roots) if (existsSync(join(root, 'node_modules', CLI)) || existsSync(join(root, 'lib'))) return root;
  }
  return undefined;
}

/** 安装根目录；可用环境变量覆盖，便于测试与多实例。 */
export const DEFAULT_ROOT = globalThis.process?.env?.DSH_INSTALL_DIR || globalThis.process?.env?.DSH_INSTALL_ROOT || discoverRoot();

/**
 * 解析一个安装路径。
 * @param argument - 显式路径，或省略以用默认根。
 * @returns 绝对路径。
 */
export function inputPath(argument) {
  const path = argument || DEFAULT_ROOT;
  if (path === undefined) throw new Error('找不到 DSH 安装目录；请传入路径或设置 DSH_INSTALL_DIR');
  return resolve(path);
}

/**
 * 路径是否位于 ASAR 归档内。
 * @param target - 路径。
 * @returns 在 ASAR 内时为真。
 */
export function inAsar(target) {
  return /[\\/]app\.asar[\\/]/.test(target);
}

/**
 * 判断是否可作为写入目标，返回拒绝原因。
 *
 * 先判命令类型再碰文件系统：只读命令不应因为路径不存在而抛错，
 * 它只需要说明「本命令不修改安装」。
 * @param target - 目标文件。
 * @param command - 命令名；非 apply/revert 一律只读。
 * @returns 拒绝原因，或 undefined 表示允许。
 */
export function writePolicy(target, command) {
  const mutates = command === 'apply' || command === 'revert';
  if (!mutates) return 'this command does not modify the installation';
  if (inAsar(target)) return 'target is inside an ASAR archive; unpack the installation first';
  let canonical;
  try {
    canonical = realpathSync(target);
  } catch {
    return `target does not exist: ${target}`;
  }
  if (relative(target, canonical) !== '') return `linked installation path is diagnostic-only: ${target}`;
  try {
    accessSync(target, constants.W_OK);
    accessSync(dirname(target), constants.W_OK);
  } catch {
    return 'target and containing directory must be writable';
  }
  return undefined;
}

/**
 * 读取一个待改文件。
 * @param target - 目标文件。
 * @returns `{ target, source, meta, bytes }`。
 */
export function readImage(target) {
  const meta = lstatSync(target);
  if (!meta.isFile()) throw new Error(`expected a regular non-symlink file at ${target}`);
  const bytes = readFileSync(target);
  const source = bytes.toString('utf8');
  if (!Buffer.from(source).equals(bytes)) throw new Error(`invalid UTF-8 in ${target}`);
  return { target, source, meta, bytes };
}

/**
 * 原子替换文件内容。
 *
 * 顺序是关键：写临时文件 → fsync → 校验目标未变 → 改权限属主 → rename。
 * 任何一步失败都不会留下半个文件。
 * @param image - `readImage` 的返回值。
 * @param after - 新内容。
 */
export function replaceAtomically({ target, bytes, meta }, after) {
  writePolicy(target, 'apply');
  const temp = join(dirname(target), `.bridge-${randomUUID()}.tmp`);
  let published = false;
  try {
    const fd = openSync(temp, 'wx', meta.mode & 0o7777);
    try {
      writeFileSync(fd, after, 'utf8');
      fsyncSync(fd);
      // 保留属主与权限：宿主文件通常属于特定用户，改了会导致加载失败。
      fchmodSync(fd, meta.mode & 0o7777);
      try {
        fchownSync(fd, meta.uid, meta.gid);
      } catch {
        /* 非 root 时无权改属主；沿用当前用户即可 */
      }
      const now = fstatSync(fd);
      if (now.uid !== meta.uid || now.gid !== meta.gid) {
        throw new Error(`ownership could not be preserved for ${target}`);
      }
    } finally {
      closeSync(fd);
    }
    // 替换前最后一次校验：如果文件在准备期间被改动，放弃而不是覆盖。
    const current = lstatSync(target);
    if (current.size !== meta.size || current.mtimeMs !== meta.mtimeMs || !readFileSync(target).equals(bytes)) {
      throw new Error(`target changed while preparing the patch: ${target}`);
    }
    renameSync(temp, target);
    published = true;
  } finally {
    if (!published) {
      try {
        unlinkSync(temp);
      } catch {
        /* 临时文件可能未创建 */
      }
    }
  }
}

/**
 * 是否作为主模块直接运行。
 * @param metaUrl - `import.meta.url`。
 * @returns 直接运行时为真。
 */
export function isMain(metaUrl) {
  return globalThis.process?.argv?.[1] === fileURLToPath(metaUrl);
}
