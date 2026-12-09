import type { Metadata } from 'next';
import Link from 'next/link';
import { LifestyleFields } from '@/components/survey-fields';
import { SurveyBuilder } from '@/components/survey-builder';
import { SurveyResults } from '@/components/survey-results';
import { btnCls, inputCls } from '@/components/ui';
import { ShoppingListSample } from '@/components/samples';
import { SURVEY_SIZES, answersToParams, displaySize, parseAnswers, seasonForSize, sizeSpans, suggestAll, windowFromDates } from '@/lib/domain';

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
  const spans = born ? sizeSpans({ forecast: null, today, current: curSet, born, orders: SURVEY_SIZES, chain: true }) : {};
  const byAge = SURVEY_SIZES.find((s) => spans[s] && spans[s].start <= today && spans[s].end > today);
  const cur = !born ? null : curSet ?? byAge ?? (born > today ? 0 : SURVEY_SIZES[SURVEY_SIZES.length - 1]);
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
          <div><button className={btnCls} type="submit">Start</button></div>
        </form>
      ) : (
        <form method="get" className="grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2">
          <input type="hidden" name="touched" value="1" />
          <input type="hidden" name="born" value={born ?? ''} />
          {curSet !== null && <input type="hidden" name="cur" value={curSet} />}
          <p className="col-span-full text-sm">Planning <b>{plan.map((s) => displaySize(s)).join(' and ')}</b>, {born && born > today ? 'the first size' : 'the size your baby wears now'}{plan.length > 1 ? ' and the next one' : ''}. <Link className="text-accent underline" href="/calculator">Change</Link></p>
          <LifestyleFields answers={answers} />
          <SurveyBuilder initial={answers.stages} initialSizes={answers.sizes} birthMonth={answers.birthMonth} currentSize={cur} windows={windows} lockSizes />
          <div className="col-span-full"><button className={btnCls} type="submit">Update suggestions</button></div>
        </form>
      )}

      {cur !== null && <>
      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4" aria-live="polite">
        <h2 className="font-display text-xl font-bold">Suggested for each size</h2>
        <p className="text-sm text-muted">Each size is planned for the season it is likely to fall in, estimated from the birth or due month.</p>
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
