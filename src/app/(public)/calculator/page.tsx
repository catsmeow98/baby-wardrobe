import type { Metadata } from 'next';
import Link from 'next/link';
import { LifestyleFields } from '@/components/survey-fields';
import { SurveyBuilder } from '@/components/survey-builder';
import { SurveyResults } from '@/components/survey-results';
import { btnCls, inputCls } from '@/components/ui';
import { ShoppingListSample } from '@/components/samples';
import { SURVEY_SIZES, answersToParams, displaySize, forecast, parseAnswers, seasonForSize, sizeSpans, suggestAll, transition, windowFromDates, type Sex } from '@/lib/domain';

export const metadata: Metadata = {
  title: 'How many baby clothes do you need?',
  description:
    'A free calculator that suggests how many bodysuits, sleepers, pants and more to have in every baby size from newborn to 5T, based on laundry, climate and what your baby wears.',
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
  const answers = parseAnswers((k) => (k === 'size' ? null : first(sp[k]) ?? null), (k) => {
    if (k === 'size') return plan.map(String);
    const v = sp[k];
    return v === undefined ? [] : Array.isArray(v) ? v : [v];
  }, born ? Number(born.slice(5, 7)) - 1 : new Date().getUTCMonth(), plan.length ? plan : [0, 1]);
  if (plan.length) answers.sizes = plan;
  if (born) answers.birthMonth = Number(born.slice(5, 7)) - 1;
  const results = suggestAll(answers, answers.sizes, (size) => windows[size]?.season ?? seasonForSize(answers.birthMonth, size), (size) => windows[size]);

  // The same answers, handed to the signed-in survey so nothing has to be typed twice.
  const signupHref = `/signup?next=${encodeURIComponent(`/survey?${answersToParams(answers).toString()}`)}`;

  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-bold">How many baby clothes do you need?</h1>
        <p className="mt-1 text-muted">
          Answer a few questions about laundry, weather and what your baby wears, and get a suggested count for each type of clothing. Start with your baby&apos;s birth or due date, and we&apos;ll plan the size they wear now and the next one, with the months for each. No account needed.
        </p>
      </div>

      <p className="text-sm"><Link className="text-accent underline" href="/size-timeline">What size when? See the months for each size from a birth date</Link></p>
      {cur === null ? (
        <form method="get" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
          <label className="flex flex-col gap-1 text-sm font-medium">Baby&apos;s birth or due date
            <input className={`${inputCls} w-48`} type="date" name="born" required />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">Size they wear now <span className="font-normal text-muted">(optional)</span>
            <select className={`${inputCls} w-56`} name="cur" defaultValue="">
              <option value="">Go by age</option>
              {SURVEY_SIZES.map((s) => <option key={s} value={s}>{displaySize(s)}</option>)}
            </select>
          </label>
          <details className="group">
            <summary className="cursor-pointer list-none text-sm font-bold text-accent [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">+ Make it personal with a recent length</span>
              <span className="hidden group-open:inline">Make it personal (optional)</span>
            </summary>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1 text-sm font-medium">Growth chart
                <select className={`${inputCls} w-32`} name="sex" defaultValue="">
                  <option value="">Choose</option>
                  <option value="girls">Girl</option>
                  <option value="boys">Boy</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">Length (inches)
                <input className={`${inputCls} w-28`} type="number" name="len" min={10} max={60} step="0.25" inputMode="decimal" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">Measured on
                <input className={`${inputCls} w-44`} type="date" name="on" defaultValue={today} max={today} />
              </label>
            </div>
            <p className="mt-2 text-xs text-muted">Length is on most checkup summaries. The months then come from your baby&apos;s growth, not just age. Nothing you enter here is saved.</p>
          </details>
          <div><button className={btnCls} type="submit">Start</button></div>
        </form>
      ) : (
        <form method="get" className="grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2">
          <input type="hidden" name="touched" value="1" />
          <input type="hidden" name="born" value={born ?? ''} />
          {curSet !== null && <input type="hidden" name="cur" value={curSet} />}
          {f && <><input type="hidden" name="sex" value={sex!} /><input type="hidden" name="len" value={lenRaw} /><input type="hidden" name="on" value={on} /></>}
          {unusual && <p className="col-span-full rounded-lg bg-warn-soft p-3 text-sm">That length looks unusual for this age, so the months below don&apos;t use it. <Link className="text-accent underline" href="/calculator">Check the number</Link></p>}
          {asked && !personal && !unusual && <p className="col-span-full rounded-lg bg-warn-soft p-3 text-sm">To use a length, choose girl or boy and enter 10 to 60 inches, measured after the birth date. <Link className="text-accent underline" href="/calculator">Try again</Link></p>}
          <p className="col-span-full text-sm">Planning <b>{plan.map((s) => displaySize(s)).join(' and ')}</b>, {born && born > today ? 'the first size' : 'the size your baby wears now'}{plan.length > 1 ? ' and the next one' : ''}. <Link className="text-accent underline" href="/calculator">Change</Link></p>
          <LifestyleFields answers={answers} />
          <SurveyBuilder initial={answers.stages} initialSizes={answers.sizes} birthMonth={answers.birthMonth} currentSize={cur} windows={windows} lockSizes />
          <div className="col-span-full"><button className={btnCls} type="submit">Update suggestions</button></div>
        </form>
      )}

      {cur !== null && <>
      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4" aria-live="polite">
        <h2 className="font-display text-xl font-bold">Suggested for each size</h2>
        <p className="text-sm text-muted">{f ? `Months from your baby\u2019s ${len} in length on ${new Date(`${on}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}, using the WHO growth standard.` : curSet !== null ? 'Months from the size they wear now, for the usual length of each size.' : 'Months from the birth or due date, for a typical baby.'} Adjust for your seasons.</p>
        <SurveyResults results={results} />
      </section>

      <section className="grid items-center gap-5 rounded-2xl border border-accent bg-accent-soft p-5 sm:grid-cols-[1fr_1fr]">
        <div className="flex flex-col gap-3">
          <h2 className="font-display text-xl font-bold">Save this and track what you have</h2>
          <p className="text-sm">Add what your baby owns and get a shopping list for every size. Your answers come with you.</p>
          <div><Link className={btnCls} href={signupHref}>Create a free account</Link></div>
        </div>
        <ShoppingListSample compact />
      </section>
      </>}
    </>
  );
}
