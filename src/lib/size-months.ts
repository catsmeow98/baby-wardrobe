import type { Ctx } from '@/lib/context';
import { forecastWindows, sizeWindow } from '@/lib/domain';
import { forecastFor, loadMeasurements, todayIso } from '@/lib/forecast-data';

/**
 * The months the active child is expected to wear each size (by size order), such as "Oct-Feb", for showing next to sizes.
 * From the size forecast when there is one; otherwise from the birth month and typical ages. Sizes already behind the
 * current one, and every size when there is no birth date, are left out.
 */
export async function loadSizeMonths(ctx: Ctx, child: Ctx['active'] = ctx.active): Promise<Record<number, string>> {
  if (!child) return {};
  const f = forecastFor(ctx, await loadMeasurements(ctx, child.id), 60, child);
  const orders = ctx.sizes.map((s) => s.sort_order);
  const current = ctx.sizesOf.get(child.id)?.from ?? null;
  const windows = forecastWindows(f, todayIso(), current, orders);
  // From the birth month, or for a baby on the way, the due month.
  const born = child.birth_date ?? child.due_date ?? null;
  const birthMonth = born ? Number(born.slice(5, 7)) - 1 : null;
  const out: Record<number, string> = {};
  for (const o of orders) {
    if (current !== null && o < current) continue;
    const short = windows[o]?.short ?? (birthMonth !== null ? sizeWindow(birthMonth, o).short : undefined);
    if (short) out[o] = short;
  }
  return out;
}
