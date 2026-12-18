/**
 * The forecast's months grouped into runs of the same size, for the "Sizes ahead" timeline: each size from the month it
 * starts to the month it ends, as positions along the forecast (0 to 1). Sizes are never skipped: a size the projection
 * jumps over gets no run (it was never the likely size in any month), so callers show the runs as they come.
 */
export function sizeRuns(sizes: readonly number[]): { size: number; from: number; to: number }[] {
  const n = sizes.length;
  if (!n) return [];
  const out: { size: number; from: number; to: number }[] = [];
  let start = 0;
  for (let i = 1; i <= n; i++) {
    if (i === n || sizes[i] !== sizes[start]) {
      out.push({ size: sizes[start], from: start / n, to: i / n });
      start = i;
    }
  }
  return out;
}
