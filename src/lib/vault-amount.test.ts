import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { isValidSavingsAmount } from './vault-amount';

test('accepts whole positive naira amounts', () => {
  assert.equal(isValidSavingsAmount(5), true);
  assert.equal(isValidSavingsAmount(1_500_000), true);
});

test('rejects invalid amounts before any savings write', () => {
  for (const value of [0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(isValidSavingsAmount(value), false, String(value));
  }
});
