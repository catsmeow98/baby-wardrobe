import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seasonShifts, shiftSignature } from './season-shift';
import type { SizeSpan } from './domain';

const span = (start: string, end: string): SizeSpan => ({ start, end, label: '' });
const saved = 'mo=4:2027-08~2027-11&mo=2:2027-01~2027-05';

test('a size moved into different weather is flagged; small shifts and unchanged sizes are not', () => {
  const spans = { 4: span('2027-06-01', '2027-09-20'), 2: span('2027-01-10', '2027-05-25') };
  assert.deepEqual(seasonShifts(saved, spans, null), [{ size: 4, label: '9-12M', was: 'Aug–Nov ’27', now: 'Jun–Sep ’27' }]);
  // One month later at the end: not enough to ask.
  assert.deepEqual(seasonShifts(saved, { 4: span('2027-08-20', '2027-12-02') }, null), []);
  // Nothing remembered (goals saved before months were kept): nothing to compare.
  assert.deepEqual(seasonShifts('laundry=3', spans, null), []);
});

test('Not now hides the same shift, and a later move asks again', () => {
  const spans = { 4: span('2027-06-01', '2027-09-20') };
  const sig = shiftSignature(seasonShifts(saved, spans, null), spans);
  assert.deepEqual(seasonShifts(`${saved}&moack=${sig}`, spans, null), []);
  assert.equal(seasonShifts(`${saved}&moack=${sig}`, { 4: span('2027-01-05', '2027-04-20') }, null).length, 1);
});
