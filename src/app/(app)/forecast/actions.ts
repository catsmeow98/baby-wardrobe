'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { todayIso } from '@/lib/forecast-data';

// Back to the Forecast, on the child the form was for.
const kidQs = (formData: FormData) => { const k = uuid.safeParse(formData.get('childId')); return k.success ? `kid=${k.data}&` : ''; };
const fail = (formData: FormData, m: string): never => redirect(`/forecast?${kidQs(formData)}error=${encodeURIComponent(m)}`);
const ok = (formData: FormData, m: string): never => redirect(`/forecast?${kidQs(formData)}ok=${encodeURIComponent(m)}`);
const refresh = () => ['/forecast', '/survey'].forEach((p) => revalidatePath(p));
const uuid = z.string().uuid();

export async function addMeasurement(formData: FormData) {
  const parsed = z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.'),
      length: z.coerce.number().min(10, 'Enter a length between 10 and 60 inches.').max(60, 'Enter a length between 10 and 60 inches.'),
    })
    .safeParse({ date: formData.get('date'), length: formData.get('length') });
  if (!parsed.success) return fail(formData, parsed.error.issues[0].message);
  const ctx = await getContext();
  // The child picked on the Forecast, else the only or last-picked child.
  const child = ctx.children.find((c) => c.id === formData.get('childId')) ?? ctx.active;
  if (!child) return fail(formData, 'Add a child first.');
  const { date, length } = parsed.data;
  if (date > todayIso()) return fail(formData, 'The measurement date cannot be in the future.');
  if (child.birth_date && date < child.birth_date) return fail(formData, 'The measurement date cannot be before the birth date.');
  const { error } = await ctx.supabase.from('measurements').insert({ child_id: child.id, measured_on: date, length_in: length });
  if (error) return fail(formData, 'We could not save that measurement. Try again.');
  refresh();
  return ok(formData, 'Measurement added.');
}

export async function deleteMeasurement(formData: FormData) {
  const id = uuid.safeParse(formData.get('id'));
  if (!id.success) return fail(formData, 'That measurement could not be found.');
  const ctx = await getContext();
  const { error } = await ctx.supabase.from('measurements').delete().eq('id', id.data);
  if (error) return fail(formData, 'We could not delete that measurement.');
  refresh();
  return ok(formData, 'Measurement deleted.');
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
