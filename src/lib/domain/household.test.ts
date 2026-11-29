import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canWear, handDowns, householdFit, householdProgress, whoCanWear } from './household';
import { goalProgress } from './goals';
import type { InventoryItem, ShoppingItem } from './types';

const item = (id: string, gender: string | null, qty = 1, categoryId = 'pants', from = 3, to = 3): InventoryItem =>
  ({ id, childId: 'x', categoryId, quantity: qty, status: 'active', condition: 'good', fitFrom: from, fitTo: to, gender });

test('canWear by gender', () => {
  assert.ok(canWear('any', 'girl'));
  assert.ok(canWear('boy', 'neutral'));
  assert.ok(canWear('boy', null));
  assert.ok(!canWear('boy', 'girl'));
  assert.ok(canWear('girl', 'girl'));
});

test('twins in one size need twice as many, and a piece counts once', () => {
  const goals = [{ childId: 'J', categoryId: 'pants', size: 3, target: 3 }, { childId: 'D', categoryId: 'pants', size: 3, target: 3 }];
  const p = householdProgress(goals, [item('a', null, 4)], [], [{ id: 'J', wears: 'any' }, { id: 'D', wears: 'any' }]);
  assert.deepEqual(p.map((x) => [x.childId, x.owned, x.remaining]), [['J', 2, 1], ['D', 2, 1]]);
  assert.equal(p.reduce((t, x) => t + x.remaining, 0), 2, 'six needed, four owned: two to buy');
});

test('a girl’s piece only counts for a child who wears it', () => {
  const goals = [{ childId: 'J', categoryId: 'pants', size: 3, target: 2 }, { childId: 'D', categoryId: 'pants', size: 3, target: 2 }];
  const items = [item('dress', 'girl', 2), item('plain', 'neutral', 1)];
  const p = householdProgress(goals, items, [], [{ id: 'J', wears: 'girl' }, { id: 'D', wears: 'boy' }]);
  assert.deepEqual(p.map((x) => [x.childId, x.owned, x.remaining]), [['J', 2, 0], ['D', 1, 1]], 'the neutral one goes to Dean');
});

test('pieces on order fill what is left, across children', () => {
  const goals = [{ childId: 'J', categoryId: 'pants', size: 3, target: 2 }, { childId: 'D', categoryId: 'pants', size: 3, target: 2 }];
  const order: ShoppingItem = { id: 's', childId: 'J', categoryId: 'pants', size: 3, needed: 3, ordered: 3, received: 0, status: 'ordered' };
  const p = householdProgress(goals, [item('a', null, 1)], [order], []);
  assert.equal(p.reduce((t, x) => t + x.remaining, 0), 0);
  assert.equal(p.reduce((t, x) => t + x.incoming, 0), 3);
});

test('one child: the same as before', () => {
  const goals = [{ childId: 'J', categoryId: 'pants', size: 3, target: 2 }, { childId: 'J', categoryId: 'pants', size: 4, target: 5 }];
  const items = [item('a', 'girl', 3, 'pants', 3, 4), item('b', null, 1, 'pants', 4, 4)].map((i) => ({ ...i, childId: 'J' }));
  const shop: ShoppingItem[] = [{ id: 's', childId: 'J', categoryId: 'pants', size: 4, needed: 1, ordered: 1, received: 0, status: 'ordered' }];
  assert.deepEqual(householdProgress(goals, items, shop, [{ id: 'J', wears: 'any' }]), goalProgress(goals, items, shop));
});

test('hand-downs: outgrown by the older child, ahead for the younger one', () => {
  const kids = [{ id: 'J', name: 'Juniper', from: 5, to: 5, wears: 'girl' as const }, { id: 'D', name: 'Dean', from: 2, to: 2, wears: 'boy' as const }];
  const items = [
    item('six-nine', null, 2, 'pants', 3, 3), // Juniper is past it, Dean will get there
    item('dress', 'girl', 1, 'pants', 3, 3), // Dean will not wear it
    item('now', null, 1, 'pants', 5, 5), // Juniper wears it now
    { ...item('box', null, 1, 'pants', 2, 2), status: 'stored' as const }, // stored, and Dean fits it now
  ];
  const { store, unpack } = handDowns(items, kids);
  assert.deepEqual([...store.entries()].map(([k, v]) => [k, v.map((i) => i.id)]), [['D', ['six-nine']]]);
  assert.deepEqual([...unpack.entries()].map(([k, v]) => [k, v.map((i) => i.id)]), [['D', ['box']]]);
  assert.deepEqual(whoCanWear(items[2], kids).now.map((k) => k.id), ['J']);
});

test('household fit: fits, between kids, ahead, outgrown, style', () => {
  const kids = [{ id: 'J', name: 'Juniper', from: 5, to: 5, wears: 'girl' as const }, { id: 'D', name: 'Dean', from: 2, to: 2, wears: 'boy' as const }];
  assert.equal(householdFit(item('a', null, 1, 'pants', 5, 5), kids).kind, 'fits');
  const between = householdFit(item('b', null, 1, 'pants', 3, 3), kids);
  assert.deepEqual([between.kind, between.kids.map((k) => k.id)], ['between', ['D']]);
  assert.equal(householdFit(item('c', 'girl', 1, 'pants', 3, 3), kids).kind, 'outgrown', 'Dean will not wear it, Juniper is past it');
  assert.equal(householdFit(item('d', null, 1, 'pants', 7, 7), kids).kind, 'ahead');
  assert.equal(householdFit(item('e', 'girl', 1, 'pants', 1, 1), [kids[1]]).kind, 'style');
});
