'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getContext } from '@/lib/context';

const fail = (m: string): never => redirect(`/brands?brandError=${encodeURIComponent(m)}`);
const ok = (m: string): never => redirect(`/brands?brandOk=${encodeURIComponent(m)}`);
const refresh = () => ['/brands', '/forecast', '/closet', '/survey', '/dashboard'].forEach((p) => revalidatePath(p));
const uuid = z.string().uuid();
const name = z.string().trim().min(1, 'Enter a brand name.').max(80, 'Use 80 characters or fewer.');
const DUPLICATE = '23505';

export async function addBrand(formData: FormData) {
  const n = name.safeParse(formData.get('name'));
  if (!n.success) return fail(n.error.issues[0].message);
  const ctx = await getContext();
  // How a brand runs comes from fit ratings on its items, not a number set by hand.
  const { error } = await ctx.supabase.from('brands').insert({ name: n.data, owner_id: ctx.user.id, size_offset: 0 });
  if (error) return fail(error.code === DUPLICATE ? `You already have a brand called ${n.data}.` : 'We could not add that brand.');
  refresh();
  return ok(`${n.data} added.`);
}

export async function updateBrand(formData: FormData) {
  const id = uuid.safeParse(formData.get('id'));
  const n = name.safeParse(formData.get('name'));
  if (!id.success) return fail('That brand could not be found.');
  if (!n.success) return fail(n.error.issues[0].message);
  const ctx = await getContext();
  // Row-level security only lets the owner change a brand, so a shared brand matches no rows.
  const { data, error } = await ctx.supabase.from('brands').update({ name: n.data }).eq('id', id.data).select('id');
  if (error) return fail(error.code === DUPLICATE ? `You already have a brand called ${n.data}.` : 'We could not save that brand.');
  if (!data?.length) return fail('That brand cannot be changed.');
  refresh();
  return ok('Brand saved.');
}

export async function deleteBrand(formData: FormData) {
  const id = uuid.safeParse(formData.get('id'));
  if (!id.success) return fail('That brand could not be found.');
  const ctx = await getContext();
  // Items that used the brand keep everything else and simply show no brand.
  const { data, error } = await ctx.supabase.from('brands').delete().eq('id', id.data).select('id');
  if (error || !data?.length) return fail('We could not delete that brand.');
  refresh();
  return ok('Brand deleted. Its items now have no brand.');
}

/** Moves every item of one brand to another (a duplicate such as "Carters" and "Carter's"), then deletes the first if it is yours. */
export async function mergeBrand(formData: FormData) {
  const from = uuid.safeParse(formData.get('id'));
  const to = uuid.safeParse(formData.get('into'));
  if (!from.success || !to.success || from.data === to.data) return fail('Choose another brand to merge into.');
  const ctx = await getContext();
  const ids = ctx.children.map((c) => c.id);
  const { error } = await ctx.supabase.from('inventory_items').update({ brand_id: to.data }).eq('brand_id', from.data).in('child_id', ids);
  if (error) return fail('We could not move those items.');
  await ctx.supabase.from('brands').delete().eq('id', from.data);
  refresh();
  return ok('Brands merged.');
}

/** A fit rating on one item, from the brand's rating list: -1 ran small, 0 true to size, 1 ran large, or null to clear. */
export async function rateFit(itemId: unknown, value: unknown): Promise<string | undefined> {
  const id = uuid.safeParse(itemId);
  const v = z.union([z.literal(-1), z.literal(0), z.literal(1), z.null()]).safeParse(value);
  if (!id.success || !v.success) return 'That rating could not be saved.';
  const ctx = await getContext();
  const { data, error } = await ctx.supabase.from('inventory_items').update({ fit_feedback: v.data }).eq('id', id.data).select('id');
  if (error || !data?.length) return 'That rating could not be saved.';
  ['/brands', '/forecast', '/closet'].forEach((p) => revalidatePath(p));
}
