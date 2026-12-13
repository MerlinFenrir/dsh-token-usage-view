/** 浏览器侧汇总单位判定。通过 VM 执行 Client 源码片段。 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/15-unit.js', import.meta.url), 'utf8');
const { isCurrency, isCredit, isSummable } = runInNewContext(`${source}\n;({ isCurrency, isCredit, isSummable });`);

test('三字母大写代码识别为金额', () => {
  assert.equal(isCurrency('USD'), true);
  assert.equal(isCurrency('CNY'), true);
  assert.equal(isCurrency('EUR'), true);
});

test('非三字母大写不识别为金额', () => {
  assert.equal(isCurrency('usd'), false);
  assert.equal(isCurrency('US'), false);
  assert.equal(isCurrency('USDD'), false);
  assert.equal(isCurrency('credit'), false);
  assert.equal(isCurrency(''), false);
  assert.equal(isCurrency(null), false);
});

test('credit 识别为积分', () => {
  assert.equal(isCredit('credit'), true);
  assert.equal(isCredit('CREDIT'), false);
  assert.equal(isCredit('USD'), false);
});

test('只有积分与金额可汇总', () => {
  assert.equal(isSummable('USD'), true);
  assert.equal(isSummable('credit'), true);
  assert.equal(isSummable('unknown'), false);
  assert.equal(isSummable('token'), false);
});
