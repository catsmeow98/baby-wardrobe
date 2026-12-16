import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeUnpack, suggestTag } from './sort-helpers';
import type { SortPiece, SortPrompt } from './sort-types';

const piece = (sizeOrder: number | null, sizeLabel?: string): SortPiece => ({
  item: { id: `p${sizeOrder}`, name: 'Onesie', photoUrl: null, cutout: null, icon: 'onesie', sizeText: sizeLabel ?? '', typeName: 'Onesie' } as SortPiece['item'],
  tags: [],
  sizeOrder,
  sizeLabel,
});

test('stored batch tag: from the sizes in the batch, not the whole question', () => {
  assert.equal(suggestTag([piece(1, '0-3M')]), '0-3M · stored');
  assert.equal(suggestTag([piece(2, '3-6M'), piece(1, '0-3M'), piece(1, '0-3M')]), '0-3M, 3-6M · stored');
  assert.equal(suggestTag([piece(3, '6-9M'), piece(1, '0-3M'), piece(2, '3-6M')]), '0-3M–6-9M · stored');
});

test('stored batch tag: keeps who it is for from the question', () => {
  assert.equal(suggestTag([piece(3, '6-9M')], '0-3M–9-12M · for Georgie'), '6-9M · for Georgie');
  // A question tag without a "for" part still says stored.
  assert.equal(suggestTag([piece(3, '6-9M')], 'winter'), '6-9M · stored');
});

test('stored batch tag: pieces without a size', () => {
  assert.equal(suggestTag([piece(null)]), 'stored');
  assert.equal(suggestTag([], 'x · for Ollie'), 'for Ollie');
});

const prompt = (key: string, kind: SortPrompt['kind'], childIds: string[], qs: string[]): SortPrompt => ({
  key, kind, rowTitle: key, rowNote: `${key} note`, intro: `${key} intro`, childIds,
  questions: qs.map((id) => ({ id, pieces: [], options: [], initial: 'later' }) as unknown as SortPrompt['questions'][number]),
});

test('unpack from storage: one flow for every child', () => {
  assert.equal(mergeUnpack([prompt('s', 'sort', ['a'], ['q'])]), null);
  const one = prompt('u1', 'unpack', ['a'], ['q1']);
  assert.equal(mergeUnpack([one, prompt('s', 'sort', ['a'], ['q'])]), one);
  const m = mergeUnpack([one, prompt('u2', 'unpack', ['b', 'a'], ['q1', 'q2'])])!;
  assert.equal(m.key, 'unpack');
  assert.equal(m.rowTitle, 'Unpack from storage');
  assert.equal(m.rowNote, 'u1 note · u2 note');
  // Question ids stay unique across children.
  assert.deepEqual(m.questions.map((q) => q.id), ['u1:q1', 'u2:q1', 'u2:q2']);
  assert.deepEqual(m.childIds, ['a', 'b']);
});
