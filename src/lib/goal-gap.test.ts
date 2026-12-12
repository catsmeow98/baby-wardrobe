import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalGap } from './goal-gap';

const SIZES = [0, 1, 2, 3, 4, 5, 6, 7];

test('a gap runs from the size worn now up to the biggest size with goals', () => {
  assert.deepEqual(goalGap([3, 4, 5], 0, SIZES), [0, 1, 2]);
  assert.deepEqual(goalGap([1, 3], 0, SIZES), [0, 2]); // holes too
  assert.deepEqual(goalGap([3, 4], 3, SIZES), []); // nothing below the current size
  assert.deepEqual(goalGap([], 0, SIZES), []); // no goals at all is not a gap
  assert.deepEqual(goalGap([0, 1], 0, SIZES), []); // sizes past the last goal are not a gap
  assert.deepEqual(goalGap([3, 4], 0, SIZES, [0, 1]), [0, 1]); // free plan: only the sizes it can set
});
