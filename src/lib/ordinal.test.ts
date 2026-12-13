import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordinal } from './ordinal';

test('ordinals', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 42, 43, 50, 97, 101, 112].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '42nd', '43rd', '50th', '97th', '101st', '112th']);
});
