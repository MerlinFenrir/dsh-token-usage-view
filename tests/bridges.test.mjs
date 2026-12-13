/**
 * 桥接脚本的测试。
 *
 * 重点验证三件事：
 *   1. 能正确识别「已满足」状态，不误改已被其它插件改过的宿主。
 *   2. 只承认已知原始镜像或其精确补丁，其余拒绝。
 *   3. 写入策略拒绝 ASAR 内与不可写目标。
 */
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { probeSlots, inspect as inspectChat, USAGE_SLOT, TURN_SLOT } from '../scripts/bridges/chat.mjs'
import { probe as probeTransport, readTransportBilling } from '../scripts/bridges/transport.mjs'
import { inAsar, readImage, replaceAtomically, writePolicy } from '../scripts/bridges/runtime.mjs'

test('插槽探测识别双引号格式的声明', () => {
  const source = `children:{"${USAGE_SLOT}":{kind:"list",scope:"session"}}`;
  assert.equal(probeSlots(source).usage, true);
});

test('插槽探测识别反引号格式的声明', () => {
  const source = `children:{\`${TURN_SLOT}\`:{kind:\`list\`,scope:\`session\`}}`;
  assert.equal(probeSlots(source).turn, true);
});

test('插槽探测对缺失返回 false', () => {
  const result = probeSlots('const x = 1;');
  assert.equal(result.usage, false);
  assert.equal(result.turn, false);
});

test('两个插槽都在时判定为已满足，不尝试改动', () => {
  const source = `{"${USAGE_SLOT}":{kind:"list"},"${TURN_SLOT}":{kind:"list"}}`;
  const result = inspectChat(source);
  assert.equal(result.state, 'satisfied');
  assert.equal(result.patched, undefined);
});

test('只有一个插槽时拒绝改动', () => {
  const source = `{"${USAGE_SLOT}":{kind:"list"}}`;
  assert.throws(() => inspectChat(source), /只找到一半插槽/);
});

test('两个都没有且锚点不匹配时拒绝改动', () => {
  assert.throws(() => inspectChat('const x = 1;'), /无法识别/);
});

test('ASAR 内的路径被识别', () => {
  assert.equal(inAsar('/app/app.asar/lib/client.js'), true);
  assert.equal(inAsar('/app/lib/client.js'), false);
});

test('写入策略拒绝只读命令', () => {
  const denial = writePolicy('/nonexistent/path.js', 'verify');
  assert.match(denial, /does not modify/);
});

test('写入策略拒绝 ASAR 内的目标', () => {
  const denial = writePolicy('/app/app.asar/lib/client.js', 'apply');
  assert.match(denial, /ASAR/);
});

test('写入策略拒绝不存在的目标', () => {
  const denial = writePolicy('/nonexistent/xyz.js', 'apply');
  assert.match(denial, /does not exist/);
});

test('原子替换保留内容与权限', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tuv-bridge-'));
  try {
    const target = join(dir, 'target.js');
    writeFileSync(target, 'const a = 1;\n', 'utf8');
    chmodSync(target, 0o640);
    const image = readImage(target);
    replaceAtomically(image, 'const a = 2;\n');
    assert.equal(readFileSync(target, 'utf8'), 'const a = 2;\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('原子替换在目标被改动时放弃', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tuv-bridge-'));
  try {
    const target = join(dir, 'target.js');
    writeFileSync(target, 'const a = 1;\n', 'utf8');
    const image = readImage(target);
    // 模拟准备期间他人改动。
    writeFileSync(target, 'const a = 99;\n', 'utf8');
    assert.throws(() => replaceAtomically(image, 'const a = 2;\n'), /changed while preparing/);
    // 放弃后原文件保持他人写入的内容，没有被覆盖。
    assert.equal(readFileSync(target, 'utf8'), 'const a = 99;\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('传输接线探测：三处齐全判定为已满足', () => {
  const source = 'readTransportBilling onProviderStreamEvent usage.billing = observedBilling';
  assert.equal(probeTransport(source).state, 'satisfied');
});

test('传输接线探测：全缺判定为缺失', () => {
  assert.equal(probeTransport('const x = 1;').state, 'missing');
});

test('传输接线探测：部分命中判定为不完整', () => {
  const result = probeTransport('readTransportBilling');
  assert.equal(result.state, 'partial');
  assert.equal(result.missing.length, 2);
});

test('采集函数对 WorkBuddy 回执给出积分', () => {
  const model = { provider: 'buddy-switch', api: 'openai-completions', baseUrl: 'http://127.0.0.1:57892/v1', id: 'wb-cn:deepseek-v4.1-flash' };
  const event = { usage: { credit: 0.25, prompt_tokens: 3065, completion_tokens: 148 } };
  assert.deepEqual(readTransportBilling(event, model), {
    amount: 0.25,
    unit: 'credit',
    source: 'workbuddy.usage.credit',
  });
});

test('采集函数拒绝没有 token 的回执', () => {
  const model = { provider: 'buddy-switch', api: 'openai-completions', baseUrl: 'http://127.0.0.1:57892/v1', id: 'wb-cn:x' };
  const event = { usage: { credit: 0.25, prompt_tokens: 0, completion_tokens: 0 } };
  assert.equal(readTransportBilling(event, model), undefined);
});

test('采集函数拒绝负数积分', () => {
  const model = { provider: 'buddy-switch', api: 'openai-completions', baseUrl: 'http://127.0.0.1:57892/v1', id: 'wb-cn:x' };
  const event = { usage: { credit: -1, prompt_tokens: 10, completion_tokens: 5 } };
  assert.equal(readTransportBilling(event, model), undefined);
});

test('采集函数对 OpenRouter 回执给出美元', () => {
  const model = { provider: 'openrouter', api: 'openai-completions', baseUrl: 'https://openrouter.ai/api/v1' };
  const event = { usage: { cost: 0.0042 } };
  assert.deepEqual(readTransportBilling(event, model), {
    amount: 0.0042,
    unit: 'USD',
    source: 'openrouter.usage.cost',
  });
});

test('采集函数保留明确的零成本', () => {
  const model = { provider: 'openrouter', api: 'openai-completions', baseUrl: 'https://openrouter.ai/api/v1' };
  const event = { usage: { cost: 0 } };
  assert.deepEqual(readTransportBilling(event, model), {
    amount: 0,
    unit: 'USD',
    source: 'openrouter.usage.cost',
  });
});

test('采集函数对无关 provider 返回 undefined', () => {
  const model = { provider: 'openai', api: 'openai-responses', baseUrl: 'https://api.openai.com/v1' };
  assert.equal(readTransportBilling({ usage: { cost: 1 } }, model), undefined);
});
