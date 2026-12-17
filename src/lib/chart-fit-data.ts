import type { Ctx } from '@/lib/context';
import { driftedSize, fitOffsetFor } from '@/lib/domain';
import { forecastFor, loadMeasurements } from '@/lib/forecast-data';

type Child = NonNullable<Ctx['active']>;

/** The child's length today: projected from their measurements, else the latest one; null with none. */
export async function lengthNow(ctx: Ctx, child: Child): Promise<{ now: number; latest: number } | null> {
  const m = await loadMeasurements(ctx, child.id);
  if (!m.length) return null;
  const latest = m[m.length - 1].lengthIn;
  const f = forecastFor(ctx, m, 0, child);
  return { now: f?.rows[0]?.mid ?? latest, latest };
}

/** How far the child runs from the chart for the size (range) set on them now; null when there's no length to go by. */
export async function offsetNow(ctx: Ctx, child: Child, from: number, to: number = from): Promise<number | null> {
  const len = await lengthNow(ctx, child);
  return len ? fitOffsetFor(len.now, from, to) : null;
}

/** The size a new measurement says the child has reached past the one set on them (see driftedSize), else null. */
export async function driftOf(ctx: Ctx, child: Child): Promise<number | null> {
  const span = ctx.sizesOf.get(child.id);
  if (!span || span.from === null) return null;
  const len = await lengthNow(ctx, child);
  if (!len) return null;
  return driftedSize(len.latest, Number(child.fit_offset_in ?? 0) || 0, span.to ?? span.from);
}
