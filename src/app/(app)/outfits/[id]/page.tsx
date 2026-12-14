import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { OutfitBoard } from '@/components/outfit-board';
import { loadOccasions } from '@/lib/occasions';
import { initialOf } from '@/lib/household-data';
import { placeAll } from '@/lib/outfit-layout';
import { UpgradeLine } from '@/components/premium';
import { FormMessage } from '@/components/form-message';
import { OutfitBuilder } from '@/components/outfit-builder';
import { sizeName, type ItemRow } from '@/lib/db';
import { pickItems } from '@/lib/outfit-data';
import { deleteOutfit, saveOutfit } from '../actions';

export const metadata: Metadata = { title: 'Edit outfit' };

export default async function EditOutfitPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const ctx = await getContext();
  // Row-level security means another account's outfit comes back empty, exactly like a missing one.
  const { data: outfit } = await ctx.supabase.from('outfits').select('id, child_id, name, notes, occasion_id, weather, child_ids').eq('id', id).maybeSingle();
  if (!outfit) notFound();
  const [{ data: links }, { data: rows }, occasions] = await Promise.all([
    ctx.supabase.from('outfit_items').select('item_id, sort_order, pos_x, pos_y, pos_w').eq('outfit_id', id).order('sort_order'),
    ctx.supabase.from('inventory_items').select('*').eq('owner_id', ctx.user.id).order('created_at', { ascending: false }),
    loadOccasions(ctx),
  ]);
  const items = await pickItems(ctx, (rows ?? []) as ItemRow[]);
  const linkRows = (links ?? []) as { item_id: string; pos_x: number | null; pos_y: number | null; pos_w: number | null }[];
  const known = new Set(items.map((i) => i.id));
  const placed = placeAll(linkRows.map((l) => l.item_id).filter((x) => known.has(x)), new Map(linkRows.map((l) => [l.item_id, { x: l.pos_x, y: l.pos_y, w: l.pos_w }])));
  if (!ctx.plan.premium) {
    // Free: outfits made earlier (on a trial) stay to look at; making and editing them is Premium.
    const byId = new Map(items.map((x) => [x.id, x]));
    return (
      <>
        <h1 className="font-display text-2xl font-bold [overflow-wrap:anywhere]">{outfit.name as string}</h1>
        <FormMessage error={error} />
        {outfit.notes && <p className="text-muted">{outfit.notes as string}</p>}
        <div className="max-w-sm"><OutfitBoard pieces={placed.map((at) => ({ item: byId.get(at.id)!, at }))} /></div>
        <UpgradeLine what="Premium lets you edit outfits and make new ones, and shows which fit each child today." />
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Delete this outfit</summary>
          <form action={deleteOutfit} className="mt-2 flex flex-col gap-2">
            <input type="hidden" name="id" value={id} />
            <p className="text-muted">This deletes the outfit only. The items stay in the closet.</p>
            <div><button className="rounded-lg bg-bad-soft px-3 py-1.5 font-bold text-bad" type="submit">Delete outfit</button></div>
          </form>
        </details>
      </>
    );
  }
  return (
    <>
      <h1 className="font-display text-2xl font-bold">Edit outfit</h1>
      <FormMessage error={error} />
      <OutfitBuilder
        action={saveOutfit}
        items={items}
        groups={ctx.groups.map((g) => ({ id: g.id, name: g.name }))}
        occasions={occasions.map((o) => ({ id: o.id, name: o.name }))}
        kids={ctx.children.map((c) => ({ id: c.id, name: c.name, initial: initialOf(c.name), tone: ctx.toneOf.get(c.id) ?? 0 }))}
        sizes={ctx.sizes.map((z) => ({ order: z.sort_order, name: sizeName(z) }))}
        initial={{ id, name: outfit.name as string, notes: (outfit.notes as string | null) ?? '', pieces: placed,
          occasionId: (outfit.occasion_id as string | null) ?? '', weather: (outfit.weather as string | null) ?? '',
          childIds: ((outfit.child_ids as string[] | null) ?? []).filter((c) => ctx.children.some((k) => k.id === c)) }}
      />
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">Delete this outfit</summary>
        <form action={deleteOutfit} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="id" value={id} />
          <p className="text-muted">This deletes the outfit only. The items stay in the closet.</p>
          <div><button className="rounded-lg bg-bad-soft px-3 py-1.5 font-bold text-bad" type="submit">Delete outfit</button></div>
        </form>
      </details>
    </>
  );
}
