/**
 * 来源规则与单位判定的测试。
 *
 * 重点是两条硬约束：
 *   1. 未知来源绝不推断金额。
 *   2. 积分与金额永不混算。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BUILTIN_SOURCE_RULES, builtinUnitOf, resolveSourceUnit, showsAmount } from '../lib/pricing/source.js';

test('内置规则表把 buddy-switch 判为积分', () => {
  assert.equal(builtinUnitOf('buddy-switch'), 'credit');
});

test('内置规则表把 deepseek 两个路由名判为人民币', () => {
  assert.equal(builtinUnitOf('deepseek'), 'CNY');
  assert.equal(builtinUnitOf('deepseek-official'), 'CNY');
});

test('内置规则表把主流海外厂商判为美元', () => {
  for (const provider of ['openai', 'openrouter', 'anthropic', 'google', 'google-vertex', 'groq', 'mistral', 'xai', 'cerebras', 'fireworks', 'together', 'azure', 'perplexity', 'cohere']) {
    assert.equal(builtinUnitOf(provider), 'USD', `${provider} 应为 USD`);
  }
});

test('内置规则表对未知来源返回 null', () => {
  for (const provider of ['my-relay', 'ollama', 'lm-studio', 'some-custom-gateway', '']) {
    assert.equal(builtinUnitOf(provider), null, `${provider} 不应命中规则`);
  }
});

test('规则表只收录三类单位', () => {
  const units = new Set(BUILTIN_SOURCE_RULES.map((rule) => rule.unit));
  assert.deepEqual([...units].sort(), ['CNY', 'USD', 'credit']);
});

test('用户显式配置优先于一切', () => {
  const result = resolveSourceUnit('openai', { overrides: { openai: 'CNY' } });
  assert.deepEqual(result, { unit: 'CNY', origin: 'configured' });
});

test('显式配置可以给未知来源指定单位', () => {
  const result = resolveSourceUnit('my-relay', { overrides: { 'my-relay': 'USD' } });
  assert.deepEqual(result, { unit: 'USD', origin: 'configured' });
});

test('显式配置里的非法值被忽略，回退到后续判定', () => {
  const result = resolveSourceUnit('openai', { overrides: { openai: 'dollars' } });
  assert.deepEqual(result, { unit: 'USD', origin: 'builtin' });
});

test('实报单位优先于内置规则', () => {
  const result = resolveSourceUnit('openai', { reportedUnit: 'CNY' });
  assert.deepEqual(result, { unit: 'CNY', origin: 'reported' });
});

test('实报单位优先于目录单位', () => {
  const result = resolveSourceUnit('my-relay', { reportedUnit: 'credit', catalogUnit: 'USD' });
  assert.deepEqual(result, { unit: 'credit', origin: 'reported' });
});

test('不根据同名模型的目录单位猜测中转网关的计费单位', () => {
  const result = resolveSourceUnit('my-relay', { catalogUnit: 'USD' });
  assert.deepEqual(result, { unit: 'unknown', origin: 'unknown' });
});

test('完全未知的来源返回 unknown，不猜测金额', () => {
  const result = resolveSourceUnit('some-custom-gateway', {});
  assert.deepEqual(result, { unit: 'unknown', origin: 'unknown' });
});

test('unknown 与 token 都不显示金额', () => {
  assert.equal(showsAmount('unknown'), false);
  assert.equal(showsAmount('token'), false);
});

test('积分与金额都显示金额', () => {
  assert.equal(showsAmount('credit'), true);
  assert.equal(showsAmount('USD'), true);
  assert.equal(showsAmount('CNY'), true);
});

test('大小写与小写币种被规范化', () => {
  assert.equal(resolveSourceUnit('x', { overrides: { x: 'usd' } }).unit, 'USD');
  assert.equal(resolveSourceUnit('x', { overrides: { x: ' cny ' } }).unit, 'CNY');
});
