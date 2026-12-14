'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { limitMessage } from '@/lib/plan';
import { getContext } from '@/lib/context';
import { parsePos } from '@/lib/outfit-layout';

const MAX_ITEMS = 12;
const schema = z.object({
  name: z.string().trim().max(80, 'Use 80 characters or fewer for the name.').default(''),
  notes: z.string().trim().max(500, 'Use 500 characters or fewer for notes.').default(''),
  items: z.array(z.string().uuid()).min(1, 'Add at least one piece.').max(MAX_ITEMS, `An outfit holds up to ${MAX_ITEMS} pieces.`),
  occasionId: z.string().uuid().optional(),
  newOccasion: z.string().trim().max(40, 'Use 40 characters or fewer for an occasion.').default(''),
  weather: z.enum(['warm', 'cold', 'any']).optional(),
  children: z.array(z.string().uuid()).max(20).default([]),
});
const orUndefined = (v: FormDataEntryValue | null) => (v === null || v === '' ? undefined : v);

/** Creates an outfit, or updates one when the form carries its id: its pieces and where they sit, occasion, weather, who. */
export async function saveOutfit(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get('id') || undefined);
  const path = id.success ? `/outfits/${id.data}/edit` : '/outfits/new';
  const fail = (m: string): never => redirect(`${path}?error=${encodeURIComponent(m)}`);
  const parsed = schema.safeParse({
    name: formData.get('name') ?? '', notes: formData.get('notes') ?? '', items: [...new Set(formData.getAll('item').map(String))],
    occasionId: orUndefined(formData.get('occasionId')), newOccasion: formData.get('newOccasion') ?? '', weather: orUndefined(formData.get('weather')),
    children: [...new Set(formData.getAll('child').map(String))],
  });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;
  const ctx = await getContext();

  if (!ctx.plan.premium) return redirect('/outfits?error=' + encodeURIComponent('Making and editing outfits is part of Premium.'));
  if (!ctx.children.length) return fail('Add a child first.');
  if (id.success) {
    const { data: existing } = await ctx.supabase.from('outfits').select('id').eq('id', id.data).maybeSingle();
    if (!existing) return fail('That outfit could not be found.');
  }
  const { data: owned } = await ctx.supabase.from('inventory_items').select('id, category_id').eq('owner_id', ctx.user.id).in('id', v.items);
  if ((owned ?? []).length !== v.items.length) return fail('Some of those pieces could not be found.');
  const childIds = v.children.filter((c) => ctx.children.some((k) => k.id === c));

  // The occasion: one of the account's, or a new one typed in (an existing name is reused).
  let occasionId: string | null = v.occasionId ?? null;
  if (v.newOccasion) {
    const { data: list } = await ctx.supabase.from('outfit_occasions').select('id, name, sort_order');
    const rows = (list ?? []) as { id: string; name: string; sort_order: number }[];
    const same = rows.find((o) => o.name.trim().toLowerCase() === v.newOccasion.toLowerCase());
    if (same) occasionId = same.id;
    else {
      const { data, error } = await ctx.supabase.from('outfit_occasions')
        .insert({ name: v.newOccasion, sort_order: rows.reduce((m, o) => Math.max(m, o.sort_order + 1), 0) }).select('id').single();
      if (error || !data) return fail('We could not add that occasion. Try again.');
      occasionId = data.id as string;
    }
  }

  // No name: the first pieces' item types ("Cardigan + Pants").
  const typeName = new Map(((owned ?? []) as { id: string; category_id: string }[]).map((r) => [r.id, ctx.catById.get(r.category_id)?.name ?? 'Piece']));
  const name = v.name || v.items.slice(0, 3).map((i) => typeName.get(i)).join(' + ').slice(0, 80);
  const row = { name, notes: v.notes || null, occasion_id: occasionId, weather: v.weather ?? null, child_ids: childIds };

  let outfitId = id.success ? id.data : '';
  if (id.success) {
    const { error } = await ctx.supabase.from('outfits').update(row).eq('id', id.data);
    if (error) return fail('We could not save that outfit. Try again.');
    await ctx.supabase.from('outfit_items').delete().eq('outfit_id', id.data);
  } else {
    const { data, error } = await ctx.supabase.from('outfits').insert(row).select('id').single();
    if (error || !data) return fail(limitMessage(error) ?? 'We could not save that outfit. Try again.');
    outfitId = data.id as string;
  }
  const pos = new Map(formData.getAll('pos').map((p) => parsePos(String(p))).filter((p): p is NonNullable<typeof p> => Boolean(p)).map((p) => [p.id, p]));
  const { error: itemsError } = await ctx.supabase.from('outfit_items').insert(v.items.map((item_id, i) => {
    const p = pos.get(item_id);
    return { outfit_id: outfitId, item_id, sort_order: i, pos_x: p?.x ?? null, pos_y: p?.y ?? null, pos_w: p?.w ?? null };
  }));
  if (itemsError) return redirect(`/outfits/${outfitId}?error=${encodeURIComponent('The outfit was saved, but its pieces could not be. Add them again.')}`);
  revalidatePath('/outfits');
  return redirect(`/outfits/${outfitId}?ok=${encodeURIComponent(`${name} saved.`)}`);
}

