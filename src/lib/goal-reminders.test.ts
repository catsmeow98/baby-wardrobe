import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reminderFor, snoozeUntil } from './goal-reminders';

const base = { today: '2027-01-01', moveDate: '2027-05-01', hasGoals: false, goalsChanged: null, row: undefined };
const row = (o: Partial<{ snoozed_until: string | null; reviewed_at: string | null }>) => ({ child_id: 'c', size_order: 5, snoozed_until: null, reviewed_at: null, ...o });

test('no goals: shows right after moving up, then after each snooze runs out', () => {
  assert.equal(reminderFor(base), 'set');
  assert.equal(reminderFor({ ...base, row: row({ snoozed_until: '2027-03-01' }) }), null);
  assert.equal(reminderFor({ ...base, today: '2027-03-01', row: row({ snoozed_until: '2027-03-01' }) }), 'set');
});

test('remind me later: 2 months before, then 1 month before, then weekly', () => {
  assert.equal(snoozeUntil('2027-01-01', '2027-05-01'), '2027-03-01');
  assert.equal(snoozeUntil('2027-03-01', '2027-05-01'), '2027-04-01');
  assert.equal(snoozeUntil('2027-04-01', '2027-05-01'), '2027-04-08');
  assert.equal(snoozeUntil('2027-04-28', '2027-05-01'), '2027-05-05');
  assert.equal(snoozeUntil('2027-01-01', null), '2027-01-08');
  // A short size (moving up again in 40 days) skips the 2-month step.
  assert.equal(snoozeUntil('2027-01-01', '2027-02-10'), '2027-01-11');
});

test('goals set: a review 1 month before the move, not if changed in the last 2 weeks, gone after Looks good', () => {
  const g = { ...base, hasGoals: true, goalsChanged: '2026-12-01' };
  assert.equal(reminderFor(g), null);
  assert.equal(reminderFor({ ...g, today: '2027-04-02' }), 'review');
  assert.equal(reminderFor({ ...g, today: '2027-04-02', goalsChanged: '2027-03-25' }), null);
  assert.equal(reminderFor({ ...g, today: '2027-04-02', row: row({ reviewed_at: '2027-04-02T10:00:00Z' }) }), null);
  assert.equal(reminderFor({ ...g, moveDate: null }), null);
});

test('a move one whole month away counts, even across a 31-day month', () => {
  assert.equal(reminderFor({ today: '2026-12-13', moveDate: '2027-01-13', hasGoals: true, goalsChanged: '2026-11-23', row: undefined }), 'review');
  assert.equal(reminderFor({ today: '2026-12-12', moveDate: '2027-01-13', hasGoals: true, goalsChanged: '2026-11-23', row: undefined }), null);
});
