import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canEditChild, countedPieces, keptChildOf, limitMessage, planFrom } from './plan';

const now = Date.parse('2026-12-01T12:00:00Z');
test('plans: trial, paid, ended, and no row', () => {
  assert.deepEqual(planFrom({ plan: 'trial', trial_ends_at: '2026-12-04T12:00:00Z', paid_until: null, kept_child_id: null }, now), { tier: 'trial', premium: true, trialDaysLeft: 3, keptChildId: null });
  assert.equal(planFrom({ plan: 'trial', trial_ends_at: '2026-11-30T12:00:00Z', paid_until: null, kept_child_id: null }, now).tier, 'free');
  assert.equal(planFrom({ plan: 'premium', trial_ends_at: null, paid_until: null, kept_child_id: null }, now).premium, true);
  assert.equal(planFrom({ plan: 'premium', trial_ends_at: null, paid_until: '2026-11-01T00:00:00Z', kept_child_id: null }, now).premium, false);
  assert.equal(planFrom(null, now).premium, true);
});
test('free: only the kept child (else the first) can be edited', () => {
  const free = planFrom({ plan: 'free', trial_ends_at: null, paid_until: null, kept_child_id: null }, now);
  assert.equal(canEditChild(free, ['a', 'b'], 'a'), true);
  assert.equal(canEditChild(free, ['a', 'b'], 'b'), false);
  assert.equal(canEditChild({ ...free, keptChildId: 'b' }, ['a', 'b'], 'b'), true);
  assert.equal(limitMessage({ message: 'Free accounts hold 100 closet pieces. Premium has no limit.', hint: 'premium:items' }), 'Free accounts hold 100 closet pieces. Premium has no limit.');
  assert.equal(limitMessage({ message: 'duplicate key' }), null);
});
test('free with several children: only the kept child shows (else the first added)', () => {
  const free = planFrom({ plan: 'free', trial_ends_at: null, paid_until: null, kept_child_id: null }, now);
  assert.equal(keptChildOf(free, ['a', 'b', 'c']), 'a');
  assert.equal(keptChildOf({ ...free, keptChildId: 'c' }, ['a', 'b', 'c']), 'c');
  // A kept child that was deleted falls back to the first.
  assert.equal(keptChildOf({ ...free, keptChildId: 'gone' }, ['a', 'b']), 'a');
  // Everyone shows with one child, or with Premium or a running trial.
  assert.equal(keptChildOf(free, ['a']), null);
  assert.equal(keptChildOf({ ...free, keptChildId: 'b' }, ['a']), null);
  const trial = planFrom({ plan: 'trial', trial_ends_at: '2026-12-04T12:00:00Z', paid_until: null, kept_child_id: 'b' }, now);
  assert.equal(keptChildOf(trial, ['a', 'b']), null);
  assert.equal(canEditChild(trial, ['a', 'b'], 'a'), true);
});
test('free limit: counts pieces by quantity, only those still with the family', () => {
  assert.equal(countedPieces([{ quantity: 3, status: 'active' }, { quantity: 2, status: 'stored' }, { quantity: 1, status: 'daycare' }]), 6);
  assert.equal(countedPieces([{ quantity: 5, status: 'donated' }, { quantity: 4, status: 'sold' }]), 0);
  // No quantity counts as one piece; no status counts as Active.
  assert.equal(countedPieces([{ quantity: null, status: null }, {}]), 2);
  assert.equal(countedPieces([]), 0);
});
