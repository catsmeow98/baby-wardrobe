import type { Metadata } from 'next';
import Link from 'next/link';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { NoChild } from '@/components/no-child';
import { Pill } from '@/components/pill';
import { btnCls, btnGhostCls, inputCls, labelCls } from '@/components/ui';
import { sizeName } from '@/lib/db';
import { fitWord, sizeFor, sizeWindow, transition, MAX_AGE_MONTHS } from '@/lib/domain';
import { forecastFor, loadBrands, loadMeasurements, todayIso } from '@/lib/forecast-data';
import { ForecastChart } from '@/components/forecast-chart';
import { PremiumPreview } from '@/components/premium';
import type { Sex } from '@/lib/domain';
import { addMeasurement, deleteMeasurement } from './actions';
import { Initial } from '@/components/initial';
import { initialOf } from '@/lib/household-data';

export const metadata: Metadata = { title: 'Forecast' };

const month = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const HORIZONS = [6, 12, 24];
const cardCls = 'rounded-xl border border-line bg-surface';

export default async function ForecastPage({ searchParams }: { searchParams: Promise<{ brand?: string; h?: string; error?: string; ok?: string; kid?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <NoChild />;
  // One child at a time, by pill (default the first).
  const child = ctx.children.find((c) => c.id === sp.kid) ?? ctx.children[0];
  const curFrom = ctx.sizesOf.get(child.id)?.from ?? null;
  const curTo = ctx.sizesOf.get(child.id)?.to ?? null;
  const kidQ = ctx.children.length > 1 ? `kid=${child.id}&` : '';
  const horizon = HORIZONS.includes(Number(sp.h)) ? Number(sp.h) : 12;

  const [measurements, brands] = await Promise.all([loadMeasurements(ctx, child.id), loadBrands(ctx)]);
  const brand = brands.find((b) => b.id === sp.brand) ?? null;
  const offset = brand ? brand.offset : 0;
  const f = forecastFor(ctx, measurements, horizon, child);
  const t = f ? transition(f, offset) : null;
  const nameOf = (order: number) => {
    const s = ctx.sizeByOrder.get(order);
    return s ? sizeName(s) : '';
  };
  const href = (b: string | null, h: number) => `/forecast?${kidQ}${b ? `brand=${b}&` : ''}h=${h}`;
  const ready = Boolean(child.birth_date && child.growth_reference);
  const latest = measurements[measurements.length - 1];
  const rated = brands.filter((b) => b.stats.n > 0);
  const chartName = (b: (typeof brands)[number]) => `${b.name}${Math.abs(b.offset) >= 0.01 ? (b.offset > 0 ? ' · runs large' : ' · runs small') : ''}`;
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`;

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Size forecast</h1>
        <details className="relative">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-surface text-xl leading-none [&::-webkit-details-marker]:hidden" aria-label="More forecast options">⋯</summary>
          <div className="absolute right-0 z-20 mt-2 flex w-64 flex-col rounded-xl border border-line bg-surface p-1.5 text-sm shadow-lg">
            <Link className="rounded-lg px-3 py-2.5 hover:bg-accent-soft" href="/settings?s=children">Birth date and growth reference</Link>
            <Link className="rounded-lg px-3 py-2.5 hover:bg-accent-soft" href="/brands">Brands and how they fit</Link>
          </div>
        </details>
      </div>
      <FormMessage error={sp.error} message={sp.ok} />
      {ctx.children.length > 1 && (
        <nav aria-label="Whose forecast" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {ctx.children.map((c) => (
            <Link key={c.id} href={`/forecast?kid=${c.id}`} aria-current={c.id === child.id ? 'true' : undefined}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border pl-1.5 pr-3 text-sm ${c.id === child.id ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>
              <Initial letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />{c.name}
            </Link>
          ))}
        </nav>
      )}

      {!child.birth_date && child.due_date && (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
          <div>
            <h2 className="font-display text-lg font-bold">{child.name} is due {day(child.due_date)}</h2>
            <p className="text-sm text-muted">Until there is a birth date and a measurement, these are the months a typical baby wears each size.</p>
          </div>
          <ul className="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1.5 text-sm">
            {ctx.sizes.filter((z) => z.sort_order <= 6).map((z) => {
              const w = sizeWindow(Number(child.due_date!.slice(5, 7)) - 1, z.sort_order);
              return <li key={z.id} className="contents"><b>{sizeName(z)}</b><span className="text-muted">{w.months}</span></li>;
            })}
          </ul>
          <Link className="text-sm text-accent underline" href="/settings?s=children">Add the birth date once {child.name} arrives</Link>
        </section>
      )}

      {!ready && !(!child.birth_date && child.due_date) && (
        <div className="rounded-xl border border-dashed border-line p-5">
          <p className="mb-3">To place measurements on a growth curve, {child.name} needs a birth date and a growth reference.</p>
          <Link className={btnGhostCls} href="/settings?s=children">Edit {child.name}</Link>
        </div>
      )}

      {f && t && (
        <section className="flex justify-between gap-3 rounded-xl bg-accent p-4 text-accent-ink">
          <span className="flex flex-col">
            <span className="text-xs uppercase tracking-wide opacity-80">Now</span>
            <b className="font-display text-3xl">{nameOf(t.now)}</b>
            <span className="text-sm opacity-85">{f.percentile}th percentile length</span>
          </span>
          <span className="flex flex-col text-right">
            <span className="text-xs uppercase tracking-wide opacity-80">Next</span>
            {t.next ? <><b className="text-lg">{nameOf(t.next.size)}</b><span className="text-sm opacity-85">around {month(t.next.date)}</span></>
              : <><b className="text-lg">{nameOf(t.now)}</b><span className="text-sm opacity-85">through {month(t.end)}</span></>}
          </span>
        </section>
      )}

      {ready && measurements.length > 0 && !f && (
        <p className="rounded-xl border border-dashed border-line p-5 text-muted">
          None of the measurements fall between birth and {MAX_AGE_MONTHS} months, which is the range the growth reference covers.
        </p>
      )}

      {f && t && (
        <section className={`${cardCls} flex flex-col gap-3 p-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <details className="relative">
              <summary className="flex h-9 cursor-pointer list-none items-center gap-1 rounded-[10px] border border-accent px-3 text-sm font-bold text-accent [&::-webkit-details-marker]:hidden">
                Chart: {brand ? brand.name : 'Standard'} <span aria-hidden="true">▾</span>
              </summary>
              <div className="absolute left-0 z-20 mt-2 flex w-64 flex-col rounded-xl border border-line bg-surface p-1.5 text-sm shadow-lg">
                <Link href={href(null, horizon)} aria-current={!brand ? 'true' : undefined} className={`rounded-lg px-3 py-2.5 hover:bg-accent-soft ${!brand ? 'font-bold text-accent' : ''}`}>Standard US chart</Link>
                {brands.map((b) => (
                  <Link key={b.id} href={href(b.id, horizon)} aria-current={brand?.id === b.id ? 'true' : undefined}
                    className={`rounded-lg px-3 py-2.5 hover:bg-accent-soft ${brand?.id === b.id ? 'font-bold text-accent' : ''}`}>{chartName(b)}</Link>
                ))}
              </div>
            </details>
            <div className="flex gap-1.5" role="group" aria-label="Months ahead">
              {HORIZONS.map((h) => (
                <Link key={h} href={href(brand?.id ?? null, h)} aria-current={h === horizon ? 'true' : undefined} className={chip(h === horizon)}>{h}m</Link>
              ))}
            </div>
          </div>
          {ctx.plan.premium ? (
            <ForecastChart f={f} sex={child.growth_reference as Sex} offset={offset} sizeLabel={nameOf} />
          ) : (
            <>
              {/* Free: a simple table of each size and its months; the chart is a Premium preview. */}
              <table className="w-full text-left text-sm">
                <thead className="text-muted"><tr><th className="py-1.5 pr-3 font-medium">Size</th><th className="font-medium">Expected</th></tr></thead>
                <tbody>
                  {(() => {
                    const runs: { size: number; from: string; to: string }[] = [];
                    for (const r of f.rows) {
                      const size = sizeFor(r.mid, offset);
                      const last = runs[runs.length - 1];
                      if (last && last.size === size) last.to = r.date; else runs.push({ size, from: r.date, to: r.date });
                    }
                    return runs.map((x, i) => (
                      <tr key={`${x.size}-${i}`} className="border-t border-line">
                        <td className="py-1.5 pr-3 font-semibold">{nameOf(x.size)}</td>
                        <td className="text-muted">{i === 0 ? 'Now' : month(x.from)}{x.to !== x.from || i === 0 ? ` to ${month(x.to)}` : ''}</td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
              <PremiumPreview title="Growth chart" what="See measurements on the growth curve, the likely range ahead, and where each size starts." note={`${child.name}'s chart, shown blurred`}>
                <ForecastChart f={f} sex={child.growth_reference as Sex} offset={offset} sizeLabel={nameOf} />
              </PremiumPreview>
            </>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer font-bold text-accent">How to read this</summary>
            <div className="mt-2 flex flex-col gap-2 text-muted">
              <p>
                Length is around the <b className="text-ink">{f.percentile}th percentile</b> on the {child.growth_reference} reference.{' '}
                {t.next
                  ? <>On the {brand ? brand.name : 'standard'} chart, {child.name} is likely to move into <b className="text-ink">{nameOf(t.next.size)}</b> around <b className="text-ink">{month(t.next.date)}</b>.</>
                  : <>On the {brand ? brand.name : 'standard'} chart, {child.name} stays in <b className="text-ink">{nameOf(t.now)}</b> through {month(t.end)}.</>}
              </p>
              <p>Grey lines are the 3rd, 50th and 97th percentiles. Dots are measurements. The dashed line is the projection and the shaded band its likely range, which widens as time passes since the last measurement. Orange dashed lines show where the chart moves up a size.</p>
              {f.rows[f.rows.length - 1].age >= MAX_AGE_MONTHS - 0.01 && <p>The growth reference ends at {MAX_AGE_MONTHS} months, so the forecast stops there.</p>}
            </div>
          </details>
          {child.current_size_id && curFrom !== null && (t.now < curFrom || t.now > (curTo ?? curFrom)) && (
            <p className="text-sm text-muted">
              {child.name} is set to {curTo !== null && curTo !== curFrom ? `${nameOf(curFrom)} to ${nameOf(curTo)}` : nameOf(curFrom)}, but this chart puts their current length in {nameOf(t.now)}. Update the measurement or the size if one is out of date.
            </p>
          )}
        </section>
      )}

      <section className={`${cardCls} flex flex-col gap-2 px-4 pb-3 pt-3`}>
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Measurements</h2>
          {measurements.length > 1 && <a className="text-sm font-bold text-accent underline" href="#all-measurements">See all {measurements.length}</a>}
        </div>
        {latest ? (
          <div className="flex min-h-12 items-center justify-between gap-3 border-t border-line">
            <span>{day(latest.date)} <b className="ml-1 tabular-nums">{latest.lengthIn} in</b></span>
            <form action={deleteMeasurement}>
              <input type="hidden" name="id" value={latest.id} />
              <input type="hidden" name="childId" value={child.id} />
              <button className="text-sm text-bad underline" type="submit">Delete</button>
            </form>
          </div>
        ) : <p className="text-sm text-muted">No measurements yet. Add one to see a forecast; the latest two are used.</p>}
        <details className="group">
          <summary className={`${btnCls} w-full cursor-pointer list-none justify-center group-open:hidden [&::-webkit-details-marker]:hidden`}>+ Add a measurement</summary>
          <form action={addMeasurement} className="flex flex-wrap items-end gap-2 pt-1">
            <input type="hidden" name="childId" value={child.id} />
            <label className={labelCls}>Date<input className={inputCls} type="date" name="date" defaultValue={todayIso()} max={todayIso()} required /></label>
            <label className={labelCls}>Length (inches)<input className={`${inputCls} w-28`} type="number" name="length" min={10} max={60} step="0.25" inputMode="decimal" required /></label>
            <button className={btnCls} type="submit">Add</button>
          </form>
        </details>
      </section>

      <section className={`${cardCls} px-4`}>
        <Link href="/brands" className="flex min-h-14 items-center justify-between gap-3 py-2">
          <span className="flex min-w-0 flex-col">
            <b className="text-sm">Brand fit</b>
            <span className="truncate text-xs text-muted">{rated.length ? rated.slice(0, 3).map((b) => `${b.name} ${fitWord(b.stats.adjust).toLowerCase()}`).join(' · ') : 'Rate how items fit to tune each brand’s chart'}</span>
          </span>
          <span className="text-sm font-bold text-accent">Brands ›</span>
        </Link>
        {f && (
          <details className="border-t border-line">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-sm font-bold [&::-webkit-details-marker]:hidden">Month by month <span className="text-muted" aria-hidden="true">›</span></summary>
            <div className="overflow-x-auto pb-3">
              <table className="w-full text-left text-sm">
                <thead className="text-muted"><tr><th className="py-1.5 pr-3 font-medium">Month</th><th className="pr-3 font-medium">Age</th><th className="pr-3 font-medium">Likely length</th><th className="font-medium">Size</th></tr></thead>
                <tbody>
                  {f.rows.map((r, i) => {
                    const size = sizeFor(r.mid, offset);
                    const changed = i > 0 && size !== sizeFor(f.rows[i - 1].mid, offset);
                    return (
                      <tr key={r.month} className="border-t border-line">
                        <td className="py-1.5 pr-3">{month(r.date)}{r.month === 0 ? ' (now)' : ''}</td>
                        <td className="pr-3 tabular-nums">{r.age.toFixed(1)} mo</td>
                        <td className="pr-3 tabular-nums">{r.low.toFixed(1)} to {r.high.toFixed(1)} in</td>
                        <td>{nameOf(size)} {changed && <Pill tone="notyet">New size</Pill>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        )}
        {measurements.length > 1 && (
          <details id="all-measurements" className="scroll-mt-4 border-t border-line">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-sm font-bold [&::-webkit-details-marker]:hidden">All measurements <span className="text-muted" aria-hidden="true">›</span></summary>
            <ul className="pb-2">
              {[...measurements].reverse().map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
                  <span>{day(m.date)} <b className="tabular-nums">{m.lengthIn} in</b></span>
                  <form action={deleteMeasurement}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="childId" value={child.id} />
                    <button className="text-sm text-bad underline" type="submit">Delete</button>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
      <p className="text-xs text-muted">
        An estimate from the WHO growth standard and Carter&apos;s size chart, not a prediction. Children change percentiles and brands size differently, so check fit before buying ahead.
      </p>
    </>
  );
}
