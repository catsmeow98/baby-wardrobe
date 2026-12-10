import type { Ctx } from '@/lib/context';
import { toGoals, toInventory, toShopping } from '@/lib/context';
import type { GoalRow, ItemRow, ShoppingRow } from '@/lib/db';
import { householdProgress, type GoalProgress } from '@/lib/domain';
import { loadSizeSpans } from '@/lib/size-months';

/**
 * The whole household's closet, goals and shopping, with every child's goal progress worked out together (see
 * householdProgress: children in a size at the same time split its pieces, children at different times each count them all). Pages show one child's share by filtering on childId.
 */
export async function loadHousehold(ctx: Ctx) {
  const ids = ctx.children.map((c) => c.id);
  const [{ data: itemRows }, { data: goalRows }, { data: shopRows }, spans] = await Promise.all([
    ctx.supabase.from('inventory_items').select('*').eq('owner_id', ctx.user.id).order('created_at', { ascending: false }),
    ctx.supabase.from('wardrobe_goals').select('*').in('child_id', ids),
    ctx.supabase.from('shopping_items').select('*').eq('owner_id', ctx.user.id).order('created_at', { ascending: false }),
    // When each child wears each size: for sharing between children, and for how soon a need comes up.
    loadSizeSpans(ctx),
  ]);
  const rows = (itemRows ?? []) as ItemRow[];
  const shopRows_ = (shopRows ?? []) as ShoppingRow[];
  const items = toInventory(rows, ctx);
  const goals = toGoals((goalRows ?? []) as GoalRow[], ctx);
  const shopping = toShopping(shopRows_, ctx);
  // Children who wear a size at the same time share its pieces; at different times, pieces are handed down.
  const from = new Map(ctx.children.map((c) => [c.id, ctx.sizesOf.get(c.id)?.from ?? null]));
  const progress: GoalProgress[] = householdProgress(goals, items, shopping, ctx.wearers, ctx.children.length > 1 ? { spans, from } : undefined);
  return { rows, items, goals, shopping, shopRows: shopRows_, progress, spans: spans as Map<string, Record<number, import('@/lib/domain').SizeSpan>> };
}

/** The first letter of a child's name, for "whose is it" marks. */
export const initialOf = (name: string) => name.trim().charAt(0).toUpperCase() || '?';
