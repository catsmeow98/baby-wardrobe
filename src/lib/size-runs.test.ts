import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sizeRuns } from './size-runs';

test('sizes ahead: months grouped into runs along the timeline', () => {
  assert.deepEqual(sizeRuns([5, 5, 5, 6, 6, 6, 6, 7]), [
    { size: 5, from: 0, to: 3 / 8 }, { size: 6, from: 3 / 8, to: 7 / 8 }, { size: 7, from: 7 / 8, to: 1 },
  ]);
  assert.deepEqual(sizeRuns([4]), [{ size: 4, from: 0, to: 1 }]);
  assert.deepEqual(sizeRuns([]), []);
});
