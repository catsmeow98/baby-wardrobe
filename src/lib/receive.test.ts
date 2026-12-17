import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterReceive, defaultMode, fitInRoom, receiveButton } from './receive';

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

test('after receiving: photos now goes straight to the photo flow for the trip', () => {
  assert.equal(afterReceive('photos', '/shopping?tab=orders&ok=old', 't1', 3, 0), `/closet/bulk?trip=t1&back=${encodeURIComponent('/shopping?tab=orders')}`);
});

test('after receiving: without photos, or not yet, goes back with a note', () => {
  const now = new URL(afterReceive('now', '/dashboard?trip=old', 't1', 3, 0), 'https://x');
  assert.equal(now.pathname, '/dashboard');
  assert.equal(now.searchParams.get('trip'), null);
  assert.equal(now.searchParams.get('ok'), '3 pieces added to the closet. Add photos and details anytime from Home.');
  const later = new URL(afterReceive('later', '/shopping?tab=orders', 't1', 0, 1), 'https://x');
  assert.equal(later.searchParams.get('ok'), '1 piece waits under Orders → Received, not in closet.');
  assert.equal(later.searchParams.get('tab'), 'orders');
  // Photos chosen but nothing fit: no photo flow.
  assert.ok(afterReceive('photos', '/shopping', 't1', 0, 4).startsWith('/shopping?ok='));
});

test('receive step 2: default choice and button words', () => {
  assert.equal(defaultMode(null), 'photos');
  assert.equal(defaultMode(5), 'photos');
  assert.equal(defaultMode(0), 'later');
  assert.equal(receiveButton('photos', 9, null), 'Next: photos');
  assert.equal(receiveButton('now', 9, null), 'Add 9 to the closet');
  assert.equal(receiveButton('now', 9, 6), 'Add 6 · 3 wait');
  assert.equal(receiveButton('later', 9, null), 'Mark received');
  assert.equal(receiveButton('photos', 9, 0), 'Mark received');
});
