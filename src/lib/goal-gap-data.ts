import { cookies } from 'next/headers';
import type { Ctx } from './context';
import { SURVEY_SIZES } from './domain';
import { gapCookie, gapSignature, goalGap } from './goal-gap';
import { freeSizes, loadSizeSpans, nowSizeOf } from './size-months';
import { canEditChild } from './plan';

/** A child's gap in goals (see goalGap), unless "Leave empty" was picked for this same gap; null when there is none. */
export async function gapFor(ctx: Ctx, childId: string): Promise<{ gap: number[]; smallest: number } | null> {
  // After Premium ends, only the kept child's goals can change.
  if (!canEditChild(ctx.plan, ctx.children.map((c) => c.id), childId)) return null;
  const { data } = await ctx.supabase.from('wardrobe_goals').select('size_id, target_quantity').eq('child_id', childId).gt('target_quantity', 0);
  const goalSizes = [...new Set(((data ?? []) as { size_id: string }[]).map((g) => ctx.orderOf.get(g.size_id)).filter((n): n is number => n !== undefined))];
  const from = ctx.sizesOf.get(childId)?.from ?? 0;
  const allowed = ctx.plan.premium ? undefined : freeSizes(nowSizeOf(ctx, await loadSizeSpans(ctx), childId), SURVEY_SIZES);
  const gap = goalGap(goalSizes, from, SURVEY_SIZES, allowed);
  if (!gap.length) return null;
  if ((await cookies()).get(gapCookie(childId))?.value === gapSignature(gap)) return null;
  return { gap, smallest: Math.min(...goalSizes.filter((s) => s > gap[0])) };
}
