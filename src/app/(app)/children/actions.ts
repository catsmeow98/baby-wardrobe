'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { sizeName } from '@/lib/db';
import { childSchema } from '@/lib/validation/children';
import { safeNext } from '@/lib/auth/redirect';
import { limitMessage } from '@/lib/plan';
import { getContext } from '@/lib/context';
import { MAX_AGE_MONTHS, ageMonths, lengthAt, sizeFor } from '@/lib/domain/forecast';
import { driftedSize, fitOffsetFor } from '@/lib/domain/chart-fit';
import { lengthNow, offsetNow } from '@/lib/chart-fit-data';

const backToSettings = (error?: string): never => redirect(error ? `/settings?s=children&error=${encodeURIComponent(error)}` : '/settings?s=children');
const back = backToSettings;
const refresh = () => ['/settings', '/dashboard', '/closet', '/goals', '/shopping', '/forecast', '/survey', '/welcome'].forEach((p) => revalidatePath(p));

export async function createChild(formData: FormData) {
  // Where to go afterward, for example back to survey suggestions. Only same-site paths are accepted.
  const dest = formData.get('next') ? safeNext(String(formData.get('next'))) : null;
  // From the setup guide, problems show there too.
  const fail = (m: string): never => redirect(dest?.startsWith('/welcome') ? `${dest}${dest.includes('?') ? '&' : '?'}error=${encodeURIComponent(m)}`
    : `/settings?s=children&add=1&error=${encodeURIComponent(m)}${dest ? `&next=${encodeURIComponent(dest)}` : ''}`);
  const parsed = childSchema.safeParse({
    name: formData.get('name'),
    birthDate: formData.get('birthDate'),
    currentSizeId: formData.get('currentSizeId'),
    growthReference: formData.get('growthReference'),
    wears: formData.get('wears'),
    dueDate: formData.get('dueDate'),
    color: formData.get('color'),
  });
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  // An optional first length, with the day it was measured (today unless changed).
  const rawLength = String(formData.get('length') ?? '').trim();
  const measuredOn = String(formData.get('measuredOn') ?? '').trim() || new Date().toISOString().slice(0, 10);
  let length: number | null = null;
  if (rawLength) {
    length = Number(rawLength);
    if (!Number.isFinite(length) || length < 10 || length > 60) return fail('Enter a length between 10 and 60 inches.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(measuredOn)) return fail('Enter a valid measurement date.');
    if (measuredOn > new Date().toISOString().slice(0, 10)) return fail('The measurement date cannot be in the future.');
    if (parsed.data.birthDate && measuredOn < parsed.data.birthDate) return fail('The measurement date cannot be before the birth date.');
  }

  const supabase = await createClient();
  // No size picked (the setup guide doesn't ask): start from the size their length fits, or, with no length, the size a
  // typical child their age wears. Without it the survey and goals had no size to start from.
  let sizeId = parsed.data.currentSizeId ?? null;
  // A size picked with a length: how far they run from the chart (0 when the size came from the length).
  let fitOffset: number | null = null;
  if (sizeId && length !== null) {
    const order = (await getContext()).orderOf.get(sizeId);
    if (order !== undefined) fitOffset = fitOffsetFor(length, order);
  }
  if (!sizeId && parsed.data.birthDate) {
    const ref = parsed.data.growthReference ?? (parsed.data.wears === 'girl' ? 'girls' : parsed.data.wears === 'boy' ? 'boys' : null);
    const age = ageMonths(parsed.data.birthDate, new Date().toISOString().slice(0, 10));
    const typical = age >= 0 && age <= MAX_AGE_MONTHS
      ? (ref === 'girls' || ref === 'boys' ? lengthAt(ref, age, 0) : (lengthAt('girls', age, 0) + lengthAt('boys', age, 0)) / 2)
      : null;
    const len = length ?? typical;
    if (len !== null) sizeId = (await getContext()).sizeByOrder.get(sizeFor(len))?.id ?? null;
  }
  // owner_id defaults to auth.uid() in the database, and row-level security rejects anything else.
  const { data: made, error } = await supabase.from('children').insert({
    name: parsed.data.name,
    birth_date: parsed.data.birthDate ?? null,
    current_size_id: sizeId,
    // No chart picked: follow what they wear (girls or boys).
    growth_reference: parsed.data.growthReference ?? (parsed.data.wears === 'girl' ? 'girls' : parsed.data.wears === 'boy' ? 'boys' : null),
    wears: parsed.data.wears,
    due_date: parsed.data.birthDate ? null : (parsed.data.dueDate ?? null),
    color: parsed.data.color ?? null,
    ...(fitOffset !== null ? { fit_offset_in: fitOffset } : {}),
  }).select('id').single();
  if (error) return fail(limitMessage(error) ?? 'We could not save that. Check the size and try again.');
  if (length !== null) {
    const { error: mErr } = await supabase.from('measurements').insert({ child_id: (made as { id: string }).id, measured_on: measuredOn, length_in: length });
    if (mErr) { refresh(); return redirect(`/settings?s=children&added=${(made as { id: string }).id}&error=${encodeURIComponent('Child added, but the length was not saved. Add it on Forecast.')}`); }
  }
  refresh();
  // Next: set up their goals (the survey, or a sibling's goals), unless the form was sent from elsewhere.
  return dest ? redirect(dest) : redirect(`/settings?s=children&added=${(made as { id: string }).id}`);
}

export async function updateChild(formData: FormData) {
  // From the setup guide (next=/welcome…): back there, messages included.
  const guide = formData.get('next') ? safeNext(String(formData.get('next'))) : null;
  const back = (error?: string): never => (guide?.startsWith('/welcome')
    ? redirect(`${guide}${guide.includes('?') ? '&' : '?'}${error ? `error=${encodeURIComponent(error)}` : 'ok=Saved.'}`)
    : backToSettings(error));
  const id = z.string().uuid().safeParse(formData.get('id'));
  const parsed = childSchema.safeParse({
    name: formData.get('name'),
    birthDate: formData.get('birthDate'),
    currentSizeId: formData.get('currentSizeId'),
    currentSizeToId: formData.get('currentSizeToId'),
    growthReference: formData.get('growthReference'),
    wears: formData.get('wears'),
    dueDate: formData.get('dueDate'),
    color: formData.get('color'),
  });
  if (!id.success) return back('That child could not be found.');
  if (!parsed.success) return back(parsed.error.issues[0].message);
  const supabase = await createClient();
  const [{ data: before }, { data: sizes }] = await Promise.all([
    supabase.from('children').select('current_size_id, current_size_to_id').eq('id', id.data).maybeSingle(),
    supabase.from('sizes').select('id, sort_order'),
  ]);
  const orderOf = new Map(((sizes ?? []) as { id: string; sort_order: number }[]).map((s) => [s.id, s.sort_order]));
  // A "to" size only means something above the bottom size; anything else is saved as a single size.
  const fromO = parsed.data.currentSizeId ? orderOf.get(parsed.data.currentSizeId) : undefined;
  const toO = parsed.data.currentSizeToId ? orderOf.get(parsed.data.currentSizeToId) : undefined;
  const sizeTo = fromO !== undefined && toO !== undefined && toO > fromO ? parsed.data.currentSizeToId! : null;
  const { error } = await supabase
    .from('children')
    .update({
      name: parsed.data.name,
      birth_date: parsed.data.birthDate ?? null,
      current_size_id: parsed.data.currentSizeId ?? null,
      current_size_to_id: sizeTo,
      growth_reference: parsed.data.growthReference ?? null,
      wears: parsed.data.wears,
      color: parsed.data.color ?? null,
      // Once born, the due date no longer matters.
      due_date: parsed.data.birthDate ? null : (parsed.data.dueDate ?? null),
    })
    .eq('id', id.data);
  if (error) return back('We could not save those changes. Try again.');
  // A new size: work out again how far they run from the chart, so the forecast follows the size set.
  if (fromO !== undefined && (before?.current_size_id !== parsed.data.currentSizeId || (before?.current_size_to_id ?? null) !== sizeTo)) {
    const ctx = await getContext();
    const child = ctx.allChildren.find((c) => c.id === id.data);
    const off = child ? await offsetNow(ctx, child, fromO, sizeTo ? orderOf.get(sizeTo) ?? fromO : fromO) : null;
    await supabase.from('children').update({ fit_offset_in: off }).eq('id', id.data);
  }
  refresh();
  // A bigger current size usually means some clothes no longer fit: offer to tidy them (see the Account page).
  const was = before?.current_size_id ? orderOf.get(before.current_size_id) : undefined;
  const now = parsed.data.currentSizeId ? orderOf.get(parsed.data.currentSizeId) : undefined;
  if (!guide?.startsWith('/welcome') && was !== undefined && now !== undefined && now > was) return redirect(`/settings?s=children&outgrown=${id.data}`);
  return back();
}

export async function deleteChild(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get('id'));
  if (!id.success) return back('That child could not be found.');
  const supabase = await createClient();
  // Deleting a child removes their goals and measurements; clothes, shopping lines and orders belong to the account and stay (migration 33).
  const { error } = await supabase.from('children').delete().eq('id', id.data);
  if (error) return back('We could not remove that child. Try again.');
  refresh();
  return back();
}

