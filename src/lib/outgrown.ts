import type { Ctx } from '@/lib/context';
import { toInventory } from '@/lib/context';
import type { ItemRow } from '@/lib/db';
import { canWear, whoCanWear, type InventoryItem } from '@/lib/domain';

/** The household's pieces in use. */
export async function activeItems(ctx: Ctx): Promise<InventoryItem[]> {
  const { data } = await ctx.supabase.from('inventory_items').select('*').in('child_id', ctx.children.map((c) => c.id)).eq('status', 'active');
  return toInventory((data ?? []) as ItemRow[], ctx);
}

/**
 * Pieces a child has just grown out of (they end below the child's current size, and the child could wear them) that no other
 * child wears now or will grow into.
 */
export function doneWith(ctx: Ctx, childId: string, items: readonly InventoryItem[]): InventoryItem[] {
  const kid = ctx.kids.find((k) => k.id === childId);
  if (!kid || kid.from === null) return [];
  const others = ctx.kids.filter((k) => k.id !== childId);
  return items.filter((i) => i.fitTo !== null && i.fitTo < kid.from! && canWear(kid.wears, i.gender) && (() => {
    const w = whoCanWear(i, others);
    return w.now.length === 0 && w.later.length === 0;
  })());
}
