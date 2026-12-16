import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitInRoom } from './receive';

test('receiving: no limit puts everything in the closet', () => {
  assert.deepEqual(fitInRoom([3, 2, 5], null), [3, 2, 5]);
});

test('receiving: what fits goes in, in list order', () => {
  assert.deepEqual(fitInRoom([3, 2, 5], 4), [3, 1, 0]);
  assert.deepEqual(fitInRoom([3, 2, 5], 10), [3, 2, 5]);
  assert.deepEqual(fitInRoom([3, 2, 5], 5), [3, 2, 0]);
});

test('receiving: a full closet takes nothing now', () => {
  assert.deepEqual(fitInRoom([3, 2], 0), [0, 0]);
  assert.deepEqual(fitInRoom([], 0), []);
});