/** Occasions: rename one, add one, move one up or down, or remove one (its outfits stay, untagged). */
export async function editOccasion(formData: FormData) {
  const ctx = await getContext();
  const back = (error?: string): never => redirect(`/outfits?occasions=1${error ? `&error=${encodeURIComponent(error)}` : ''}`);
  if (!ctx.plan.premium) return back('Occasions are part of Premium.');
  const op = String(formData.get('op') ?? '');
  const id = z.string().uuid().safeParse(formData.get('id'));
  const name = z.string().trim().min(1, 'Give the occasion a name.').max(40, 'Use 40 characters or fewer.').safeParse(formData.get('name') ?? '');
  const { data } = await ctx.supabase.from('outfit_occasions').select('id, name, sort_order').order('sort_order').order('created_at');
  const list = (data ?? []) as { id: string; name: string; sort_order: number }[];
  const clash = (n: string, not?: string) => list.some((o) => o.id !== not && o.name.trim().toLowerCase() === n.toLowerCase());
  if (op === 'add') {
    if (!name.success) return back(name.error.issues[0].message);
    if (clash(name.data)) return back('You already have that occasion.');
    const { error } = await ctx.supabase.from('outfit_occasions').insert({ name: name.data, sort_order: list.length ? list[list.length - 1].sort_order + 1 : 0 });
    if (error) return back('We could not add that occasion. Try again.');
  } else if (!id.success || !list.some((o) => o.id === id.data)) {
    return back('That occasion could not be found.');
  } else if (op === 'rename') {
    if (!name.success) return back(name.error.issues[0].message);
    if (clash(name.data, id.data)) return back('You already have that occasion.');
    const { error } = await ctx.supabase.from('outfit_occasions').update({ name: name.data }).eq('id', id.data);
    if (error) return back('We could not rename that occasion. Try again.');
  } else if (op === 'delete') {
    const { error } = await ctx.supabase.from('outfit_occasions').delete().eq('id', id.data);
    if (error) return back('We could not remove that occasion. Try again.');
  } else if (op === 'up' || op === 'down') {
    const i = list.findIndex((o) => o.id === id.data);
    const j = op === 'up' ? i - 1 : i + 1;
    if (j >= 0 && j < list.length) {
      const order = list.map((o) => o.id);
      [order[i], order[j]] = [order[j], order[i]];
      await Promise.all(order.map((oid, k) => ctx.supabase.from('outfit_occasions').update({ sort_order: k }).eq('id', oid)));
    }
  }
  revalidatePath('/outfits');
  return back();
}

