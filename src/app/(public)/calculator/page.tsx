import type { Metadata } from 'next';
import Link from 'next/link';
import { SurveyWizard } from '@/components/survey-wizard';
import { ShoppingListCards } from '@/components/shopping-list-cards';
import { PrintSheet } from '@/components/print-sheet';
import { btnCls, btnGhostCls, inputCls } from '@/components/ui';
import { ShoppingListSample } from '@/components/samples';
import { SURVEY_SIZES, typicalGroups, answersToParams, defaultGearOptions, defaultOptions, displaySize, forecast, moveAnswers, parseAnswers, seasonForSize, shortNotes, simplifyRows, sizeSpans, suggestAll, transition, windowFromDates, sizeWindow, stageForWeather, weatherKinds, withoutSwaps, type Sex } from '@/lib/domain';

export const metadata: Metadata = {
  title: 'How many baby clothes do you need?',
  description:
    'A free calculator that suggests how many bodysuits, sleepers, pants and more to have for the size your baby wears now and the next, based on laundry and what your baby wears.',
};

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CalculatorPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  // First the birth or due date (and, optionally, the size worn now). The size now and the next one are planned, with
  // their real months. No weather is assumed: the months are shown and the parent adjusts for their seasons.
  const today = new Date().toISOString().slice(0, 10);
  const bornRaw = first(sp.born);
  const born = bornRaw && /^\d{4}-\d{2}-\d{2}$/.test(bornRaw) ? bornRaw : null;
  const curRaw = Number(first(sp.cur));
  const curSet = first(sp.cur) !== undefined && first(sp.cur) !== '' && SURVEY_SIZES.includes(curRaw) ? curRaw : null;
  // Optional: a recent length (and girl or boy, for the growth chart). Then the months come from the size forecast, the
  // same way they do for a child in an account: the size set (if any) runs from today, later sizes from the forecast, and
  // the size now is the larger of the one picked and the one the forecast puts them in today.
  const sexRaw = first(sp.sex);
  const sex: Sex | null = sexRaw === 'girls' || sexRaw === 'boys' ? sexRaw : null;
  const lenRaw = first(sp.len);
  const len = Number(lenRaw);
  const onRaw = first(sp.on);
  const on = onRaw && /^\d{4}-\d{2}-\d{2}$/.test(onRaw) && onRaw <= today ? onRaw : today;
  const asked = Boolean(lenRaw);
  const personal = born && sex && len >= 10 && len <= 60 && on >= born ? { sex, m: [{ date: on, lengthIn: len }] } : null;
  let f = null;
  if (personal && born) {
    try { f = forecast(personal.sex, born, personal.m, today, 60); } catch { f = null; }
  }
  // A length far outside the growth chart for that age is almost always a typo: fall back to the size or age.
  const unusual = Boolean(f && f.points.some((pt) => !Number.isFinite(pt.z) || Math.abs(pt.z) > 4));
  if (unusual) f = null;
  const fNow = f && born && born <= today ? Math.min(transition(f).now, SURVEY_SIZES[SURVEY_SIZES.length - 1]) : null;
  const fCur = fNow === null ? curSet : Math.max(curSet ?? 0, fNow);
  const spans = born
    ? f
      ? sizeSpans({ forecast: f, today, current: fCur, born, orders: SURVEY_SIZES })
      : sizeSpans({ forecast: null, today, current: curSet, born, orders: SURVEY_SIZES, chain: true })
    : {};
  const byDate = SURVEY_SIZES.find((s) => spans[s] && spans[s].start <= today && spans[s].end > today);
  const cur = !born ? null : (f ? fCur : curSet) ?? byDate ?? (born > today ? 0 : SURVEY_SIZES[SURVEY_SIZES.length - 1]);
  const plan = cur === null ? [] : SURVEY_SIZES.filter((s) => s >= cur).slice(0, 2);
  const windows = Object.fromEntries(plan.filter((s) => spans[s]).map((s) => [s, windowFromDates(spans[s].start, spans[s].end, s === cur && born! <= today)]));
  // Tailored answers are kept for the sizes they were given for; when the sizes planned change (a new size now, a new
  // birth date or height), the routine moves onto the new sizes in order rather than being lost.
  const parsed = parseAnswers((k) => first(sp[k]) ?? null, (k) => {
    const v = sp[k];
    return v === undefined ? [] : Array.isArray(v) ? v : [v];
  }, born ? Number(born.slice(5, 7)) - 1 : new Date().getUTCMonth(), plan.length ? plan : [0, 1]);
  const answers = plan.length ? moveAnswers(parsed, plan) : parsed;
  if (born) answers.birthMonth = Number(born.slice(5, 7)) - 1;
  // A typical list (nothing tailored yet) has 1 light jacket in every size. No weather is assumed, so nothing warmer.
  // Tailoring starts from the same and can change it.
  const typical = first(sp.touched) === undefined;
  if (typical) for (const s of answers.sizes) answers.stages[s] = { ...answers.stages[s], gear: ['jacket'] };
  // No weather swaps here (as on Free): typical outfits follow the months each size is worn instead (warm pieces, cold
  // pieces, or one of each), and every outfit counts the same pieces all year.
  const kindOf = (s: number) => weatherKinds((windows[s] ?? sizeWindow(answers.birthMonth, s)).monthIdx);
  if (typical) {
    for (const s of answers.sizes) { const k = kindOf(s); answers.stages[s] = stageForWeather(answers.stages[s], k.warm, k.cold); }
    // Sizes worn in different weather are separate rounds, so each keeps its own outfits.
    answers.groups = typicalGroups(answers.sizes, (s) => { const k = kindOf(s); return `${k.warm ? 'w' : ''}${k.cold ? 'c' : ''}`; });
  }
  const counted = suggestAll(withoutSwaps(answers), answers.sizes, (size) => windows[size]?.season ?? seasonForSize(answers.birthMonth, size), (size) => windows[size]);
  // Short notes either way; until it's tailored, bodysuits, tops, pants or shorts and a dressy outfit are one line each.
  const results = counted.map(typical ? simplifyRows : shortNotes);

  // The same answers, handed to the signed-in survey so nothing has to be typed twice.
  const signupHref = `/signup?next=${encodeURIComponent(`/survey?${answersToParams(answers).toString()}`)}`;
  // The baby's details (birth date, size now, height) without the routine answers: where tailoring starts from.
  const base = new URLSearchParams();
  if (born) base.set('born', born);
  if (curSet !== null) base.set('cur', String(curSet));
  if (f) { base.set('sex', sex!); base.set('len', lenRaw!); base.set('on', on); }
  // This list as it stands (details and any answers), without the screen switch.
  const here = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (k !== 'view' && v !== undefined) for (const x of Array.isArray(v) ? v : [v]) here.append(k, x);
  const tailored = !typical;
  const tailorHref = `/calculator?${new URLSearchParams([...here, ['view', 'tailor']]).toString()}`;
  // Change: back to the first form, filled in with what was entered, keeping any tailored answers.
  const editHref = `/calculator?${new URLSearchParams([...here, ['view', 'edit']]).toString()}`;
  const editing = first(sp.view) === 'edit';
  const DETAIL_KEYS = ['born', 'cur', 'sex', 'len', 'on', 'view'];
  const kept = [...here].filter(([k]) => !DETAIL_KEYS.includes(k));

  // Tailoring: the same step-by-step questions as the signed-in survey, for these two sizes, then back to the list.
  if (cur !== null && first(sp.view) === 'tailor') {
    const initial = { ...answers, groups: answers.groups ?? typicalGroups(answers.sizes) };
    return (
      <SurveyWizard initial={initial} options={defaultOptions()} gearOptions={defaultGearOptions()} windows={windows} currentSize={cur}
        monthClasses={null} placeName={null} hasBirthDate back={`/calculator?${here.toString()}`} publicList={`/calculator?${base.toString()}`} fresh={typical} />
    );
  }

  const fieldCls = 'flex flex-col gap-1 text-sm font-medium';
  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-bold">How many baby clothes do you need?</h1>
        <p className="mt-1 text-muted">A shopping list for the size your baby wears now and the next one. No account needed.</p>
      </div>

      {cur === null || editing ? (
        <form method="get" className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 shadow-sm">
          <label className={fieldCls}>Baby&apos;s birth or due date
            <input className={`${inputCls} w-48`} type="date" name="born" required defaultValue={born ?? undefined} />
          </label>
          <label className={fieldCls}>Size they wear now <span className="font-normal text-muted">Optional</span>
            <select className={`${inputCls} w-56`} name="cur" defaultValue={curSet === null ? '' : String(curSet)}>
              <option value="">Go by age</option>
              {SURVEY_SIZES.map((s) => <option key={s} value={s}>{displaySize(s)}</option>)}
            </select>
          </label>
          <fieldset className="flex flex-col gap-3 border-t border-line pt-4">
            <legend className="text-sm font-medium">A recent height <span className="font-normal text-muted">Optional</span></legend>
            <p className="-mt-1 text-xs text-muted">The months then fit your baby&apos;s growth, not just their age. Nothing you enter here is saved.</p>
            <div className="flex flex-wrap items-end gap-3">
              <div role="radiogroup" aria-label="Growth chart" className="flex gap-2">
                {([['girls', 'Girl'], ['boys', 'Boy']] as const).map(([v, l]) => (
                  <label key={v} className="cursor-pointer">
                    <input type="radio" name="sex" value={v} className="peer sr-only" defaultChecked={sex === v} />
                    <span className="block rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink peer-focus-visible:ring-2 peer-focus-visible:ring-accent">{l}</span>
                  </label>
                ))}
              </div>
              <label className={fieldCls}>Height (inches)
                <input className={`${inputCls} w-28`} type="number" name="len" min={10} max={60} step="0.25" inputMode="decimal" defaultValue={lenRaw ?? undefined} />
              </label>
              <label className={fieldCls}>Measured on
                <input className={`${inputCls} w-44`} type="date" name="on" defaultValue={onRaw && onRaw <= today ? onRaw : today} max={today} />
              </label>
            </div>
          </fieldset>
          {editing && kept.map(([k, v], i) => <input key={`${k}-${i}`} type="hidden" name={k} value={v} />)}
          <div><button className={btnCls} type="submit">See my list</button></div>
        </form>
      ) : (
        <>
          {unusual && <p className="rounded-xl bg-warn-soft p-3 text-sm">That height looks unusual for this age, so the months below don&apos;t use it. <Link className="text-accent underline" href={editHref}>Check the number</Link></p>}
          {asked && !personal && !unusual && <p className="rounded-xl bg-warn-soft p-3 text-sm">To use a height, choose girl or boy and enter 10 to 60 inches, measured after the birth date. <Link className="text-accent underline" href={editHref}>Try again</Link></p>}
          <section className="flex flex-col gap-4" aria-live="polite">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold">Your shopping list</h2>
                <p className="text-sm text-muted">
                  {plan.map((s) => displaySize(s)).join(' and ')} · {f ? 'months from your baby’s height' : curSet !== null ? 'months from the size they wear now' : 'months from the birth or due date'}. <Link className="text-accent underline" href={editHref}>Change</Link>
                </p>
              </div>
              {tailored && <Link className={btnGhostCls} href={tailorHref}>Change my answers</Link>}
            </div>
            {!tailored && (
              <div className="flex flex-col gap-3 rounded-2xl bg-accent-soft p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm"><b>This is a typical list.</b> Tell us your laundry routine and what your baby wears for numbers that fit your family. About 2 minutes.</p>
                <Link className={`${btnCls} shrink-0`} href={tailorHref}>Tailor it to your routine</Link>
              </div>
            )}
            <ShoppingListCards results={results} />
            <PrintSheet results={results} detail={`${born && born > today ? 'Due' : 'Born'} ${new Date(`${born}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}`} />
            <p className="text-xs text-muted">Seasonal clothes like coats and swimsuits depend on your weather, so add what your months call for.</p>
          </section>

          <section className="grid items-center gap-5 rounded-2xl border border-accent bg-accent-soft p-5 sm:grid-cols-[1fr_1fr] print:hidden">
            <div className="flex flex-col gap-3">
              <h2 className="font-display text-xl font-bold">Save this list</h2>
              <p className="text-sm">Add what your baby already owns and see exactly what&apos;s missing. Your answers come with you.</p>
              <div><Link className={btnCls} href={signupHref}>Create a free account</Link></div>
            </div>
            <ShoppingListSample compact />
          </section>
        </>
      )}
      <p className="text-sm print:hidden"><Link className="text-accent underline" href="/size-timeline">What size when? See the months for each size</Link></p>
    </>
  );
}
