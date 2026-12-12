import type { Metadata } from 'next';
import Link from 'next/link';
import { TimelineSample } from '@/components/samples';
import { btnCls, inputCls } from '@/components/ui';
import { ForecastChart } from '@/components/forecast-chart';
import { SURVEY_SIZES, displaySize, forecast, sizeSpans, transition, type Sex } from '@/lib/domain';

export const metadata: Metadata = {
  title: 'What size when? Baby clothes sizes by month',
  description: 'Enter a birth or due date, and optionally a recent height, to see the months your baby is likely to wear each clothing size, from newborn to 5T.',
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

/** Size name, or nothing for a size past the chart (the growth chart can reach beyond 5T). */
const sizeName = (order: number) => { try { return displaySize(order); } catch { return ''; } };
const monthYear = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * Public: from a birth or due date, the months each size is typically worn. With a recent length (and boy or girl, for the
 * growth chart), the months come from a personal forecast instead, with the growth chart. Nothing is saved. No account needed.
 */
export default async function SizeTimelinePage({ searchParams }: { searchParams: Promise<{ born?: string; sex?: string; len?: string; on?: string }> }) {
  const sp = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const born = sp.born && /^\d{4}-\d{2}-\d{2}$/.test(sp.born) ? sp.born : null;
  const sex: Sex | null = sp.sex === 'girls' || sp.sex === 'boys' ? sp.sex : null;
  const len = Number(sp.len);
  const on = sp.on && /^\d{4}-\d{2}-\d{2}$/.test(sp.on) && sp.on <= today ? sp.on : today;
  const personal = born && sex && len >= 10 && len <= 60 && on >= born ? { sex, m: [{ date: on, lengthIn: len }] } : null;
  let chartF = null;
  let spanF = null;
  if (personal && born) {
    try {
      chartF = forecast(personal.sex, born, personal.m, today, 24);
      spanF = forecast(personal.sex, born, personal.m, today, 60);
    } catch { chartF = spanF = null; }
  }
  // A length far outside the growth chart for that age is almost always a typo (42 in for a newborn): ask to check it.
  const unusual = Boolean(chartF && chartF.points.some((pt) => !Number.isFinite(pt.z) || Math.abs(pt.z) > 4));
  if (unusual) chartF = spanF = null;
  const spans = born ? sizeSpans({ forecast: spanF, today, current: null, born, orders: SURVEY_SIZES }) : {};
  const next = chartF ? transition(chartF).next : null;
  // With a measurement, sizes below the one worn now are already outgrown: leave them out rather than squeeze them into today.
  const nowSize = spanF ? transition(spanF).now : null;
  const asked = Boolean(sp.len);
  return (
    <>
      <div>
        <h1 className="font-display text-3xl font-bold">What size when?</h1>
        <p className="mt-1 text-muted">Enter a birth or due date to see the months a typical baby wears each size, from newborn to 5T. Add a recent height to make it personal. No account needed.</p>
      </div>
      <form method="get" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
        <label className="flex flex-col gap-1 text-sm font-medium">Birth or due date
          <input className={`${inputCls} w-48`} type="date" name="born" defaultValue={born ?? ''} max="2035-12-31" required />
        </label>
        <details className="group" open={asked || undefined}>
          <summary className="cursor-pointer list-none text-sm font-bold text-accent [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">+ Make it personal with a recent length</span>
            <span className="hidden group-open:inline">Make it personal (optional)</span>
          </summary>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">Growth chart
              <select className={`${inputCls} w-32`} name="sex" defaultValue={sex ?? ''}>
                <option value="">Choose</option>
                <option value="girls">Girl</option>
                <option value="boys">Boy</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">Length (inches)
              <input className={`${inputCls} w-28`} type="number" name="len" min={10} max={60} step="0.25" inputMode="decimal" defaultValue={sp.len ?? ''} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">Measured on
              <input className={`${inputCls} w-44`} type="date" name="on" defaultValue={sp.on ?? today} max={today} />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted">Nothing you enter here is saved.</p>
        </details>
        <div><button className={btnCls} type="submit">Show sizes</button></div>
      </form>
      {unusual && <p className="rounded-lg bg-warn-soft p-3 text-sm">That length looks unusual for this age. Check the number and the birth and measured dates; the sizes below are from age alone.</p>}
      {asked && !personal && born && <p className="rounded-lg bg-warn-soft p-3 text-sm">For a personal forecast, choose girl or boy and enter a length between 10 and 60 inches, measured after the birth date.</p>}
      {chartF && personal && (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
          {next
            ? <p className="text-lg">Next size: <b className="text-accent">{sizeName(next.size)}</b>, likely around <b>{monthYear(next.date)}</b>.</p>
            : <p className="text-lg">Likely to stay in <b className="text-accent">{sizeName(transition(chartF).now)}</b> for a while.</p>}
          <ForecastChart f={chartF} sex={personal.sex} offset={0} sizeNames={Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i, sizeName(i)]))} />
          <p className="text-xs text-muted">An estimate from one measurement, using the WHO growth standard and a standard US size chart. Adding another height later makes it sharper.</p>
        </section>
      )}
      {!born && <TimelineSample full />}
      {born && (
        <>
          <table className="w-full overflow-hidden rounded-xl border border-line bg-surface text-left text-sm">
            <thead className="text-muted"><tr><th className="px-4 py-2 font-medium">Size</th><th className="px-2 py-2 font-medium">Months</th><th className="px-4 py-2 font-medium">Seasons</th></tr></thead>
            <tbody>
              {SURVEY_SIZES.filter((s) => spans[s] && (nowSize === null || s >= nowSize)).map((s) => (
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
            <b>{personal ? 'Save this forecast' : 'Save this and track what you have'}</b>
            <span className="text-sm opacity-90">{personal ? 'Add their height as they grow and the forecast stays up to date, with a shopping list for every size.' : 'A free account keeps these dates, turns them into goals for each size, and shows what to buy and when.'}</span>
            <div><Link className="inline-flex h-10 items-center rounded-full bg-accent-ink px-4 text-sm font-bold text-accent" href="/signup">Create a free account</Link></div>
          </section>
        </>
      )}
      <p className="text-sm"><Link className="text-accent underline" href="/calculator">How many of each to have? Try the calculator</Link></p>
    </>
  );
}
