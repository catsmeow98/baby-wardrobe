'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { activeItems, doneWith } from '@/lib/outgrown';
import { revalidatePath } from 'next/cache';
import { removeAllPhotos, removeOrphanPhotos } from '@/lib/photos';
import { fetchMonthClasses } from '@/lib/weather';

const stop = (m: string): never => redirect(`/settings?error=${encodeURIComponent(m)}`);

/** Permanently deletes the signed-in account and everything it owns. The person must type DELETE. */
export async function deleteAccount(formData: FormData) {
  if (String(formData.get('confirm') ?? '').trim() !== 'DELETE') return stop('Type DELETE in capital letters to confirm.');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return redirect('/login');

  // Files first: deleting the account removes database rows but not the files behind them.
  if (!(await removeAllPhotos(supabase, user.id))) return stop('We could not remove your photos, so nothing was deleted. Try again.');
  const { error } = await supabase.rpc('delete_my_account');
  if (error) return stop('We could not delete your account. Nothing else was changed. Try again.');
  await supabase.auth.signOut().catch(() => undefined);
  return redirect(`/login?message=${encodeURIComponent('Your account and all of its data were deleted.')}`);
}

/** Removes photo files no item uses. Safe to run any time; recent uploads are left alone. */
export async function cleanupPhotos() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect('/login');
  const n = await removeOrphanPhotos(supabase, user.id);
  if (n === null) return stop('We could not finish the cleanup. Nothing that is in use was touched. Try again.');
  return redirect(`/settings?s=data&ok=${encodeURIComponent(n === 0 ? 'No unused photo files found.' : `Removed ${n} unused photo file${n === 1 ? '' : 's'}.`)}`);
}

/**
 * After a size increase: mark active items that no longer fit as outgrown or stored, for the sizes below the new current size.
 * In a shared closet, pieces another child wears now or will grow into are left alone (Home offers to pack those away).
 */
export async function markOutgrown(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get('childId'));
  const mode = z.enum(['outgrown', 'stored']).safeParse(formData.get('mode'));
  if (!id.success || !mode.success) return stop('Choose what to do with the old items.');
  const ctx = await getContext();
  const ids = doneWith(ctx, id.data, await activeItems(ctx)).map((i) => i.id);
  if (ids.length) {
    const { error } = await ctx.supabase.from('inventory_items').update({ status: mode.data }).in('id', ids);
    if (error) return stop('We could not update those items. Try again.');
  }
  for (const p of ['/closet', '/goals', '/dashboard', '/shopping']) revalidatePath(p);
  return redirect(`/settings?s=children&ok=${encodeURIComponent(mode.data === 'outgrown' ? 'Marked as outgrown.' : 'Moved to stored.')}`);
}

const done = (m: string, section = ''): never => redirect(`/settings?${section ? `s=${section}&` : ''}ok=${encodeURIComponent(m)}`);
const fail = (m: string, section = ''): never => redirect(`/settings?${section ? `s=${section}&` : ''}error=${encodeURIComponent(m)}`);

/** Whether photo backgrounds are removed as photos are added. */
export async function savePhotoSettings(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect('/login');
  const on = formData.get('removeBackground') === 'on';
  const { error } = await supabase.from('user_settings').upsert({ owner_id: user.id, remove_background: on, updated_at: new Date().toISOString() }, { onConflict: 'owner_id' });
  if (error) return stop('We could not save that setting. Try again.');
  revalidatePath('/closet');
  return done(on ? 'Backgrounds will be removed from new photos.' : 'Backgrounds will be kept on new photos.', 'photos');
}

const place = z.object({
  label: z.string().trim().min(1).max(120),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

/** Saves a place and works out how each month feels there. Only the place name, a rounded location and twelve labels are kept. */
export async function saveLocation(formData: FormData) {
  const p = place.safeParse({ label: formData.get('label'), latitude: formData.get('latitude'), longitude: formData.get('longitude') });
  if (!p.success) return stop('That place could not be used. Search again.');
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect('/login');
  let months;
  try {
    months = await fetchMonthClasses(p.data.latitude, p.data.longitude);
  } catch {
    return stop('We could not look up the weather just now. Try again in a minute.');
  }
  if (!months) return stop('There is not enough weather history for that place. Try a larger nearby town.');
  const round = (n: number) => Math.round(n * 100) / 100;
  const { error } = await supabase.from('user_settings').upsert(
    { owner_id: user.id, place_name: p.data.label, latitude: round(p.data.latitude), longitude: round(p.data.longitude), month_classes: months, updated_at: new Date().toISOString() },
    { onConflict: 'owner_id' },
  );
  if (error) return stop('We could not save that place. Try again.');
  for (const path of ['/survey', '/settings']) revalidatePath(path);
  return redirect(`/settings?s=location&moved=1&ok=${encodeURIComponent(`Location set to ${p.data.label}.`)}`);
}

export async function clearLocation() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return redirect('/login');
  const { error } = await supabase.from('user_settings').upsert(
    { owner_id: user.id, place_name: null, latitude: null, longitude: null, month_classes: null, updated_at: new Date().toISOString() },
    { onConflict: 'owner_id' },
  );
  if (error) return stop('We could not remove the location. Try again.');
  for (const path of ['/survey', '/settings']) revalidatePath(path);
  return done('Location removed.', 'location');
}

const tagDone = (q: string): never => redirect(`/settings?s=tags&${q}`);

/** Renames a tag on every item. A name another tag already has merges the two. */
export async function renameTag(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get('id'));
  const name = z.string().trim().min(1).max(30).safeParse(formData.get('name'));
  if (!id.success) return tagDone(`error=${encodeURIComponent('That tag could not be found.')}`);
  if (!name.success) return tagDone(`error=${encodeURIComponent('A tag is 1 to 30 characters.')}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc('rename_tag', { p_tag: id.data, p_name: name.data });
  if (error) return tagDone(`error=${encodeURIComponent('That tag could not be renamed. Try again.')}`);
  ['/closet', '/settings'].forEach((p) => revalidatePath(p));
  return tagDone(`ok=${encodeURIComponent(`Tag renamed to ${name.data}.`)}`);
}

/** Deletes a tag, taking it off every item. The items themselves stay. */
export async function deleteTag(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get('id'));
  if (!id.success) return tagDone(`error=${encodeURIComponent('That tag could not be found.')}`);
  const supabase = await createClient();
  const { error } = await supabase.from('tags').delete().eq('id', id.data);
  if (error) return tagDone(`error=${encodeURIComponent('That tag could not be deleted. Try again.')}`);
  ['/closet', '/settings'].forEach((p) => revalidatePath(p));
  return tagDone(`ok=${encodeURIComponent('Tag deleted.')}`);
}

/** Which child stays editable on the free plan. */
export async function keepChild(formData: FormData) {
  const id = z.string().uuid().safeParse(formData.get('childId'));
  if (!id.success) return fail('Choose a child.', 'plan');
  const ctx = await getContext();
  const { error } = await ctx.supabase.rpc('keep_child', { p_child: id.data });
  if (error) return fail('That could not be saved. Try again.', 'plan');
  return done(`${ctx.children.find((c) => c.id === id.data)?.name ?? 'That child'} stays editable.`, 'plan');
}
