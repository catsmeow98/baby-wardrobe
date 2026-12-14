import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outfitSize, outfitSizeText } from './outfit-size';

const n = (o: number) => ['NB', '0-3M', '3-6M', '6-9M', '9-12M'][o];

test('the size every piece fits', () => {
  const s = outfitSize([[3], [3, 4], [2, 3]]);
  assert.deepEqual(s, { kind: 'range', from: 3, to: 3, unknown: 0 });
  assert.equal(outfitSizeText(s, n), '6-9M');
  assert.equal(outfitSizeText(outfitSize([[3, 4], [3, 4]]), n), '6-9M to 9-12M');
});

test('no shared size: mixed, with the odd pieces out; pieces with no size left out', () => {
  assert.deepEqual(outfitSize([[4], [4], [2]]), { kind: 'mixed', best: 4, odd: [2], unknown: 0 });
  assert.deepEqual(outfitSize([[3], []]), { kind: 'range', from: 3, to: 3, unknown: 1 });
  assert.deepEqual(outfitSize([[], []]), { kind: 'none', unknown: 2 });
});
