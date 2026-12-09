import type { Metadata } from 'next';
import Link from 'next/link';
import { getContext } from '@/lib/context';
import { FocusShell } from '@/components/focus-shell';
import { FormMessage } from '@/components/form-message';
import { SurveyResults } from '@/components/survey-results';
import { SurveyWizard } from '@/components/survey-wizard';
import { btnCls, btnGhostCls } from '@/components/ui';
import { OUTFIT_OCCASIONS, SURVEY_SIZES, allTogether, copyAnswers, answersToParams, defaultSizes, displaySize, normalizeGroups, parseAnswers, sizeWindow } from '@/lib/domain';
import { SIZE_KINDS, sizeStepId } from '@/lib/survey-flow';
import { applySurvey } from './actions';
import { safeBackAny } from '@/lib/back';
import { defaultBirthMonth, surveyAll } from './compute';
import { StickyActions } from '@/components/sticky-actions';
import { freeSizes, loadSizeSpans, nowSizeOf } from '@/lib/size-months';

export const metadata: Metadata = { title: 'Goal survey' };

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const KIND_LABEL = { sleep: 'Sleep', day: 'Day', dressy: 'Dressy', gear: 'Outerwear' } as const;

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
            <Link key={c.id} href={`/survey/start?child=${c.id}`} className="flex min-h-12 items-center justify-between rounded-xl border border-line px-4 font-bold hover:border-accent">
              {c.name}<span className="text-accent" aria-hidden="true">›</span>
            </Link>
          ))}
        </div>
      </section>
    );
  }
  const back = safeBackAny(first(sp.back), ['/goals', '/welcome', '/survey/start', '/settings'], '/goals');
  const backLabel = back.startsWith('/welcome') ? 'Back to setup' : 'Back to goals';

  // Where the answers come from: this address when the survey has been touched, else what this child's survey last saved, else typical answers.
  // Copy answers from a sibling (?copy=id): everything (laundry, outfit changes, spares, weather, outfits and swaps for each
  // size, seasonal clothes), but this child's own birth month and sizes. A size the sibling never answered starts typical.
  const copyFrom = ctx.everyone && first(sp.copy) ? ctx.children.find((c) => c.id === first(sp.copy) && c.id !== child?.id && c.survey_answers) : undefined;
  const copied = copyFrom ? new URLSearchParams(copyFrom.survey_answers!) : null;
  // The sibling's answers as they saved them (their sizes), before they are put onto this child's sizes.
  const sibling = copied ? parseAnswers((k) => copied.get(k), (k) => copied.getAll(k)) : null;
  if (copied) for (const k of ['birth', 'size', 'draft', 'step']) copied.delete(k);
  const saved = copied ?? (child?.survey_answers ? new URLSearchParams(child.survey_answers) : null);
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
  const parsed = parseAnswers(get, getAll, defaultBirthMonth(child?.birth_date ?? child?.due_date ?? undefined), defaultSizes(ctx.currentSize));
  const answers = sibling ? copyAnswers(sibling, parsed) : parsed;
  // From Home's "Set goals for 9-12M": plan just that size.
  const only = Number(first(sp.only));
  if (first(sp.only) !== undefined && SURVEY_SIZES.includes(only) && first(sp.touched) === undefined) {
    answers.sizes = [only];
    answers.groups = allTogether([only]);
  }
  // Free plan: goals for the size the child wears now and the next one only.
  const allowedSizes = !ctx.plan.premium && child ? freeSizes(nowSizeOf(ctx, await loadSizeSpans(ctx), child.id), SURVEY_SIZES) : undefined;
  if (allowedSizes) {
    const keep = answers.sizes.filter((x) => allowedSizes.includes(x));
    answers.sizes = keep.length ? keep : allowedSizes;
    answers.groups = answers.groups ? Object.fromEntries(Object.entries(answers.groups).map(([k, g]) => [k, normalizeGroups(g, answers.sizes)])) as typeof answers.groups : allTogether(answers.sizes);
  }
  // A first survey (nothing saved, nothing typed yet): seasonal clothes start from suggestions.
  const fresh = !saved && first(sp.touched) === undefined;
  const { results, usedForecast, windows, missing, options, gearOptions } = await surveyAll(ctx, answers);

  // Several children: say whose goals these are, with a way to switch.
  const whose = ctx.everyone && child ? (
    <p className="text-sm text-muted">Goals for <b className="text-ink">{child.name}</b> · <Link className="text-accent underline" href="/survey?pick=1">Someone else</Link></p>
  ) : null;
  if (first(sp.view) !== 'results') {
    return (
      <SurveyWizard
        // A new start (copied from a sibling, or a different child) is a new wizard, not the old one's answers.
        key={`${child?.id ?? ''}:${copyFrom?.id ?? ''}`}
        fresh={fresh || (first(sp.only) !== undefined && first(sp.touched) === undefined)}
        reseason={first(sp.reseason) === '1' && first(sp.touched) === undefined}
        premium={ctx.plan.premium}
        note={<>
          {whose}
          {first(sp.reseason) === '1' && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">New location{ctx.settings.placeName ? `: ${ctx.settings.placeName}` : ''}. {child?.name ? `${child.name}’s` : 'The'} seasonal clothes are suggested again for its weather. Change anything, then see the goals and save.</p>}
          {draft && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">Picking up where you left off. Your saved answers are filled in.</p>}
          {copyFrom && <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">Started from {copyFrom.name}&apos;s answers. The birth month and sizes are {child?.name}&apos;s own. Sizes {copyFrom.name} didn&apos;t answer use the nearest size {copyFrom.name} did. Change anything that differs.</p>}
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
        currentSize={ctx.currentSize}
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
        <p className="mb-1 text-sm"><Link className="text-accent underline" href={back}>← {backLabel}</Link></p>
        {whose}
        <h1 className="font-display text-2xl font-bold">Your suggested goals</h1>
        <p className="text-muted">
          {child ? `For ${child.name}. ` : ''}These are starting suggestions. You can change any number afterward on the Goals page.
        </p>
      </div>
      <FormMessage error={first(sp.error)} />
      {child && !usedForecast && (
        <div role="note" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-soft p-3 text-sm text-warn">
          <span>Complete the forecast for better size and season accuracy. Months and seasons below are estimated from age. Missing: {missing.join(', ')}.</span>
          <Link className={btnCls} href="/forecast">Go to forecast</Link>
        </div>
      )}

      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <p className="text-sm text-muted">
          {usedForecast ? 'Months and seasons come from the size forecast where it reaches a size, and from age elsewhere. ' : 'Each size is planned for the season it falls in, estimated from the birth month. '}
        </p>
        <SurveyResults results={results} groups={Object.fromEntries(options.map((o) => [o.key, o.group]))} />
      </section>

      <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-lg font-bold">Change an answer</h2>
        <div className="flex flex-wrap gap-2">
          <Link className={btnGhostCls} href={edit({})}>Start from the beginning</Link>
          <Link className={btnGhostCls} href={edit({ step: 'laundry' })}>Laundry and outfit changes</Link>
          <Link className={btnGhostCls} href={edit({ step: 'sizes' })}>Sizes</Link>
        </div>
        <ul className="flex flex-col gap-1.5 text-sm">
          {answers.sizes.map((s) => (
            <li key={s} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <b className="w-24">{displaySize(s)}</b>
              {answers.groups === undefined
                ? SIZE_KINDS.map((k) => <Link key={k} className="text-accent underline" href={edit({ step: sizeStepId(s, k) })}>{KIND_LABEL[k as keyof typeof KIND_LABEL]}</Link>)
                : (
                  <>
                    {/* Rounds: each question is edited on the screen of the round this size is in. */}
                    {OUTFIT_OCCASIONS.map((k) => {
                      const g = normalizeGroups(answers.groups![k] ?? [], answers.sizes).find((x) => x.includes(s));
                      const lead = g ? g[0] : s;
                      return (
                        <Link key={k} className="text-accent underline" href={edit({ step: sizeStepId(lead, k) })}>
                          {KIND_LABEL[k as keyof typeof KIND_LABEL]}{lead !== s ? ` (with ${displaySize(lead)})` : ''}
                        </Link>
                      );
                    })}
                    <Link className="text-accent underline" href={edit({ step: 'gear' })}>{KIND_LABEL.gear}</Link>
                  </>
                )}
              <span className="text-muted">{(windows[s] ?? sizeWindow(answers.birthMonth, s)).short}</span>
            </li>
          ))}
        </ul>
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
                    {displaySize(s)}{s === ctx.currentSize ? ' (now)' : ''} · {(windows[s] ?? sizeWindow(answers.birthMonth, s)).short}
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="text-sm text-muted">Replaces the goals for the ticked sizes: item types you did not pick are set to 0. Sizes you leave unticked keep their goals. Your answers are remembered for next time.</p>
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
