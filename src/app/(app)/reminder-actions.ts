'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { loadSizeSpans } from '@/lib/size-months';
import { snoozeUntil } from '@/lib/goal-reminders';

const input = z.object({ ids: z.array(z.string().uuid()).min(1).max(12), size: z.coerce.number().int().min(0).max(20) });
const read = (formData: FormData) => input.safeParse({ ids: String(formData.get('ids') ?? '').split(',').filter(Boolean), size: formData.get('size') });

/** "Remind me later" on a size-up goal reminder: hidden until the next step (see snoozeUntil), per child. */
export async function snoozeGoalReminder(formData: FormData) {
  const p = read(formData);
  if (!p.success) redirect('/dashboard');
  const ctx = await getContext();
  const spans = await loadSizeSpans(ctx);
  const today = new Date().toISOString().slice(0, 10);
  const rows = p.data.ids.map((id) => ({ child_id: id, size_order: p.data.size, snoozed_until: snoozeUntil(today, spans.get(id)?.[p.data.size]?.start ?? null), updated_at: new Date().toISOString() }));
  await ctx.supabase.from('goal_reminders').upsert(rows, { onConflict: 'child_id,size_order' });
  revalidatePath('/dashboard');
  redirect('/dashboard');
}

/** "Looks good" on a 1-month goal review: no more reminders for that size. */
export async function reviewedGoalReminder(formData: FormData) {
  const p = read(formData);
  if (!p.success) redirect('/dashboard');
  const ctx = await getContext();
  const now = new Date().toISOString();
  await ctx.supabase.from('goal_reminders').upsert(p.data.ids.map((id) => ({ child_id: id, size_order: p.data.size, reviewed_at: now, updated_at: now })), { onConflict: 'child_id,size_order' });
  revalidatePath('/dashboard');
  redirect('/dashboard');
}

/** The same two answers for a button on Home that refreshes in place: null when saved, else what went wrong. */
export async function answerGoalReminder(ids: string[], size: number, answer: 'later' | 'good'): Promise<string | null> {
  const p = input.safeParse({ ids, size });
  if (!p.success) return 'That reminder could not be found.';
  const ctx = await getContext();
  const now = new Date().toISOString();
  let rows: Record<string, string | number>[];
  if (answer === 'later') {
    const spans = await loadSizeSpans(ctx);
    const today = now.slice(0, 10);
    rows = p.data.ids.map((id) => ({ child_id: id, size_order: p.data.size, snoozed_until: snoozeUntil(today, spans.get(id)?.[p.data.size]?.start ?? null), updated_at: now }));
  } else {
    rows = p.data.ids.map((id) => ({ child_id: id, size_order: p.data.size, reviewed_at: now, updated_at: now }));
  }
  const { error } = await ctx.supabase.from('goal_reminders').upsert(rows, { onConflict: 'child_id,size_order' });
  if (error) return 'That could not be saved. Try again.';
  revalidatePath('/dashboard');
  return null;
}