/** Copies every goal one child has (all sizes) to another, where the other has none for that item type and size. */
export async function copySiblingGoals(formData: FormData) {
  const from = z.string().uuid().safeParse(formData.get('from'));
  const to = z.string().uuid().safeParse(formData.get('to'));
  if (!from.success || !to.success || from.data === to.data) return back('Choose whose goals to copy.');
  const supabase = await createClient();
  const [{ data: src }, { data: have }] = await Promise.all([
    supabase.from('wardrobe_goals').select('category_id, size_id, target_quantity').eq('child_id', from.data),
    supabase.from('wardrobe_goals').select('category_id, size_id').eq('child_id', to.data),
  ]);
  const taken = new Set(((have ?? []) as { category_id: string; size_id: string }[]).map((g) => `${g.category_id}|${g.size_id}`));
  const rows = ((src ?? []) as { category_id: string; size_id: string; target_quantity: number }[])
    .filter((g) => !taken.has(`${g.category_id}|${g.size_id}`))
    .map((g) => ({ child_id: to.data, category_id: g.category_id, size_id: g.size_id, target_quantity: g.target_quantity }));
  if (rows.length) {
    const { error } = await supabase.from('wardrobe_goals').insert(rows);
    if (error) return back('We could not copy those goals. Try again.');
  }
  refresh();
  return redirect(`/settings?s=children&gap=${to.data}&ok=${encodeURIComponent(rows.length ? `Copied ${rows.length} goal${rows.length === 1 ? '' : 's'}.` : 'Nothing to copy: those goals were already there.')}`);
}

