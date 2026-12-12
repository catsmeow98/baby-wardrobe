import { monthClass, parseAnswers, displaySize, type MonthClass, type SizeSpan } from '@/lib/domain';

/**
 * When a child's goals were saved, the months each size was expected to be worn are remembered with their survey answers
 * (mo=size:YYYY-MM~YYYY-MM). A new measurement can move those months. When a size now falls in different weather (warm months
 * becoming cold ones, or the other way), its goals were counted for the wrong weather, and Home asks to update them.
 */

const ym = (iso: string) => iso.slice(0, 7);
export const spanKey = (s: SizeSpan) => `${ym(s.start)}~${ym(s.end)}`;

/** The month indexes (0 = January) from a span's start month to its end month. */
const monthsOf = (key: string): number[] => {
  const [a, b] = key.split('~');
  if (!a || !b) return [];
  let y = Number(a.slice(0, 4));
  let m = Number(a.slice(5, 7)) - 1;
  const endY = Number(b.slice(0, 4));
  const endM = Number(b.slice(5, 7)) - 1;
  const out: number[] = [];
  for (let i = 0; i < 24 && (y < endY || (y === endY && m <= endM)); i++) {
    out.push(m);
    m = (m + 1) % 12;
    if (m === 0) y++;
  }
  return out;
};

/** How many months count toward warm and toward cold weather (a mild month half to each). */
function weather(key: string, hot: boolean, cold: boolean, table: readonly MonthClass[] | null) {
  let w = 0;
  let c = 0;
  for (const m of monthsOf(key)) {
    const k = monthClass(m, hot, cold, table);
    if (k === 'warm') w += 1;
    else if (k === 'mild') { w += 0.5; c += 0.5; }
    else c += 1;
  }
  return { w, c };
}

const shortMonths = (key: string) => {
  const [a, b] = key.split('~');
  const f = (x: string) => new Date(`${x}-15T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  return a === b ? f(a) : `${f(a)}–${f(b)}`;
};

export interface SeasonShift { size: number; label: string; was: string; now: string }

/** The remembered months of each size, from saved survey answers. */
export const savedMonths = (surveyAnswers: string | null | undefined): Map<number, string> => {
  const out = new Map<number, string>();
  if (!surveyAnswers) return out;
  for (const v of new URLSearchParams(surveyAnswers).getAll('mo')) {
    const [size, key] = v.split(':');
    if (key && /^\d{4}-\d{2}~\d{4}-\d{2}$/.test(key)) out.set(Number(size), key);
  }
  return out;
};

/**
 * The sizes whose weather has changed since the goals were saved: one that gained or lost warm or cold months altogether, or
 * whose warm or cold months changed by 2 or more. A small shift (a week or two either way) doesn't count. Nothing is returned
 * once the person said "Not now" to these same months (ack).
 */
export function seasonShifts(surveyAnswers: string | null | undefined, spans: Record<number, SizeSpan> | undefined, table: readonly MonthClass[] | null): SeasonShift[] {
  if (!surveyAnswers || !spans) return [];
  const saved = savedMonths(surveyAnswers);
  if (!saved.size) return [];
  const p = new URLSearchParams(surveyAnswers);
  const a = parseAnswers((k) => p.get(k), (k) => p.getAll(k));
  const out: SeasonShift[] = [];
  for (const [size, was] of saved) {
    const span = spans[size];
    if (!span) continue;
    const now = spanKey(span);
    if (now === was) continue;
    const before = weather(was, a.hot, a.cold, table);
    const after = weather(now, a.hot, a.cold, table);
    const kindsChanged = (before.w > 0) !== (after.w > 0) || (before.c > 0) !== (after.c > 0);
    if (kindsChanged || Math.abs(before.w - after.w) >= 2 || Math.abs(before.c - after.c) >= 2) {
      out.push({ size, label: displaySize(size), was: shortMonths(was), now: shortMonths(now) });
    }
  }
  const ack = p.get('moack');
  const sig = out.map((x) => `${x.size}:${spanKey(spans[x.size])}`).join(',');
  return out.length && ack !== sig ? out : [];
}

/** The signature "Not now" stores, so the same shift isn't asked about again (a later measurement that moves it again is). */
export const shiftSignature = (shifts: SeasonShift[], spans: Record<number, SizeSpan>) => shifts.map((x) => `${x.size}:${spanKey(spans[x.size])}`).join(',');
