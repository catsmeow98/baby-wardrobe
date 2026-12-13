/**
 * Goal reminders when a child moves up a size (spec in the playbook's Ideas tab). For each child, the size after the one they
 * wear now ("following"):
 * - No goals: "Set" shows right away. "Remind me later" hides it until 2 months before the move into that size, then
 *   until 1 month before, then a week at a time until goals are set.
 * - Goals set: "Look over" shows 1 month before the move, unless the goals changed in the last 14 days. "Looks good"
 *   clears it for that size.
 */
export interface ReminderRow { child_id: string; size_order: number; snoozed_until: string | null; reviewed_at: string | null }
export type ReminderKind = 'set' | 'review';

const DAY = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/** Whether a reminder shows today, and which kind. `moveDate` is when the child is expected to start that size (null when unknown). */
export function reminderFor(args: {
  today: string;
  moveDate: string | null;
  hasGoals: boolean;
  goalsChanged: string | null; // ISO date the size's goals last changed
  row: ReminderRow | undefined;
}): ReminderKind | null {
  const { today, moveDate, hasGoals, goalsChanged, row } = args;
  if (!hasGoals) return !row?.snoozed_until || row.snoozed_until <= today ? 'set' : null;
  // Within a month: size dates come in whole months from today, and a month can be 31 days.
  if (!moveDate || daysBetween(today, moveDate) > 31) return null;
  if (row?.reviewed_at) return null;
  if (goalsChanged && daysBetween(goalsChanged, today) < 14) return null;
  return 'review';
}

/** "Remind me later": 2 months before the move, then 1 month before, then a week at a time. */
export function snoozeUntil(today: string, moveDate: string | null): string {
  if (moveDate) {
    const left = daysBetween(today, moveDate);
    if (left > 61) return addDays(moveDate, -61);
    if (left > 31) return addDays(moveDate, -30);
  }
  return addDays(today, 7);
}
