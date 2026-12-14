import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoLayout, keepOnBoard, parsePos, placeAll, posField } from './outfit-layout';

const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;

test('auto layout keeps every piece on the board without overlap', () => {
  for (const n of [1, 2, 3, 4, 5, 7, 9]) {
    const ps = autoLayout(Array.from({ length: n }, (_, i) => id(i)));
    for (const p of ps) assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= 1.0001 && p.y + p.w <= 1.0001, `n=${n}`);
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const A = ps[a], B = ps[b];
      assert.ok(A.x + A.w <= B.x + 1e-6 || B.x + B.w <= A.x + 1e-6 || A.y + A.w <= B.y + 1e-6 || B.y + B.w <= A.y + 1e-6, `overlap n=${n}`);
    }
  }
});

test('saved positions win; pieces stay mostly on the board; the form field round-trips', () => {
  const ps = placeAll([id(1), id(2)], new Map([[id(1), { x: 0.5, y: 0.5, w: 0.3 }], [id(2), { x: null, y: null, w: null }]]));
  assert.deepEqual(ps[0], { id: id(1), x: 0.5, y: 0.5, w: 0.3 });
  const off = keepOnBoard({ id: id(1), x: 5, y: -5, w: 3 });
  assert.ok(off.w <= 0.9 && off.x <= 1 - (2 * off.w) / 3 + 1e-9 && off.y >= -off.w / 3 - 1e-9);
  assert.deepEqual(parsePos(posField(ps[0])), ps[0]);
  assert.equal(parsePos('nope:1:2:3'), null);
});
