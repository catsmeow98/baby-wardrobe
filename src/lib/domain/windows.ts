import { dateAtSize, type Forecast } from './forecast';
import { MONTH_NAMES, seasonOfMonth, sizeWindow, SURVEY_SIZES, type Season, type SizeWindow } from './survey';

const SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));
const monthIndex = (iso: string) => Number(iso.slice(5, 7)) - 1;
const yearOf = (iso: string) => Number(iso.slice(0, 4));
const total = (iso: string) => yearOf(iso) * 12 + monthIndex(iso);
const dayBefore = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const yy = (iso: string) => `’${String(yearOf(iso)).slice(2)}`;
const stamp = (iso: string, long: boolean) => `${(long ? MONTH_NAMES : SHORT)[monthIndex(iso)]} ${yy(iso)}`;

/** A month with a two-digit year: "May ’27". */
export const monYY = (iso: string) => `${SHORT[monthIndex(iso)]} ${yy(iso)}`;

/**
 * Months from start to last (both dates in them), with two-digit years: "May ’27", "Jan–May ’28", "May ’27 – Jan ’28".
 * long spells the months out and joins them with "to" for sentences: "January to May ’28".
 */
export function monthSpan(start: string, last: string, long = false): string {
  const name = (iso: string) => (long ? MONTH_NAMES : SHORT)[monthIndex(iso)];
  if (total(last) <= total(start)) return `${name(start)} ${yy(start)}`;
  if (yearOf(start) === yearOf(last)) return long ? `${name(start)} to ${name(last)} ${yy(last)}` : `${name(start)}–${name(last)} ${yy(last)}`;
  return long ? `${name(start)} ${yy(start)} to ${name(last)} ${yy(last)}` : `${name(start)} ${yy(start)} – ${name(last)} ${yy(last)}`;
}

/** One heading for a window: dated windows already name their months ("Now to April 2027"), age-based ones add them. */
export const windowLabel = (w: SizeWindow) => (w.source === 'forecast' ? w.age : `${w.age} · ${w.months}`);

/**
 * A size window built from real dates: the day baby is expected to start the size and the day baby is expected to
 * start the next one. The last day of the window is the day before. A span of 12 months or more is "All year".
 */
export function windowFromDates(startIso: string, endIso: string, isNow = false): SizeWindow & { season: Season } {
  const last = endIso > startIso ? dayBefore(endIso) : startIso;
  const first = monthIndex(startIso);
  const span = total(last) - total(startIso) + 1;
  const mid = (((Math.floor((total(startIso) + total(last)) / 2)) % 12) + 12) % 12;
  const from = isNow ? 'Now' : stamp(startIso, true);
  const age = `${from} to ${stamp(last, true)}`;
  const monthIdx = Array.from({ length: Math.min(span, 12) }, (_, k) => (first + k) % 12);
  const base = { startAge: 0, endAge: 0, age, monthIdx, source: 'forecast' as const, season: seasonOfMonth(mid) };
  if (span >= 12) return { ...base, months: 'All year', short: 'All year' };
  // Dated windows carry two-digit years: "Jan–May ’28", "May ’27 – Jan ’28".
  return { ...base, months: monthSpan(startIso, last, true), short: monthSpan(startIso, last) };
}

/**
 * Windows from the size forecast, for each size the forecast can place. A size is left out (so the age-based guide is
 * used for it) when it is already behind the current size or the forecast does not reach it.
 */
export function forecastWindows(
  f: Forecast | null,
  today: string,
  currentSize: number | null,
  sizes: readonly number[] = SURVEY_SIZES,
): Record<number, SizeWindow & { season: Season }> {
  const out: Record<number, SizeWindow & { season: Season }> = {};
  if (!f) return out;
  const cur = currentSize ?? Math.min(...sizes);
  let prevEnd: string | null = null;
  for (const size of sizes) {
    if (size < cur) continue;
    const isNow = size === cur;
    let start: string | null = isNow ? today : dateAtSize(f, 0, size);
    if (!start) continue;
    // Never skip a size: each starts no earlier than the one before ends.
    if (prevEnd && start < prevEnd) start = prevEnd;
    const end = dateAtSize(f, 0, size + 1);
    // Past the end of the forecast the size's end is unknown: assume the typical length of the size.
    const typical = sizeWindow(0, size);
    const months = Math.max(1, typical.endAge - typical.startAge);
    const fallbackEnd = new Date(Date.UTC(yearOf(start), monthIndex(start) + months, 1)).toISOString().slice(0, 10);
    const until: string = end && end > start ? end : fallbackEnd > start ? fallbackEnd : addMonths(start, 1);
    out[size] = windowFromDates(start, until, isNow);
    prevEnd = until;
  }
  return out;
}

