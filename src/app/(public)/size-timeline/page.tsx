import type { Metadata } from 'next';
import Link from 'next/link';
import { TimelineSample } from '@/components/samples';
import { btnCls, inputCls } from '@/components/ui';
import { SURVEY_SIZES, displaySize, sizeSpans } from '@/lib/domain';

export const metadata: Metadata = {
  title: 'What size when? Baby clothes sizes by month',
  description: 'Enter a birth or due date and see the months your baby is likely to wear each clothing size, from newborn to 5T, with the season for each.',
};

const SEASON = ['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer', 'Summer', 'Summer', 'Fall', 'Fall', 'Fall', 'Winter'];
const seasonsOf = (start: string, end: string) => {
  // Every season the size is worn in (northern hemisphere), in order.
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  const stop = new Date(`${end}T00:00:00Z`);
  while (d < stop) {
    const s = SEASON[d.getUTCMonth()];
    if (out[out.length - 1] !== s) out.push(s);
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out.join(', ');
};

/** Public: from a birth or due date, the months each size is typically worn. No account needed. */
export default async function SizeTimelinePage({ searchParams }: { searchParams: Promise<{ born?: string }> }) {
  const { born: raw } = await searchParams;
  const born = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
  const today = new Date().toISOString().slice(0, 10);
  const spans = born ? sizeSpans({ forecast: null, today, current: null, born, orders: SURVEY_SIZES }) : {};
  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-bold">What size when?</h1>
        <p className="mt-1 text-muted">Enter a birth or due date to see the months a typical baby wears each size, from newborn to 5T. No account needed.</p>
      </div>
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4">
        <label className="flex flex-col gap-1 text-sm font-medium">Birth or due date
          <input className={`${inputCls} w-48`} type="date" name="born" defaultValue={born ?? ''} required />
        </label>
        <button className={btnCls} type="submit">Show sizes</button>
      </form>
      {!born && <TimelineSample full />}
      {born && (
        <>
          <table className="w-full overflow-hidden rounded-xl border border-line bg-surface text-left text-sm">
            <thead className="text-muted"><tr><th className="px-4 py-2 font-medium">Size</th><th className="px-2 py-2 font-medium">Months</th><th className="px-4 py-2 font-medium">Seasons</th></tr></thead>
            <tbody>
              {SURVEY_SIZES.filter((s) => spans[s]).map((s) => (
                <tr key={s} className={`border-t border-line ${spans[s].end <= today ? 'text-muted' : ''}`}>
                  <td className="px-4 py-2 font-semibold">{displaySize(s)}</td>
                  <td className="px-2 py-2">{spans[s].label.replace(/^Now/, '')}</td>
                  <td className="px-4 py-2 text-muted">{seasonsOf(spans[s].start, spans[s].end)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm text-muted">Typical ages from the size chart. Babies grow at their own pace, so check fit before buying ahead.</p>
          <section className="flex flex-col gap-2 rounded-xl bg-accent p-4 text-accent-ink">
            <b>Save this and track what you have</b>
            <span className="text-sm opacity-90">A free account keeps these dates, turns them into goals for each size, and shows what to buy and when.</span>
            <div><Link className="inline-flex h-10 items-center rounded-full bg-accent-ink px-4 text-sm font-bold text-accent" href="/signup">Create a free account</Link></div>
          </section>
        </>
      )}
      <p className="text-sm"><Link className="text-accent underline" href="/calculator">How many of each to have? Try the calculator</Link></p>
    </>
  );
}
