import { UPPER, sizeFor } from './forecast';

/**
 * How far a child runs from the size chart, in inches of length, given their length and the size (or range) the parent
 * set. 0 when the chart already agrees. Otherwise the length minus the middle of the set size's range on the chart, so the
 * child sits mid-size there: positive when they wear a smaller size than the chart says, negative for a bigger one.
 */
export function fitOffsetFor(lengthIn: number, from: number, to: number = from): number {
  const chart = sizeFor(lengthIn);
  if (chart >= from && chart <= to) return 0;
  const lower = from === 0 ? UPPER[0] - 2.5 : UPPER[from - 1];
  const upper = UPPER[Math.min(to, UPPER.length - 1)];
  return Math.round((lengthIn - (lower + upper) / 2) * 10) / 10;
}

/**
 * The size a measurement says the child has reached, once it is past the size set on them (to = the top of their range),
 * after allowing for how they run (offset). null while it still fits what is set.
 */
export function driftedSize(lengthIn: number, offset: number, to: number): number | null {
  const s = sizeFor(lengthIn, offset);
  return s > to ? s : null;
}