/** When a child is expected to wear a size: start and end dates (end is when the next size starts) and a short label. */
export interface SizeSpan {
  start: string;
  end: string;
  /** "Now–Feb ’27", "Mar–Aug ’28", "Dec ’27 – Jan ’28". */
  label: string;
  /** The forecast put the start in the past (the child is behind the chart's pace): it starts any time now instead. */
  overdue?: boolean;
}

const addMonths = (iso: string, n: number) => {
  const d = new Date(Date.UTC(yearOf(iso), monthIndex(iso) + Math.round(n), Number(iso.slice(8, 10)) || 1));
  return d.toISOString().slice(0, 10);
};
export function spanLabel(start: string, end: string, isNow: boolean): string {
  const last = end > start ? dayBefore(end) : start;
  const a = isNow ? 'Now' : SHORT[monthIndex(start)];
  const b = SHORT[monthIndex(last)];
  if (!isNow && total(last) === total(start)) return `${a} ${yy(start)}`;
  if (isNow || yearOf(start) === yearOf(last)) return `${a}–${b} ${yy(last)}`;
  return `${a} ${yy(start)} – ${b} ${yy(last)}`;
}

/**
 * When a child is expected to wear each size from their current one up: from the size forecast where it reaches, else from
 * the birth (or due) date and typical ages, else from the current size and typical ages counted from today. The current
 * size starts today. Sizes behind the current one are left out.
 */
export function sizeSpans(o: { forecast: Forecast | null; today: string; current: number | null; born: string | null; orders: readonly number[]; chain?: boolean }): Record<number, SizeSpan> {
  const out: Record<number, SizeSpan> = {};
  let prevEnd: string | null = null;
  const age = (s: number) => sizeWindow(0, s);
  for (const s of o.orders) {
    if (o.current !== null && s < o.current) continue;
    const isNow = s === o.current;
    const { startAge, endAge } = age(s);
    let start: string | null = null;
    let end: string | null = null;
    if (o.forecast) {
      start = isNow ? o.today : dateAtSize(o.forecast, 0, s);
      if (start) end = dateAtSize(o.forecast, 0, s + 1) ?? addMonths(start, Math.max(1, endAge - startAge));
    }
    if (!start && o.born) {
      // chain: with a picked size and no forecast, the picked size runs its full typical length from today, whatever the
      // age, and each later size starts where the one before ends and lasts its typical length.
      const after: string | null = o.chain && o.current !== null ? (isNow ? o.today : prevEnd) : null;
      start = after ?? addMonths(o.born, startAge);
      end = after ? addMonths(after, Math.max(1, endAge - startAge)) : addMonths(o.born, endAge);
    }
    if (!start && o.current !== null) {
      // No dates: halfway through the current size today, typical ages after that.
      const cur = age(o.current);
      const mid = (cur.startAge + cur.endAge) / 2;
      start = isNow ? o.today : addMonths(o.today, startAge - mid);
      end = addMonths(o.today, endAge - mid);
    }
    if (!start || !end) continue;
    if (isNow) start = o.today;
    // Never skip a size: each starts no earlier than the one before ends, and never in the past once one is current.
    let overdue = false;
    if (prevEnd && start < prevEnd) { overdue = start <= o.today; start = prevEnd; }
    if (end <= start) end = addMonths(start, 1);
    out[s] = { start, end, label: spanLabel(start, end, isNow), ...(overdue ? { overdue } : {}) };
    prevEnd = end;
  }
  return out;
}

/** Whether two children wear a size at the same time (at least part of a month in common). Unknown counts as yes. */
export const spansOverlap = (a: SizeSpan | undefined, b: SizeSpan | undefined): boolean =>
  !a || !b || (a.start < b.end && b.start < a.end);
