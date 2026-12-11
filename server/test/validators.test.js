const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validatePayment } = require('../src/validators/payment');
const { toInt } = require('../src/validators/common');

test('validatePayment accepts whole minor-unit amounts and known methods', () => {
  assert.deepEqual(validatePayment({ amount: '250000', method: 'bank_transfer' }).values, {
    amount: 250000,
    method: 'bank_transfer',
  });
  assert.deepEqual(validatePayment({ amount: 100, method: 'card' }).errors, {});
});

test('validatePayment rejects bad amounts and methods', () => {
  for (const amount of [0, -5, 1.5, '12.50', 'abc', null, undefined, 1e16]) {
    assert.ok(validatePayment({ amount, method: 'card' }).errors.amount, `amount ${amount}`);
  }
  assert.ok(validatePayment({ amount: 100, method: 'cash' }).errors.method);
  assert.ok(validatePayment({}).errors.method);
});

test('toInt only accepts whole numbers', () => {
  assert.equal(toInt('42'), 42);
  assert.equal(toInt(42), 42);
  assert.equal(toInt(' 7 '), 7);
  assert.equal(toInt('4.2'), null);
  assert.equal(toInt('-3'), null);
  assert.equal(toInt(Number.MAX_SAFE_INTEGER + 1), null);
});
