import type { Metadata } from 'next';
import Link from 'next/link';
import { LifestyleFields } from '@/components/survey-fields';
import { SurveyBuilder } from '@/components/survey-builder';
import { SurveyResults } from '@/components/survey-results';
import { btnCls, inputCls } from '@/components/ui';
import { ShoppingListSample } from '@/components/samples';
import { SURVEY_SIZES, answersToParams, displaySize, parseAnswers, seasonForSize, suggestAll } from '@/lib/domain';

export const metadata: Metadata = {
  title: 'How many baby clothes do you need?',
  description:
    'A free calculator that suggests how many bodysuits, sleepers, pants and more to have in every baby size from newborn to 5T, based on laundry, climate and what your baby wears.',
};

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CalculatorPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  // One size ahead: ask the size worn now first, then plan that size and the next one.
  const curRaw = Number(first(sp.cur));
  const cur = first(sp.cur) !== undefined && SURVEY_SIZES.includes(curRaw) ? curRaw : null;
  const plan = cur === null ? [] : SURVEY_SIZES.filter((s) => s >= cur).slice(0, 2);
  const answers = parseAnswers((k) => (k === 'size' ? null : first(sp[k]) ?? null), (k) => {
    if (k === 'size') return plan.map(String);
    const v = sp[k];
    return v === undefined ? [] : Array.isArray(v) ? v : [v];
  }, new Date().getUTCMonth(), plan.length ? plan : [0, 1]);
  if (plan.length) answers.sizes = plan;
  const results = suggestAll(answers, answers.sizes, (size) => seasonForSize(answers.birthMonth, size));

  // The same answers, handed to the signed-in survey so nothing has to be typed twice.
  const signupHref = `/signup?next=${encodeURIComponent(`/survey?${answersToParams(answers).toString()}`)}`;

  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-bold">How many baby clothes do you need?</h1>
        <p className="mt-1 text-muted">
          Answer a few questions about laundry, weather and what your baby wears, and get a suggested count for each type of clothing. Tell us the size your baby wears now, and we&apos;ll plan it and the next one. No account needed.
        </p>
      </div>

      <p className="text-sm"><Link className="text-accent underline" href="/size-timeline">What size when? See the months for each size from a birth date</Link></p>
      {cur === null ? (
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
          <label className="flex flex-col gap-1 text-sm font-medium">What size does your baby wear now?
            <select className={`${inputCls} w-56`} name="cur" defaultValue="0" required>
              <option value="0">Expecting, or Newborn</option>
              {SURVEY_SIZES.filter((s) => s > 0).map((s) => <option key={s} value={s}>{displaySize(s)}</option>)}
            </select>
          </label>
          <button className={btnCls} type="submit">Start</button>
        </form>
      ) : (
        <form method="get" className="grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2">
          <input type="hidden" name="touched" value="1" />
          <input type="hidden" name="cur" value={cur} />
          <p className="col-span-full text-sm">Planning <b>{plan.map((s) => displaySize(s)).join(' and ')}</b>, the size your baby wears now{plan.length > 1 ? ' and the next one' : ''}. <Link className="text-accent underline" href="/calculator">Change</Link></p>
          <LifestyleFields answers={answers} />
          <SurveyBuilder initial={answers.stages} initialSizes={answers.sizes} birthMonth={answers.birthMonth} currentSize={cur} hot={answers.hot} cold={answers.cold} lockSizes />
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