export async function deleteOutfit(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get('id'));
  if (!id.success) return redirect('/outfits?error=' + encodeURIComponent('That outfit could not be found.'));
  const ctx = await getContext();
  const { error } = await ctx.supabase.from('outfits').delete().eq('id', id.data);
  if (error) return redirect('/outfits?error=' + encodeURIComponent('We could not delete that outfit. Try again.'));
  revalidatePath('/outfits');
  return redirect('/outfits?ok=' + encodeURIComponent('Outfit deleted.'));
}

/**
 * One detail of an outfit from its page's pencils: name, occasion, weather, who or notes (the fields named in "fields").
 * Returns an error message, or nothing when saved.
 */
export async function editOutfitField(formData: FormData): Promise<string | undefined> {
  const id = z.string().uuid().safeParse(formData.get('id'));
  if (!id.success) return 'That outfit could not be found.';
  const ctx = await getContext();
  if (!ctx.plan.premium) return 'Editing outfits is part of Premium.';
  const fields = String(formData.get('fields') ?? '').split(',');
  const row: Record<string, unknown> = {};
  if (fields.includes('name')) {
    const n = z.string().trim().min(1, 'Give the outfit a name.').max(80, 'Use 80 characters or fewer.').safeParse(formData.get('name') ?? '');
    if (!n.success) return n.error.issues[0].message;
    row.name = n.data;
  }
  if (fields.includes('notes')) {
    const n = z.string().trim().max(500, 'Use 500 characters or fewer.').safeParse(formData.get('notes') ?? '');
    if (!n.success) return n.error.issues[0].message;
    row.notes = n.data || null;
  }
  if (fields.includes('weather')) {
    const w = String(formData.get('weather') ?? '');
    row.weather = ['warm', 'cold', 'any'].includes(w) ? w : null;
  }
  if (fields.includes('occasionId')) {
    const o = String(formData.get('occasionId') ?? '');
    if (o) {
      const { data } = await ctx.supabase.from('outfit_occasions').select('id').eq('id', o).maybeSingle();
      if (!data) return 'That occasion could not be found.';
    }
    row.occasion_id = o || null;
  }
  if (fields.includes('child')) row.child_ids = formData.getAll('child').map(String).filter((c) => ctx.children.some((k) => k.id === c));
  const { error } = await ctx.supabase.from('outfits').update(row).eq('id', id.data);
  if (error) return 'We could not save that. Try again.';
  revalidatePath('/outfits');
  revalidatePath(`/outfits/${id.data}`);
}

/** A copy of an outfit (same pieces, layout and details), opened in the builder. */
export async function duplicateOutfit(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get('id'));
  if (!id.success) return redirect('/outfits?error=' + encodeURIComponent('That outfit could not be found.'));
  const ctx = await getContext();
  if (!ctx.plan.premium) return redirect('/outfits?error=' + encodeURIComponent('Making outfits is part of Premium.'));
  const { data: o } = await ctx.supabase.from('outfits').select('name, notes, occasion_id, weather, child_ids').eq('id', id.data).maybeSingle();
  if (!o) return redirect('/outfits?error=' + encodeURIComponent('That outfit could not be found.'));
  const { data: links } = await ctx.supabase.from('outfit_items').select('item_id, sort_order, pos_x, pos_y, pos_w').eq('outfit_id', id.data);
  const { data: made, error } = await ctx.supabase.from('outfits')
    .insert({ ...o, name: `${String(o.name).slice(0, 72)} (copy)` }).select('id').single();
  if (error || !made) return redirect(`/outfits/${id.data}?error=${encodeURIComponent(limitMessage(error) ?? 'We could not copy that outfit. Try again.')}`);
  if ((links ?? []).length) await ctx.supabase.from('outfit_items').insert((links ?? []).map((l) => ({ ...l, outfit_id: made.id })));
  revalidatePath('/outfits');
  return redirect(`/outfits/${made.id}/edit`);
}
