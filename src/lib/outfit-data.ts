import { toInventory, type Ctx } from '@/lib/context';
import type { ItemRow } from '@/lib/db';
import { householdFit, whoCanWear } from '@/lib/domain';
import { sizeName } from '@/lib/db';
import { signedUrls } from '@/lib/photos';
import { iconForType } from '@/lib/item-icons';

/** An item as the outfit picker and collage show it. */
export interface PickItem {
  id: string;
  name: string;
  typeId: string;
  typeName: string;
  groupId: string;
  /** The item type's icon key (see ItemIcon). */
  icon: string;
  color: string | null;
  photoUrl: string | null;
  /** A cutout photo is a PNG: it is shown whole on a plain tile, not cropped to fill. */
  cutout: boolean;
  /** Why this item may not suit right now, if so. */
  warn: string | null;
  /** Children it fits now, will grow into, and has been outgrown by (ids). */
  now: string[];
  later: string[];
  past: string[];
  /** Its fit sizes, as shown: "6-9M" or "6-9M to 9-12M". */
  sizeText: string | null;
  /** For filtering: the size orders it fits (from…to), its status and gender. */
  sizeOrders?: number[];
  status?: string;
  gender?: string | null;
  /** The closet's fit pill for the household: fits, next for, between, outgrown, nobody's style, unknown (with whose). */
  hf?: { kind: string; kids: string[] };
}

/** Turns closet rows into picker items, with a cover photo link and a warning when the item no longer fits or is not in use. */
export async function pickItems(ctx: Ctx, rows: readonly ItemRow[]): Promise<PickItem[]> {
  if (rows.length === 0) return [];
  const { data: photoData } = await ctx.supabase
    .from('inventory_photos').select('inventory_item_id, storage_path, sort_order').in('inventory_item_id', rows.map((r) => r.id)).order('sort_order');
  const cover = new Map<string, string>();
  for (const p of (photoData ?? []) as { inventory_item_id: string; storage_path: string }[]) if (!cover.has(p.inventory_item_id)) cover.set(p.inventory_item_id, p.storage_path);
  const urls = await signedUrls(ctx.supabase, [...cover.values()]);
  const inv = new Map(toInventory([...rows], ctx).map((i) => [i.id, i]));
  return rows.map((r) => {
    const t = ctx.catById.get(r.category_id);
    // Outgrown by every child (the household's closet), or not in use.
    const fit = inv.get(r.id) ? householdFit(inv.get(r.id)!, ctx.kids).kind : 'unknown';
    const path = cover.get(r.id);
    const i = inv.get(r.id);
    const who = i ? whoCanWear(i, ctx.kids) : { now: [], later: [], past: [] };
    const a = r.fit_from_size_id ? ctx.sizeById.get(r.fit_from_size_id) : undefined;
    const b = r.fit_to_size_id ? ctx.sizeById.get(r.fit_to_size_id) : undefined;
    const sizeText = a && b ? (a.id === b.id ? sizeName(a) : `${sizeName(a)} to ${sizeName(b)}`) : a ? sizeName(a) : b ? sizeName(b) : null;
    return {
      now: who.now.map((k) => k.id),
      later: who.later.map((k) => k.id),
      past: who.past.map((k) => k.id),
      sizeText,
      sizeOrders: a && b ? Array.from({ length: Math.max(0, b.sort_order - a.sort_order + 1) }, (_, k) => a.sort_order + k) : a ? [a.sort_order] : b ? [b.sort_order] : [],
      status: r.status,
      hf: i ? (({ kind, kids }) => ({ kind, kids: kids.map((k) => k.id) }))(householdFit(i, ctx.kids)) : { kind: 'unknown', kids: [] },
      gender: r.gender,
      id: r.id,
      name: r.name,
      typeId: r.category_id,
      typeName: t?.name ?? 'Item',
      groupId: t?.group_id ?? '',
      icon: iconForType(t),
      color: r.color,
      photoUrl: path ? (urls.get(path) ?? null) : null,
      cutout: Boolean(path?.endsWith('.png')),
      warn: r.status !== 'active' ? `Not in use (${r.status})` : fit === 'outgrown' ? 'No longer fits anyone' : null,
    };
  });
}
