import type { Metadata } from 'next';
import Link from 'next/link';
import { getContext } from '@/lib/context';
import { canEditChild } from '@/lib/plan';
import { Crown, UpgradeLine } from '@/components/premium';
import { FocusShell } from '@/components/focus-shell';
import { SectionProgress } from '@/components/section-progress';
import { FormMessage } from '@/components/form-message';
import { ReviewExit } from '@/components/review-exit';
import { GoalReview } from '@/components/goal-review';
import { SurveyWizard } from '@/components/survey-wizard';
import { Initial } from '@/components/initial';
import { initialOf } from '@/lib/household-data';
import { btnCls, btnGhostCls } from '@/components/ui';
import { CATEGORY_NAMES, OUTFIT_OCCASIONS, SURVEY_SIZES, allTogether, typicalGroups, copyAnswers, answersToParams, defaultSizes, displaySize, normalizeGroups, parseAnswers, sizeWindow } from '@/lib/domain';
import { sizeStepId } from '@/lib/survey-flow';
import { applySurvey } from './actions';
import { safeBackAny } from '@/lib/back';
import { defaultBirthMonth, surveyAll } from './compute';
import { StickyActions } from '@/components/sticky-actions';
import { freeSizes, loadSizeSpans, nowSizeOf } from '@/lib/size-months';

export const metadata: Metadata = { title: 'Goal survey' };

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** "0,1" → [0, 1]: sizes named in the address. Nothing there is no sizes (an empty string is not Newborn). */
const sizeList = (raw: string | undefined): number[] => (raw ?? '').split(',').filter((x) => /^\d{1,2}$/.test(x)).map(Number).filter((n) => SURVEY_SIZES.includes(n));

