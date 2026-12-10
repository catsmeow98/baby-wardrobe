import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canEditChild, limitMessage, planFrom } from './plan.ts';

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
  assert.equal(limitMessage({ message: 'Free accounts hold 100 closet items. Premium has no limit.', hint: 'premium:items' }), 'Free accounts hold 100 closet items. Premium has no limit.');
  assert.equal(limitMessage({ message: 'duplicate key' }), null);
});
