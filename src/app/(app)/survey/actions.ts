'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { CATEGORY_NAMES, answersToParams, defaultSizes, parseAnswers, type CatKey } from '@/lib/domain';
import { getContext } from '@/lib/context';
import { canEditChild } from '@/lib/plan';
import { freeSizes, loadSizeSpans, nowSizeOf } from '@/lib/size-months';
import { SURVEY_SIZES } from '@/lib/domain';
import { safeBackAny, withParams } from '@/lib/back';
import { defaultBirthMonth, surveyAll } from './compute';
import { savedMonths, spanKey } from '@/lib/season-shift';

/**
 * Saves the suggested goals for the sizes that were ticked. It recomputes from the answers on the server rather than
 * trusting posted numbers. For each ticked size the survey's answer is the whole plan: goals are set wherever the suggestion
 * is above zero, and every other goal for that size (an item type not picked this time) is set to 0. Sizes not ticked are
 * left alone. Everything goes in one upsert, so either all of it is saved or none of it.
 */
export async function applySurvey(formData: FormData) {
  const q = String(formData.get('q') ?? '');
  const back = safeBackAny(formData.get('back'), ['/goals', '/welcome', '/survey/start', '/settings', '/dashboard'], '/goals');
  const backQs = back !== '/goals' ? `&back=${encodeURIComponent(back)}` : '';
  const stop = (m: string): never => redirect(`/survey?${q}${q ? '&' : ''}view=results&error=${encodeURIComponent(m)}${backQs}`);
  const ctx = await getContext();
  if (!ctx.active) return stop('Add a child first.');
  const child = ctx.active;
  if (!canEditChild(ctx.plan, ctx.children.map((c) => c.id), child.id)) return stop(`On the free plan only one child's goals can change. Pick which in Settings → Plan, or upgrade.`);

  const p = new URLSearchParams(q);
  // The size they wear now: set on them, or worked out from age and length (as the survey page does).
  const spans = await loadSizeSpans(ctx);
  const nowSize = nowSizeOf(ctx, spans, child.id) ?? ctx.currentSize;
  const answers = parseAnswers((k) => p.get(k), (k) => p.getAll(k), defaultBirthMonth(child.birth_date), defaultSizes(nowSize));
  // Free plan: only the current size and the next one can be saved.
  const allowed = ctx.plan.premium ? null : freeSizes(nowSize, SURVEY_SIZES);
  const chosen = [...new Set(formData.getAll('save').map(Number))].filter((n) => answers.sizes.includes(n) && (!allowed || allowed.includes(n))).sort((a, b) => a - b);
  if (chosen.length === 0) return stop('Tick at least one size to save.');
  const { results } = await surveyAll(ctx, answers);

  const goals = results
    .filter((r) => chosen.includes(r.size))
    .flatMap((r) => {
      const size = ctx.sizeByOrder.get(r.size);
      if (!size) return [];
      // Every item type the survey covers is saved, 0 included, so the size's goals match the answers exactly (and two
      // children with the same answers, such as copied twins, get the same goals, zeros and all).
      return r.rows
        .flatMap((x) => {
          // A built-in is matched on its built-in name, so a person's own rename of it does not matter. Their own types are matched
          // by id. An item type they deleted is skipped.
          const cat = x.key in CATEGORY_NAMES
            ? ctx.categories.find((c) => c.is_default && c.base_name === CATEGORY_NAMES[x.key as CatKey])
            : ctx.categories.find((c) => c.id === x.key);
          return cat ? [{ child_id: child.id, category_id: cat.id, size_id: size.id, target_quantity: x.qty }] : [];
        });
    });
  if (!goals.some((g) => g.target_quantity > 0)) return stop('There were no suggestions to save.');
  // Item types not picked this time: their goals for the ticked sizes drop to 0.
  const sizeIds = chosen.map((n) => ctx.sizeByOrder.get(n)?.id).filter((id): id is string => Boolean(id));
  const { data: existing, error: readError } = await ctx.supabase
    .from('wardrobe_goals')
    .select('category_id, size_id, target_quantity')
    .eq('child_id', child.id)
    .in('size_id', sizeIds);
  if (readError) return stop('We could not read your current goals. Try again.');
  const kept = new Set(goals.map((g) => `${g.category_id}|${g.size_id}`));
  const cleared = (existing ?? [])
    .filter((g: { category_id: string; size_id: string; target_quantity: number }) => g.target_quantity > 0 && !kept.has(`${g.category_id}|${g.size_id}`))
    .map((g: { category_id: string; size_id: string }) => ({ child_id: child.id, category_id: g.category_id, size_id: g.size_id, target_quantity: 0 }));
  // Remember the answers for this child, so the next retake opens pre-filled, and the months each saved size was planned for,
  // so Home can ask to update goals if a new measurement moves a size into different weather. A failure here never blocks
  // saving goals.
  const rememberedParams = answersToParams(answers);
  const childSpans = spans.get(child.id) ?? {};
  const months = savedMonths(child.survey_answers);
  for (const n of chosen) if (childSpans[n]) months.set(n, spanKey(childSpans[n]));
  for (const [n, k] of months) rememberedParams.append('mo', `${n}:${k}`);
  const remembered = rememberedParams.toString();
  if (remembered.length <= 8000) await ctx.supabase.from('children').update({ survey_answers: remembered }).eq('id', child.id);
  // One row per item type and size (an upsert refuses the same row twice); the biggest wins if two answers land on one type.
  const byKey = new Map<string, (typeof goals)[number]>();
  for (const g of [...goals, ...cleared]) {
    const k = `${g.category_id}|${g.size_id}`;
    if ((byKey.get(k)?.target_quantity ?? -1) < g.target_quantity) byKey.set(k, g);
  }
  const { error } = await ctx.supabase.from('wardrobe_goals').upsert([...byKey.values()], { onConflict: 'child_id,category_id,size_id' });
  if (error) return stop('We could not save those goals. Try again.');
  ['/goals', '/shopping', '/dashboard', '/survey'].forEach((path) => revalidatePath(path));
  return redirect(withParams(back, { size: String(chosen[0]), saved: '1' }));
}

