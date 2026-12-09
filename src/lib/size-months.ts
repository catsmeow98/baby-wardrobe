import type { Ctx } from '@/lib/context';
import type { MeasurementRow } from '@/lib/db';
import { forecastWindows, sizeSpans, sizeWindow, type SizeSpan } from '@/lib/domain';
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

/**
 * When every child is expected to wear each size from their current one up (see sizeSpans), with one measurements query
 * for the household. Used to tell which children share a size at the same time and to label sizes with each child's months.
 */
export async function loadSizeSpans(ctx: Ctx): Promise<Map<string, Record<number, SizeSpan>>> {
  const ids = ctx.children.map((c) => c.id);
  const out = new Map<string, Record<number, SizeSpan>>();
  if (!ids.length) return out;
  const { data } = await ctx.supabase.from('measurements').select('id, child_id, measured_on, length_in').in('child_id', ids).order('measured_on');
  const rows = (data ?? []) as MeasurementRow[];
  const orders = ctx.sizes.map((s) => s.sort_order);
  const today = todayIso();
  for (const child of ctx.children) {
    const m = rows.filter((r) => r.child_id === child.id).map((r) => ({ id: r.id, date: r.measured_on, lengthIn: Number(r.length_in) }));
    let f = null;
    try { f = forecastFor(ctx, m, 60, child); } catch { f = null; }
    out.set(child.id, sizeSpans({ forecast: f, today, current: ctx.sizesOf.get(child.id)?.from ?? null, born: child.birth_date ?? child.due_date ?? null, orders }));
  }
  return out;
}

/**
 * The size each child wears now: the one set on the child, or, when the forecast (or age) says they've moved past it, the
 * size they're in today. Free accounts plan this size and the next one, so the window moves up as the child grows.
 */
export function nowSizeOf(ctx: Ctx, spans: Map<string, Record<number, SizeSpan>>, childId: string, today = todayIso()): number | null {
  const set = ctx.sizesOf.get(childId)?.from ?? null;
  const sp = spans.get(childId);
  const byDate = sp ? Object.entries(sp).filter(([, v]) => v && v.start <= today && v.end >= today).map(([k]) => Number(k)).sort((a, b) => a - b)[0] : undefined;
  const found = [set, byDate ?? null].filter((x): x is number => x !== null);
  return found.length ? Math.max(...found) : null;
}

/** The sizes a free account plans: the current one and the next (Newborn and 0-3M when unknown). */
export const freeSizes = (now: number | null, all: readonly number[]): number[] => {
  const from = now ?? all[0];
  return all.filter((s) => s >= from).slice(0, 2);
};
