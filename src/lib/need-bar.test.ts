import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barParts } from './need-bar';

test('need bar: have, then cart, never past the whole bar', () => {
  assert.deepEqual(barParts(6, 2, 14), { have: 43, cart: 14 });
  assert.deepEqual(barParts(0, 4, 10), { have: 0, cart: 40 });
  assert.deepEqual(barParts(9, 5, 10), { have: 90, cart: 10 });
  assert.deepEqual(barParts(12, 0, 10), { have: 100, cart: 0 });
  assert.deepEqual(barParts(1, 1, 0), { have: 0, cart: 0 });
});
