import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canWear, handDowns, householdFit, householdProgress, poolTotals, whoCanWear, type HouseholdTiming } from './household';
import { sizeSpans, spanLabel, spansOverlap, type SizeSpan } from './windows';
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
  assert.deepEqual(householdProgress(goals, items, shop, [{ id: 'J', wears: 'any' }]).map(({ pool: _, ...r }) => r), goalProgress(goals, items, shop));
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

test('siblings in a size at different times share the closet: the household needs the larger goal', () => {
  const goals = [{ childId: 'J', categoryId: 'pants', size: 8, target: 6 }, { childId: 'D', categoryId: 'pants', size: 8, target: 4 }];
  const items = [item('a', null, 3, 'pants', 8, 8)];
  const w = [{ id: 'J', wears: 'any' as const }, { id: 'D', wears: 'any' as const }];
  const apart: HouseholdTiming = {
    spans: new Map([['J', { 8: { start: '2027-01-01', end: '2027-07-01', label: '' } }], ['D', { 8: { start: '2029-01-01', end: '2029-07-01', label: '' } }]]),
    from: new Map([['J', 7], ['D', 4]]),
  };
  const p = householdProgress(goals, items, [], w, apart);
  assert.deepEqual(p.map((x) => x.owned), [3, 3]); // each counts the whole closet
  assert.deepEqual(poolTotals(p), { target: 6, owned: 3, incoming: 0, remaining: 3, shared: true });
  // At the same time (twins): goals add up and pieces are split.
  const together: HouseholdTiming = { spans: new Map([['J', apart.spans.get('J')!], ['D', apart.spans.get('J')!]]), from: apart.from };
  const q = householdProgress(goals, items, [], w, together);
  assert.equal(q[0].owned + q[1].owned, 3);
  assert.deepEqual(poolTotals(q), { target: 10, owned: 3, incoming: 0, remaining: 7, shared: false });
  // Past the size: no need.
  const past = householdProgress(goals, items, [], w, { spans: apart.spans, from: new Map([['J', 9], ['D', 4]]) });
  assert.equal(past[0].remaining, 0);
  assert.deepEqual(poolTotals(past), { target: 4, owned: 3, incoming: 0, remaining: 1, shared: false });
});

test('size spans: forecast-free from the birth date, current size starts now, labels carry the year', () => {
  const s = sizeSpans({ forecast: null, today: '2026-11-29', current: 7, born: '2024-10-15', orders: [6, 7, 8] });
  assert.equal(s[6], undefined);
  assert.equal(s[7].start, '2026-11-29');
  assert.equal(s[8].start, '2027-04-15');
  assert.equal(s[7].label, 'Now–Apr ’27');
  assert.equal(spanLabel('2027-11-01', '2028-02-01', false), 'Nov ’27 – Jan ’28');
  assert.equal(spansOverlap(s[8], { start: '2027-08-01', end: '2027-09-01', label: '' }), true);
  assert.equal(spansOverlap(s[8], { start: '2029-08-01', end: '2029-09-01', label: '' }), false);
});

test('next for: every child in the size that gets there first', () => {
  const kids = [
    { id: 'A', name: 'Ann', from: 3, to: 3, wears: 'any' as const },
    { id: 'B', name: 'Bea', from: 3, to: 3, wears: 'any' as const },
    { id: 'C', name: 'Cal', from: 1, to: 1, wears: 'any' as const },
  ];
  const f = householdFit(item('x', null, 1, 'pants', 5, 5), kids);
  assert.equal(f.kind, 'ahead');
  assert.deepEqual(f.kids.map((k) => k.id), ['A', 'B']);
});

test('one swimsuit for 6-24M and three children in it at once (two sizes): two more are needed', () => {
  // A in 9-12M (order 4) now; B and C in 18-24M (order 6) now. One swimsuit fits 6-9M to 18-24M (orders 3 to 6).
  const goals = [
    { childId: 'A', categoryId: 'swim', size: 4, target: 1 },
    { childId: 'B', categoryId: 'swim', size: 6, target: 1 },
    { childId: 'C', categoryId: 'swim', size: 6, target: 1 },
  ];
  const items = [item('suit', null, 1, 'swim', 3, 6)];
  const w = [{ id: 'A', wears: 'any' as const }, { id: 'B', wears: 'any' as const }, { id: 'C', wears: 'any' as const }];
  const now = { start: '2026-11-29', end: '2027-03-01', label: '' };
  const timing: HouseholdTiming = { spans: new Map<string, Record<number, SizeSpan>>([['A', { 4: now }], ['B', { 6: now }], ['C', { 6: now }]]), from: new Map([['A', 4], ['B', 6], ['C', 6]]) };
  const p = householdProgress(goals, items, [], w, timing);
  assert.equal(p.reduce((t, x) => t + x.remaining, 0), 2);
  assert.equal(p.reduce((t, x) => t + x.owned, 0), 1);
  // Later, A grows into a size the older two have left: the same swimsuit is handed down, nothing more needed for it.
  const later: HouseholdTiming = {
    spans: new Map([['A', { 6: { start: '2027-09-01', end: '2028-03-01', label: '' } }], ['B', { 6: now }], ['C', { 6: now }]]),
    from: new Map([['A', 4], ['B', 6], ['C', 6]]),
  };
  const q = householdProgress([{ childId: 'A', categoryId: 'swim', size: 6, target: 1 }, goals[1], goals[2]], items, [], w, later);
  assert.equal(q[0].remaining, 0);
  assert.equal(q[1].remaining + q[2].remaining, 1);
});

test('a line adds up: goal = covered + coming + need, from the pool that needs the most', () => {
  // Twins in 18-24M at once (goal 1 each), the one swimsuit on their brother in 12-18M then; the brother reaches 18-24M later.
  const rows = [
    { childId: 'T', categoryId: 's', size: 6, target: 1, owned: 0, incoming: 0, remaining: 1, pool: 'N,T' },
    { childId: 'N', categoryId: 's', size: 6, target: 1, owned: 0, incoming: 0, remaining: 1, pool: 'N,T' },
    { childId: 'D', categoryId: 's', size: 6, target: 1, owned: 1, incoming: 0, remaining: 0, pool: 'D' },
  ];
  const t = poolTotals(rows);
  assert.deepEqual(t, { target: 2, owned: 0, incoming: 0, remaining: 2, shared: true });
});
