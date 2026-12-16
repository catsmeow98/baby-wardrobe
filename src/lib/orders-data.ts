import { FREE_LIMITS, countedPieces } from '@/lib/plan';
import type { Ctx } from '@/lib/context';

export interface OrderLine { item: string; categoryId: string; sizeId: string; ordered: number; received: number; status: string; /** Who it is for: every child listed, or just childId. */ childId: string; forIds: string[] }
export interface OrderView { id: string; name: string; orderedAt: string; lines: OrderLine[]; outstanding: number }

/** A child's orders with something still to arrive, oldest first. */
export async function loadOpenOrders(ctx: Ctx, childIds: string[]): Promise<OrderView[]> {
  const { data, error } = await ctx.supabase
    .from('shopping_orders')
    .select('id, name, ordered_at, items:shopping_items(id, child_id, for_child_ids, category_id, size_id, quantity_ordered, quantity_received, status)')
    .eq('owner_id', ctx.user.id)
    .order('ordered_at');
  if (error) {
    console.error('Could not load orders', error);
    return [];
  }
  type Row = { id: string; name: string; ordered_at: string; items: { id: string; child_id: string | null; for_child_ids: string[] | null; category_id: string; size_id: string; quantity_ordered: number; quantity_received: number; status: string }[] };
  return ((data ?? []) as unknown as Row[])
    .map((o) => {
      const lines = o.items
        .filter((i) => i.status !== 'cancelled')
        .map((i) => ({ item: i.id, categoryId: i.category_id, sizeId: i.size_id, ordered: i.quantity_ordered, received: i.quantity_received, status: i.status, childId: i.child_id ?? '', forIds: i.for_child_ids?.length ? i.for_child_ids : i.child_id ? [i.child_id] : [] }));
      const outstanding = lines.reduce((t, l) => t + (['ordered', 'partially_received'].includes(l.status) ? Math.max(0, l.ordered - l.received) : 0), 0);
      return { id: o.id, name: o.name, orderedAt: o.ordered_at, lines, outstanding };
    })
    .filter((o) => o.outstanding > 0);
}

/** Pieces received but not in the closet yet ("Received, add later"), one line per shopping-list line, with its order. */
export interface ParkedLine { item: string; categoryId: string; sizeId: string; parked: number; orderId: string | null; orderName: string | null; orderedAt: string | null }

export async function loadParked(ctx: Ctx): Promise<ParkedLine[]> {
  const { data, error } = await ctx.supabase
    .from('shopping_items')
    .select('id, category_id, size_id, quantity_parked, order_id, updated_at, order:shopping_orders(name, ordered_at)')
    .eq('owner_id', ctx.user.id)
    .gt('quantity_parked', 0)
    .order('updated_at');
  if (error) return []; // before migration 38, or a hiccup: nothing parked
  type Row = { id: string; category_id: string; size_id: string; quantity_parked: number; order_id: string | null; order: { name: string; ordered_at: string } | { name: string; ordered_at: string }[] | null };
  return ((data ?? []) as unknown as Row[]).map((r) => {
    const o = Array.isArray(r.order) ? r.order[0] : r.order;
    return { item: r.id, categoryId: r.category_id, sizeId: r.size_id, parked: r.quantity_parked, orderId: r.order_id, orderName: o?.name ?? null, orderedAt: o?.ordered_at ?? null };
  });
}

/** Room left in the closet on the free plan, in pieces (null = Premium, no limit). */
export async function closetRoom(ctx: Ctx): Promise<number | null> {
  if (ctx.plan.premium) return null;
  const { data } = await ctx.supabase.from('inventory_items').select('quantity, status').eq('owner_id', ctx.user.id);
  const pieces = countedPieces((data ?? []) as { quantity: number | null; status: string | null }[]);
  return Math.max(0, FREE_LIMITS.items - pieces);
}
