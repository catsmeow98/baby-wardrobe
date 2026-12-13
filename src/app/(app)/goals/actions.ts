'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { canEditChild } from '@/lib/plan';
import { getContext } from '@/lib/context';
import { safeBack, safeBackAny, withParams } from '@/lib/back';
import { cookies } from 'next/headers';
import { gapCookie } from '@/lib/goal-gap';

/** Copies goals from another size into this one, only where this size has none yet. */
export async function copyGoals(formData: FormData) {
  const to = z.string().uuid().safeParse(formData.get('sizeId'));
  const from = z.string().uuid().safeParse(formData.get('fromSizeId'));
  if (!to.success || !from.success) return redirect('/goals?error=' + encodeURIComponent('Choose a size to copy from.'));
  const ctx = await getContext();
  const order = ctx.orderOf.get(to.data) ?? 0;
  const back = (error?: string): never =>
    redirect(withParams(safeBack(formData.get('back'), '/goals'), { size: String(order), error, saved: error ? undefined : '1' }));
  // Whose goals: the child given (Shopping's child pill), else the only or last-picked child.
  const kid = ctx.children.find((c) => c.id === formData.get('childId')) ?? ctx.active;
  if (!kid) return back('Add a child first.');
  const { data: src } = await ctx.supabase.from('wardrobe_goals').select('category_id, target_quantity').eq('child_id', kid.id).eq('size_id', from.data);
  const { data: have } = await ctx.supabase.from('wardrobe_goals').select('category_id').eq('child_id', kid.id).eq('size_id', to.data);
  const taken = new Set((have ?? []).map((r: { category_id: string }) => r.category_id));
  const rows = ((src ?? []) as { category_id: string; target_quantity: number }[])
    .filter((r) => !taken.has(r.category_id))
    .map((r) => ({ child_id: kid.id, category_id: r.category_id, size_id: to.data, target_quantity: r.target_quantity }));
  if (!rows.length) return back('Nothing to copy. This size already has a goal for every item type that the other size has.');
  const { error } = await ctx.supabase.from('wardrobe_goals').upsert(rows, { onConflict: 'child_id,category_id,size_id' });
  if (error) return back('We could not copy the goals. Try again.');
  revalidatePath('/goals');
  revalidatePath('/dashboard');
  revalidatePath('/shopping');
  return back();
}

/**
 * Sets one goal from a −/+ stepper on the Goals page, without leaving the page. A null target stops tracking that item type for
 * the size. Returns an error message, or nothing when saved.
 */
export async function setGoal(categoryId: string, sizeId: string, target: number | null, childId?: string): Promise<string | undefined> {
  const ids = z.object({ c: z.string().uuid(), s: z.string().uuid() }).safeParse({ c: categoryId, s: sizeId });
  if (!ids.success) return 'That goal could not be found.';
  const n = target === null ? null : z.number().int().min(0).max(99).safeParse(target);
  if (n && !n.success) return 'Use a whole number from 0 to 99.';
  const ctx = await getContext();
  // Whose goal: the one given (Everyone shows every child's rows), else the picked child.
  const kid = childId ? ctx.children.find((c) => c.id === childId) : ctx.active;
  if (!kid) return 'Add a child first.';
  // After Premium ends, only the kept child's goals change (the others stay as they were).
  if (!canEditChild(ctx.plan, ctx.children.map((c) => c.id), kid.id)) return `On the free plan only one child's goals can change. Pick which in Settings → Plan, or upgrade.`;
  if (!ctx.catById.has(categoryId) || ctx.orderOf.get(sizeId) === undefined) return 'That goal could not be found.';
  const { error } = n
    ? await ctx.supabase.from('wardrobe_goals').upsert({ child_id: kid.id, category_id: categoryId, size_id: sizeId, target_quantity: n.data }, { onConflict: 'child_id,category_id,size_id' })
    : await ctx.supabase.from('wardrobe_goals').delete().eq('child_id', kid.id).eq('size_id', sizeId).eq('category_id', categoryId);
  if (error) return 'We could not save that goal. Try again.';
  revalidatePath('/goals');
  revalidatePath('/dashboard');
  revalidatePath('/shopping');
}

/** Fills one or more children's gap in goals (see goalGap) with a copy of their own goals for one size, only where a size has none yet. */
export async function copyIntoGap(formData: FormData) {
  const ctx = await getContext();
  const back = (error?: string): never => redirect(withParams(safeBackAny(formData.get('back'), ['/goals', '/settings', '/dashboard'], '/goals'), error ? { error } : { ok: 'Goals copied.' }));
  const ids = formData.getAll('childId').map(String);
  const kids = ctx.children.filter((c) => ids.includes(c.id));
  if (!kids.length) return back('That child could not be found.');
  if (kids.some((k) => !canEditChild(ctx.plan, ctx.children.map((c) => c.id), k.id))) return back(`On the free plan only one child's goals can change. Pick which in Settings → Plan, or upgrade.`);
  const from = ctx.sizeByOrder.get(Number(formData.get('from')));
  const into = String(formData.get('sizes') ?? '').split(',').filter((n) => /^\d{1,2}$/.test(n)).map((n) => ctx.sizeByOrder.get(Number(n))).filter((z): z is NonNullable<typeof z> => Boolean(z));
  if (!from || !into.length) return back('Choose a size to copy from.');
  const rows: { child_id: string; category_id: string; size_id: string; target_quantity: number }[] = [];
  for (const kid of kids) {
    const [{ data: src }, { data: have }] = await Promise.all([
      ctx.supabase.from('wardrobe_goals').select('category_id, target_quantity').eq('child_id', kid.id).eq('size_id', from.id),
      ctx.supabase.from('wardrobe_goals').select('category_id, size_id').eq('child_id', kid.id).in('size_id', into.map((z) => z.id)),
    ]);
    const taken = new Set(((have ?? []) as { category_id: string; size_id: string }[]).map((g) => `${g.category_id}|${g.size_id}`));
    for (const z of into) for (const g of (src ?? []) as { category_id: string; target_quantity: number }[]) {
      if (!taken.has(`${g.category_id}|${z.id}`)) rows.push({ child_id: kid.id, category_id: g.category_id, size_id: z.id, target_quantity: g.target_quantity });
    }
  }
  if (!rows.length) return back('Nothing to copy.');
  const { error } = await ctx.supabase.from('wardrobe_goals').insert(rows);
  if (error) return back('We could not copy the goals. Try again.');
  revalidatePath('/shopping');
  revalidatePath('/dashboard');
  return back();
}

/** "Leave empty" on a gap in goals: not asked again (for these children) until the gap changes. */
export async function dismissGap(formData: FormData) {
  const sig = String(formData.get('sig') ?? '');
  const jar = await cookies();
  for (const id of formData.getAll('childId').map(String)) {
    if (/^[0-9a-f-]{36}$/i.test(id) && /^[\d.]{1,60}$/.test(sig)) jar.set(gapCookie(id), sig, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: true });
  }
  redirect(safeBackAny(formData.get('back'), ['/goals', '/settings', '/dashboard'], '/goals'));
}