/**
 * The answer to "Ophelia measures like 9-12M. Has she moved up?": moved up sets the size the measurement says; still
 * keeps the size set and updates how far they run from the chart, so the question doesn't come back until they drift a
 * whole size again.
 */
export async function answerDrift(childId: string, answer: 'up' | 'stay'): Promise<{ go?: string; error?: string }> {
  const id = z.string().uuid().safeParse(childId);
  const up = answer === 'up';
  if (!id.success) return { error: 'That child could not be found.' };
  const ctx = await getContext();
  const child = ctx.children.find((c) => c.id === id.data);
  const span = ctx.sizesOf.get(id.data);
  const len = child ? await lengthNow(ctx, child) : null;
  if (!child || !span || span.from === null || !len) return { error: 'That child could not be found.' };
  const from = span.from;
  const top = span.to ?? from;
  const offset = Number(child.fit_offset_in ?? 0) || 0;
  let update: Record<string, unknown>;
  if (up) {
    const to = driftedSize(len.latest, offset, top) ?? top + 1;
    const size = ctx.sizeByOrder.get(to);
    if (!size) return { error: 'That size could not be found.' };
    update = { current_size_id: size.id, current_size_to_id: null, fit_offset_in: fitOffsetFor(len.now, to) };
  } else {
    update = { fit_offset_in: fitOffsetFor(len.now, from, top) };
  }
  const supabase = await createClient();
  const { error } = await supabase.from('children').update(update).eq('id', id.data);
  if (error) return { error: 'That could not be saved. Try again.' };
  refresh();
  // Moved up: offer to sort what no longer fits, as when the size changes in Settings.
  return up ? { go: `/settings?s=children&outgrown=${id.data}` } : {};
}

/** Changes just the child's current size (from the forecast); works out again how far they run from the chart. */
export async function setChildSize(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get('child'));
  const size = z.string().uuid().safeParse(formData.get('size'));
  const backTo = safeNext(String(formData.get('back') ?? '/forecast'), '/forecast');
  const go = (q: string): never => redirect(`${backTo}${backTo.includes('?') ? '&' : '?'}${q}`);
  if (!id.success || !size.success) go(`error=${encodeURIComponent('Pick a size.')}`);
  const ctx = await getContext();
  const child = ctx.children.find((c) => c.id === id.data);
  const order = ctx.orderOf.get(size.data!);
  if (!child || order === undefined) go(`error=${encodeURIComponent('That size could not be found.')}`);
  const off = await offsetNow(ctx, child!, order!);
  const supabase = await createClient();
  const { error } = await supabase.from('children').update({ current_size_id: size.data, current_size_to_id: null, fit_offset_in: off }).eq('id', id.data!);
  if (error) go(`error=${encodeURIComponent('We could not change the size. Try again.')}`);
  refresh();
  const name = ctx.sizeByOrder.get(order!);
  go(`ok=${encodeURIComponent(`${child!.name} is now in ${name ? sizeName(name) : 'that size'}. The forecast follows it from here.`)}`);
}
