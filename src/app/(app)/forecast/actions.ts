'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { todayIso } from '@/lib/forecast-data';

const back = (qs: string): never => redirect(`/forecast${qs}`);
const fail = (m: string): never => back(`?error=${encodeURIComponent(m)}`);
const ok = (m: string): never => back(`?ok=${encodeURIComponent(m)}`);
const refresh = () => ['/forecast', '/survey'].forEach((p) => revalidatePath(p));
const uuid = z.string().uuid();

export async function addMeasurement(formData: FormData) {
  const parsed = z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.'),
      length: z.coerce.number().min(10, 'Enter a length between 10 and 60 inches.').max(60, 'Enter a length between 10 and 60 inches.'),
    })
    .safeParse({ date: formData.get('date'), length: formData.get('length') });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const ctx = await getContext();
  const child = ctx.active;
  if (!child) return fail('Add a child first.');
  const { date, length } = parsed.data;
  if (date > todayIso()) return fail('The measurement date cannot be in the future.');
  if (child.birth_date && date < child.birth_date) return fail('The measurement date cannot be before the birth date.');
  const { error } = await ctx.supabase.from('measurements').insert({ child_id: child.id, measured_on: date, length_in: length });
  if (error) return fail('We could not save that measurement. Try again.');
  refresh();
  return ok('Measurement added.');
}

export async function deleteMeasurement(formData: FormData) {
  const id = uuid.safeParse(formData.get('id'));
  if (!id.success) return fail('That measurement could not be found.');
  const ctx = await getContext();
  const { error } = await ctx.supabase.from('measurements').delete().eq('id', id.data);
  if (error) return fail('We could not delete that measurement.');
  refresh();
  return ok('Measurement deleted.');
}

export async function clearRatings(formData: FormData) {
  const id = uuid.safeParse(formData.get('id'));
  const toBrands = (k: 'brandError' | 'brandOk', m: string): never => redirect(`/brands?${k}=${encodeURIComponent(m)}`);
  if (!id.success) return toBrands('brandError', 'That brand could not be found.');
  const ctx = await getContext();
  const { error } = await ctx.supabase.from('inventory_items').update({ fit_feedback: null }).eq('brand_id', id.data);
  if (error) return toBrands('brandError', 'We could not clear those ratings.');
  refresh();
  revalidatePath('/closet');
  revalidatePath('/brands');
  return toBrands('brandOk', 'Ratings cleared.');
}