export default async function SurveyPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  const child = ctx.active; // may be null: new accounts can preview suggestions before adding a child
  // Goals belong to one child. With several, the survey is for the child last picked (Home's "Set Dean's goals",
  // Shopping's child pill); ?pick=1 asks whose first.
  if (ctx.everyone && sp.pick) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <h1 className="font-display text-2xl font-bold">Whose goals?</h1>
        <p className="text-sm text-muted">The survey sets one child&apos;s goals. Pick who it&apos;s for; you can run it again for the others.</p>
        <div className="flex flex-col gap-2">
          {ctx.children.map((c) => (
            <Link key={c.id} href={`/survey/start?child=${c.id}${first(sp.back) ? `&back=${encodeURIComponent(first(sp.back)!)}` : ''}`} className="flex min-h-12 items-center justify-between rounded-xl border border-line px-4 font-bold hover:border-accent">
              {c.name}{canEditChild(ctx.plan, ctx.children.map((x) => x.id), c.id) ? <span className="text-accent" aria-hidden="true">›</span> : <span className="flex items-center gap-1 text-xs font-normal text-muted">View only <Crown /></span>}
            </Link>
          ))}
        </div>
      </section>
    );
  }
  // Free plan with several children: only the kept child's goals can change, so the survey is for them alone.
  if (child && !canEditChild(ctx.plan, ctx.children.map((c) => c.id), child.id)) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold">{child.name}&apos;s goals are view only <Crown /></h1>
        <p className="text-sm text-muted">On the free plan, one child&apos;s goals can change. You can still see {child.name}&apos;s goals on the Goals page.</p>
        <div className="flex flex-wrap gap-2">
          <Link className={btnCls} href="/settings?s=plan#plan">Choose which child</Link>
          <Link className={btnGhostCls} href="/survey?pick=1">Someone else</Link>
        </div>
        <UpgradeLine what="Premium edits every child's goals." />
      </section>
    );
  }
  const back = safeBackAny(first(sp.back), ['/goals', '/welcome', '/survey/start', '/settings', '/dashboard'], '/goals');
  const backLabel = back.startsWith('/welcome') ? 'Back to setup' : back.startsWith('/dashboard') ? 'Back to Home' : 'Back to goals';

  // Where the answers come from: this address when the survey has been touched, else what this child's survey last saved, else typical answers.
  // Copy answers from a sibling (?copy=id): everything (laundry, outfit changes, spares, weather, outfits and swaps for each
  // size, seasonal clothes), but this child's own birth month and sizes. A size the sibling never answered starts typical.
  const copyFrom = ctx.everyone && first(sp.copy) ? ctx.children.find((c) => c.id === first(sp.copy) && c.id !== child?.id && c.survey_answers) : undefined;
  const copied = copyFrom ? new URLSearchParams(copyFrom.survey_answers!) : null;
  // The sibling's answers as they saved them (their sizes), before they are put onto this child's sizes.
  const sibling = copied ? parseAnswers((k) => copied.get(k), (k) => copied.getAll(k)) : null;
  if (copied) for (const k of ['birth', 'size', 'draft', 'step']) copied.delete(k);
  // Start over (?restart=1): typical answers, ignoring anything saved.
  const restart = first(sp.restart) === '1' && first(sp.touched) === undefined;
  const saved = restart ? null : copied ?? (child?.survey_answers ? new URLSearchParams(child.survey_answers) : null);
  // Siblings whose answers can be copied, offered at the start.
  const copyable = ctx.everyone && child && first(sp.touched) === undefined && !copyFrom ? ctx.children.filter((c) => c.id !== child.id && c.survey_answers) : [];
  const fromUrl = first(sp.touched) !== undefined || !saved;
  // A survey saved part-way: open it on the screen it was left at.
  const draft = !fromUrl && saved?.get('draft') === '1' && first(sp.view) !== 'results';
  const get = (k: string): string | null => (fromUrl ? first(sp[k]) ?? null : saved!.get(k));
  const getAll = (k: string): string[] => {
    if (!fromUrl) return saved!.getAll(k);
    const v = sp[k];
    return v === undefined ? [] : Array.isArray(v) ? v : [v];
  };
  // The size the child wears now: the size set on them, or worked out from their age and length (a child added in setup
  // has no size set, only a birth date and a length).
  const spans = child ? await loadSizeSpans(ctx) : null;
  const nowSize = child && spans ? nowSizeOf(ctx, spans, child.id) ?? ctx.currentSize : ctx.currentSize;
  const parsed = parseAnswers(get, getAll, defaultBirthMonth(child?.birth_date ?? child?.due_date ?? undefined), defaultSizes(nowSize));
  const answers = sibling ? copyAnswers(sibling, parsed) : parsed;
  // From Home's "Set goals for 9-12M": plan just that size.
  // Sizes a copied-from sibling never answered: they start from typical answers, and the survey says so.
  const newFor = sibling ? answers.sizes.filter((n) => !sibling.sizes.includes(n)) : [];
  // From Home's "Set goals for 9-12M", or a gap in goals: plan just those sizes.
  const only = sizeList(first(sp.only));
  if (only.length && first(sp.touched) === undefined) {
    answers.sizes = [...new Set(only)].sort((p, q) => p - q);
    answers.groups = only.length === 1 ? allTogether(answers.sizes) : answers.groups && !restart
      ? Object.fromEntries(Object.entries(answers.groups).map(([k, g]) => [k, normalizeGroups(g, answers.sizes)])) as typeof answers.groups
      : typicalGroups(answers.sizes);
  }
  // Free plan: goals for the size the child wears now and the next one only.
  const allowedSizes = !ctx.plan.premium && child ? freeSizes(nowSize, SURVEY_SIZES) : undefined;
  if (allowedSizes) {
    const keep = answers.sizes.filter((x) => allowedSizes.includes(x));
    answers.sizes = keep.length ? keep : allowedSizes;
    answers.groups = answers.groups ? Object.fromEntries(Object.entries(answers.groups).map(([k, g]) => [k, normalizeGroups(g, answers.sizes)])) as typeof answers.groups : typicalGroups(answers.sizes);
  }
  // A first survey (nothing saved, nothing typed yet): seasonal clothes start from suggestions.
  const fresh = !saved && first(sp.touched) === undefined;
  const { results, usedForecast, windows, missing, options, gearOptions } = await surveyAll(ctx, answers);
  // The child's goals as they are now, by size and item key, so the review can show what would change ("was 7").
  const current: Record<number, Record<string, number>> = {};
  if (child && first(sp.view) === 'results') {
    const ids = answers.sizes.map((n) => ctx.sizeByOrder.get(n)?.id).filter((x): x is string => Boolean(x));
    const { data } = await ctx.supabase.from('wardrobe_goals').select('category_id, size_id, target_quantity').eq('child_id', child.id).in('size_id', ids);
    const keyOf = (catId: string) => {
      const c = ctx.categories.find((x) => x.id === catId);
      if (!c) return null;
      const builtIn = c.is_default ? Object.entries(CATEGORY_NAMES).find(([, v]) => v === c.base_name)?.[0] : undefined;
      return builtIn ?? c.id;
    };
    for (const g of (data ?? []) as { category_id: string; size_id: string; target_quantity: number }[]) {
      const n = ctx.orderOf.get(g.size_id);
      const k = keyOf(g.category_id);
      if (n !== undefined && k) (current[n] ??= {})[k] = g.target_quantity;
    }
  }

  // Several children: say whose goals these are, with a way to switch.
  const whose = ctx.everyone && child ? (
    <p className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
      <Initial letter={initialOf(child.name)} name={child.name} tone={ctx.toneOf.get(child.id) ?? 0} />
      <span className="min-w-0">Goals for <b className="text-ink">{child.name}</b></span>
      <Link className="ml-auto shrink-0 text-accent underline" href={`/survey?pick=1${first(sp.back) ? `&back=${encodeURIComponent(first(sp.back)!)}` : ''}`}>Someone else</Link>
    </p>
  ) : null;
  if (first(sp.view) !== 'results') {
    return (
      <SurveyWizard
        // A new start (copied from a sibling, or a different child) is a new wizard, not the old one's answers.
        key={`${child?.id ?? ''}:${copyFrom?.id ?? ''}:${restart ? 'restart' : ''}`}
        restarted={restart}
        fresh={fresh || (first(sp.only) !== undefined && first(sp.touched) === undefined)}
        // A new location, a size move, or answers copied from a sibling born in another season: seasonal clothes are suggested
        // again for this child's months.
        reseason={(first(sp.reseason) === '1' || Boolean(copyFrom)) && first(sp.touched) === undefined}
        premium={ctx.plan.premium}
        newSizes={newFor}
        newFrom={copyFrom?.name}
        copiedFrom={copyFrom?.name}
        note={<>
          {whose}
          {first(sp.reseason) === '1' && first(sp.why) === 'moved' && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">{child?.name ? `${child.name}’s` : 'The'} sizes have moved to different months, so seasonal clothes are suggested again for the new months. Check them, then see the goals and save.</p>}
          {first(sp.reseason) === '1' && first(sp.why) !== 'moved' && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">New location{ctx.settings.placeName ? `: ${ctx.settings.placeName}` : ''}. {child?.name ? `${child.name}’s` : 'The'} seasonal clothes are suggested again for its weather. Change anything, then see the goals and save.</p>}
          {draft && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">Picking up where you left off. Your saved answers are filled in.</p>}
          {copyable.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              Copy all answers from
              {copyable.map((c) => <Link key={c.id} className="rounded-full border border-accent px-3 py-1 font-semibold text-accent" href={`/survey?copy=${c.id}`}>{c.name}</Link>)}
            </p>
          )}
        </>}
        initial={answers}
        startStep={first(sp.step) ?? (draft ? saved?.get('step') ?? undefined : undefined)}
        options={options}
        gearOptions={gearOptions}
        windows={windows}
        currentSize={nowSize}
        allowedSizes={allowedSizes}
        monthClasses={ctx.settings.monthClasses}
        placeName={ctx.settings.placeName}
        hasBirthDate={Boolean(child?.birth_date || child?.due_date)}
        childName={child?.name}
        back={back}
      />
    );
  }

  const qs = answersToParams(answers).toString();
  const edit = (extra: Record<string, string>) => `/survey?${qs}${back !== '/goals' ? `&back=${encodeURIComponent(back)}` : ''}&${new URLSearchParams(extra).toString()}`;

  return (
    <FocusShell wide>
      <div>
        <div className="mb-1 flex items-start justify-between gap-3">
          <p className="text-sm"><Link className="text-accent underline" href={back}>← {backLabel}</Link></p>
          {child && <ReviewExit params={qs} back={back} />}
        </div>
        <div className="mb-3"><SectionProgress current="review" /></div>
        {whose}
        <h1 className="font-display text-2xl font-bold">Your suggested goals</h1>
        <p className="text-muted">
          {child ? `For ${child.name}. ` : ''}Tap an item to see where it comes from. You can change any number later on the Goals page.
        </p>
      </div>
      <FormMessage error={first(sp.error)} />
      {child && !usedForecast && (
        <div role="note" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-soft p-3 text-sm text-warn">
          <span>Complete the forecast for better size and season accuracy. Months and seasons below are estimated from age. Missing: {missing.join(', ')}.</span>
          <Link className={btnCls} href="/forecast">Go to forecast</Link>
        </div>
      )}

      <GoalReview newSizes={sizeList(first(sp.new))} results={results} names={Object.fromEntries(options.map((o) => [o.key, o.name]))} groups={Object.fromEntries(options.map((o) => [o.key, o.group]))} current={current} />

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">Change an answer</h2>
        <div className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface text-sm">
          {(() => {
            const all = (g: readonly number[]) => (g.length === answers.sizes.length && answers.sizes.length > 1 ? 'all sizes' : g.map(displaySize).join(', '));
            const row = (key: string, label: string, value: string, step: string) => (
              <Link key={key} href={edit({ step })} className="flex items-center justify-between gap-3 px-3.5 py-3">
                <span>{label}</span><span className="text-right font-bold">{value} ›</span>
              </Link>
            );
            const OCC_LIST = { sleep: 'Sleep outfits', day: 'Daytime outfits', dressy: 'Dressy outfits' } as const;
            return [
              row('laundry', 'Laundry and outfit changes', '', 'laundry'),
              row('sizes', 'Sizes', all(answers.sizes), 'sizes'),
              ...OUTFIT_OCCASIONS.flatMap((k) => {
                // Sizes that share an answer are one row; a size answered on its own gets its own.
                const gs = answers.groups ? normalizeGroups(answers.groups[k] ?? [], answers.sizes) : answers.sizes.map((x) => [x]);
                return gs.map((g) => row(`${k}-${g[0]}`, OCC_LIST[k as keyof typeof OCC_LIST], all(g), sizeStepId(g[0], k)));
              }),
              ...(answers.groups ? [row('gear', 'Seasonal clothes', '', 'gear')] : answers.sizes.map((x) => row(`gear-${x}`, 'Seasonal clothes', displaySize(x), sizeStepId(x, 'gear')))),
            ];
          })()}
        </div>
        <p className="text-sm"><Link className="text-muted underline" href={`/survey?restart=1${back !== '/goals' ? `&back=${encodeURIComponent(back)}` : ''}`}>Start over with typical answers</Link></p>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        {child ? (
          <form id="survey-save" action={applySurvey} className="flex flex-col gap-3">
            <input type="hidden" name="q" value={qs} />
            <input type="hidden" name="back" value={back} />
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-1.5 text-sm text-muted">Save goals for these sizes</legend>
              {answers.sizes.map((s) => (
                <label key={s} className="cursor-pointer">
                  <input type="checkbox" name="save" value={s} defaultChecked className="peer sr-only" />
                  <span className="inline-block rounded-full border border-line bg-surface px-3 py-1 text-sm peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                    {displaySize(s)}{s === nowSize ? ' (now)' : ''} · {(windows[s] ?? sizeWindow(answers.birthMonth, s)).short}
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="text-sm text-muted">Replaces the goals for the ticked sizes.</p>
          </form>
        ) : (
          <div className="flex flex-col gap-2 rounded-lg bg-accent-soft p-4">
            <p>Add your child to save these as goals. You will come straight back here.</p>
            <div><Link className={btnCls} href={`/settings?s=children&add=1&next=${encodeURIComponent(`/survey?${qs}&view=results`)}`}>Add a child</Link></div>
          </div>
        )}
      </section>
      {child && (
        <StickyActions full>
          <button className={btnCls} type="submit" form="survey-save">Use these goals</button>
        </StickyActions>
      )}
    </FocusShell>
  );
}
