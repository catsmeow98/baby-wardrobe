import type { Ctx } from '@/lib/context';
import { toGoals, toInventory, toShopping } from '@/lib/context';
import type { GoalRow, ItemRow, ShoppingRow } from '@/lib/db';
import { householdProgress, type GoalProgress } from '@/lib/domain';

/**
 * The whole household's closet, goals and shopping, with every child's goal progress worked out together (a piece counts
 * for any child who can wear it, once). Pages show one child's share by filtering on childId.
 */
export async function loadHousehold(ctx: Ctx) {
  const ids = ctx.children.map((c) => c.id);
  const [{ data: itemRows }, { data: goalRows }, { data: shopRows }] = await Promise.all([
    ctx.supabase.from('inventory_items').select('*').in('child_id', ids).order('created_at', { ascending: false }),
    ctx.supabase.from('wardrobe_goals').select('*').in('child_id', ids),
    ctx.supabase.from('shopping_items').select('*').in('child_id', ids).order('created_at', { ascending: false }),
  ]);
  const rows = (itemRows ?? []) as ItemRow[];
  const shopRows_ = (shopRows ?? []) as ShoppingRow[];
  const items = toInventory(rows, ctx);
  const goals = toGoals((goalRows ?? []) as GoalRow[], ctx);
  const shopping = toShopping(shopRows_, ctx);
  const progress: GoalProgress[] = householdProgress(goals, items, shopping, ctx.wearers);
  return { rows, items, goals, shopping, shopRows: shopRows_, progress };
}

/** The first letter of a child's name, for "whose is it" marks. */
export const initialOf = (name: string) => name.trim().charAt(0).toUpperCase() || '?';