/**
 * Saves the survey part-way, to finish later on any device: the answers so far and the screen reached, kept with the child
 * (marked as a draft). Opening the survey again picks up there. Goals are not changed until the results page.
 */
export async function saveSurveyDraft(params: string, step: string): Promise<string | undefined> {
  const ctx = await getContext();
  const child = ctx.active;
  if (!child) return 'Add a child first.';
  const p = new URLSearchParams(String(params));
  // Only the answers: no page controls. "touched" stays: without it the answers read back as the typical ones.
  for (const k of ['view', 'back', 'error', 'pick', 'only', 'restart', 'new']) p.delete(k);
  p.set('touched', '1');
  p.set('draft', '1');
  if (/^[a-z0-9:_-]{1,40}$/i.test(String(step))) p.set('step', String(step));
  const text = p.toString();
  if (text.length > 8000) return 'That is too much to save. Try finishing the survey instead.';
  const { error } = await ctx.supabase.from('children').update({ survey_answers: text }).eq('id', child.id);
  if (error) return 'We could not save your answers. Try again.';
  revalidatePath('/survey');
}

/** Start over: forget a survey saved part-way for this child, so it doesn't open there again. A finished survey is kept. */
export async function clearSurveyDraft(): Promise<void> {
  const ctx = await getContext();
  const child = ctx.active;
  if (!child?.survey_answers || new URLSearchParams(child.survey_answers).get('draft') !== '1') return;
  await ctx.supabase.from('children').update({ survey_answers: null }).eq('id', child.id);
  revalidatePath('/survey');
}

/** Home's "Not now" on a size move: don't ask again about these same months (a later move asks again). */
export async function dismissSeasonShift(formData: FormData): Promise<void> {
  const ctx = await getContext();
  const child = ctx.children.find((c) => c.id === formData.get('child'));
  const sig = String(formData.get('sig') ?? '');
  if (child?.survey_answers && /^[\d:~,-]{1,400}$/.test(sig)) {
    const p = new URLSearchParams(child.survey_answers);
    p.set('moack', sig);
    await ctx.supabase.from('children').update({ survey_answers: p.toString() }).eq('id', child.id);
  }
  revalidatePath('/dashboard');
}
