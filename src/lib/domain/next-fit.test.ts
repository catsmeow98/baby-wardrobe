import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextFitFor, nextFitKids } from './next-fit';

const kids = [
  { id: 'J', name: 'Juniper', from: 5, to: 5, wears: 'any' as const },
  { id: 'D', name: 'Dean', from: 2, to: 3, wears: 'any' as const },
];

test('a size goes to the child it fits now, else the next to grow into it', () => {
  assert.equal(nextFitFor(5, kids)?.id, 'J');
  assert.equal(nextFitFor(3, kids)?.id, 'D', 'Dean is 3-6M to 6-9M');
  assert.equal(nextFitFor(4, kids)?.id, 'D', 'between them: Dean gets there first');
  assert.equal(nextFitFor(8, kids)?.id, 'J', 'above everyone: the oldest is next');
  assert.equal(nextFitFor(0, kids)?.id, 'D', 'below everyone: the youngest');
  assert.equal(nextFitFor(3, [{ ...kids[0], from: null, to: null }]), null);
});

test('a size both twins wear is for both', () => {
  const twins = [{ id: 'A', name: 'Ava', from: 3, to: 3, wears: 'any' as const }, { id: 'B', name: 'Bo', from: 3, to: 4, wears: 'any' as const }];
  assert.deepEqual(nextFitKids(3, twins).map((k) => k.id), ['A', 'B']);
  assert.deepEqual(nextFitKids(4, twins).map((k) => k.id), ['B']);
  assert.deepEqual(nextFitKids(5, twins).map((k) => k.id), ['B'], 'next to grow into it');
});
