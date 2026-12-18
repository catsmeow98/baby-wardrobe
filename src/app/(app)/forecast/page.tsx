import type { Metadata } from 'next';
import Link from 'next/link';
import { DriftQuestion } from '@/components/drift-question';
import { PopupSheet } from '@/components/popup-sheet';
import { sizeRuns } from '@/lib/size-runs';
import { setChildSize } from '../children/actions';
import { driftOf } from '@/lib/chart-fit-data';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { NoChild } from '@/components/no-child';
import { btnCls, btnGhostCls, inputCls, labelCls } from '@/components/ui';
import { sizeName } from '@/lib/db';
import { monYY, nextFrom, sizeFor, sizeWindow, transition, MAX_AGE_MONTHS } from '@/lib/domain';
import { forecastFor, loadMeasurements, todayIso } from '@/lib/forecast-data';
import { ForecastChart } from '@/components/forecast-chart';
import { AllMeasurements } from '@/components/all-measurements';
import type { Sex } from '@/lib/domain';
import { addMeasurement, deleteMeasurement } from './actions';
import { Initial, kidChipOn, toneBg, toneHex } from '@/components/initial';
import { initialOf } from '@/lib/household-data';
import { ageText } from '@/lib/age-text';
import { ordinal } from '@/lib/ordinal';

export const metadata: Metadata = { title: 'Forecast' };

const month = (iso: string) => monYY(iso);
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

  const measurements = await loadMeasurements(ctx, child.id);
  // Brand charts (fit ratings) are hidden for now: always the standard chart.
  const f = forecastFor(ctx, measurements, horizon, child);
  // Sizes follow the child: the chart shifted by how far they run from it (transition adds it itself).
  const offset = f?.fitOffset ?? 0;
  const t = f ? transition(f, 0) : null;
  // Now is the size set on the child (the chart can disagree); next is the one after it, when the forecast gets there.
  const next = f ? nextFrom(f, curTo ?? curFrom ?? t!.now) : null;
  const drift = await driftOf(ctx, child);
  const span = ctx.sizesOf.get(child.id);
  const nameOf = (order: number) => {
    const s = ctx.sizeByOrder.get(order);
    return s ? sizeName(s) : '';
  };
  const href = (h: number) => `/forecast?${kidQ}h=${h}`;
  const ready = Boolean(child.birth_date && child.growth_reference);
  const latest = measurements[measurements.length - 1];
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`;

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Size forecast</h1>
        <details className="relative">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-surface text-xl leading-none [&::-webkit-details-marker]:hidden" aria-label="More forecast options">⋯</summary>
          <div className="absolute right-0 z-20 mt-2 flex w-64 flex-col rounded-xl border border-line bg-surface p-1.5 text-sm shadow-lg">
            <Link className="rounded-lg px-3 py-2.5 hover:bg-accent-soft" href="/settings?s=children">Birth date and growth reference</Link>
          </div>
        </details>
      </div>
      <FormMessage error={sp.error} message={sp.ok} />
      {drift !== null && span && span.from !== null && (
        <section className="rounded-xl border border-hi bg-hi/25 px-4 py-2">
          <DriftQuestion childId={child.id} name={child.name} measuresLike={nameOf(drift)} back={`/forecast?${kidQ}h=${horizon}`}
            setTo={span.to !== null && span.to > span.from ? `${nameOf(span.from)} to ${nameOf(span.to)}` : nameOf(span.from)} />
        </section>
      )}
      {ctx.children.length > 1 && (
        <nav aria-label="Whose forecast" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {ctx.children.map((c) => (
            <Link key={c.id} href={`/forecast?kid=${c.id}`} aria-current={c.id === child.id ? 'true' : undefined}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border pl-1.5 pr-3 text-sm ${kidChipOn(c.id === child.id, ctx.toneOf.get(c.id))}`}>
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
        <section className={`flex flex-wrap justify-between gap-x-3 gap-y-2 rounded-xl p-4 text-white ${toneBg(ctx.toneOf.get(child.id))}`}>
          <p className="w-full text-sm"><b>{child.name}</b> is {ageText(f.rows[0].age)} old</p>
          <span className="flex flex-col">
            <span className="text-xs uppercase tracking-wide opacity-80">Now</span>
            <b className="font-display text-3xl">{curFrom !== null ? (curTo !== null && curTo > curFrom ? `${nameOf(curFrom)}–${nameOf(curTo)}` : nameOf(curFrom)) : nameOf(t.now)}</b>
          </span>
          <span className="flex flex-col text-right">
            <span className="text-xs uppercase tracking-wide opacity-80">Next</span>
            {next ? <><b className="text-lg">{nameOf(next.size)}</b><span className="text-sm opacity-85">{next.soon ? 'any time now' : `around ${month(next.date)}`}</span></>
              : <><b className="text-lg">{nameOf(curTo ?? curFrom ?? t.now)}</b><span className="text-sm opacity-85">through {month(t.end)}</span></>}
          </span>
        </section>
      )}
      {(f || child.birth_date) && (
        <div className="-mt-2 flex items-center justify-between gap-3 px-1 text-sm">
          <span className="text-muted">Size set for {child.name}: <b className="text-ink">{child.current_size_id ? (() => { const z = ctx.sizes.find((x) => x.id === child.current_size_id); return z ? sizeName(z) : 'No size set'; })() : 'No size set'}</b></span>
          {/* Not every child matches the chart: set the size they really wear; the forecast follows it. */}
          <PopupSheet label={`${child.name}’s current size`} button="Change size" buttonClass="text-sm font-semibold text-accent underline">
            <h2 className="font-display text-lg font-bold">{child.name}’s current size</h2>
            <p className="-mt-2 text-sm text-muted">The size {child.name} wears now. The forecast and “next size” follow it, even if the chart says otherwise.</p>
            <form action={setChildSize} className="flex flex-col gap-3">
              <input type="hidden" name="child" value={child.id} />
              <input type="hidden" name="back" value={`/forecast?${kidQ}h=${horizon}`} />
              <select name="size" className={inputCls} defaultValue={child.current_size_id ?? ''} aria-label="Current size">
                {ctx.sizes.map((z) => <option key={z.id} value={z.id}>{sizeName(z)}</option>)}
              </select>
              <button className={btnCls}>Save</button>
            </form>
          </PopupSheet>
        </div>
      )}

      {ready && measurements.length > 0 && !f && (
        <p className="rounded-xl border border-dashed border-line p-5 text-muted">
          None of the measurements fall between birth and {MAX_AGE_MONTHS} months, which is the range the growth reference covers.
        </p>
      )}

      {f && t && (() => {
        // Sizes ahead: one bar per size across the months, in the child's color (the size worn now solid, the next one
        // lighter, later ones faint). Never below the size set on the child.
        const floor = curTo ?? curFrom ?? -1;
        const runs = sizeRuns(f.rows.map((r) => Math.max(sizeFor(r.mid, offset), floor)));
        const color = toneHex(ctx.toneOf.get(child.id));
        const ticks = [f.rows[0], f.rows[Math.floor((f.rows.length - 1) / 2)], f.rows[f.rows.length - 1]];
        return (
          <section className={`${cardCls} flex flex-col gap-2 p-4`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Sizes ahead</h2>
              <div className="flex gap-1.5" role="group" aria-label="Months ahead">
                {HORIZONS.map((h) => (
                  <Link key={h} href={href(h)} aria-current={h === horizon ? 'true' : undefined} className={chip(h === horizon)}>{h}m</Link>
                ))}
              </div>
            </div>
            <ul className="flex flex-col gap-1.5">
              {runs.map((r, i) => (
                <li key={r.size} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-2">
                  <b className="text-sm" style={i === 0 ? { color } : undefined}>{nameOf(r.size)}</b>
                  <span className="relative h-6 rounded-md bg-line/60" aria-label={`${nameOf(r.size)}: ${monYY(f.rows[Math.min(f.rows.length - 1, Math.floor(r.from * f.rows.length))].date)} to ${monYY(f.rows[Math.max(0, Math.ceil(r.to * f.rows.length) - 1)].date)}`} role="img">
                    <span className="absolute inset-y-0 rounded-md" style={{ left: `${r.from * 100}%`, width: `${Math.max(2, (r.to - r.from) * 100)}%`, background: color, opacity: i === 0 ? 1 : i === 1 ? 0.45 : 0.18 }} />
                  </span>
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 text-[11px] text-muted">
              <span />
              <span className="flex justify-between">{ticks.map((r, i) => <span key={i}>{i === 0 ? 'Now' : monYY(r.date)}</span>)}</span>
            </div>
            {offset !== 0 && <p className="text-xs text-muted">Adjusted for {child.name}, who wears {offset > 0 ? 'a smaller' : 'a bigger'} size than the standard chart.</p>}
          </section>
        );
      })()}

      <section className={`${cardCls} flex flex-col gap-2 px-4 pb-3 pt-3`}>
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Measurements</h2>
          {measurements.length > 1 && <AllMeasurements items={measurements.map((m) => ({ id: m.id, date: m.date, lengthIn: m.lengthIn }))} childId={child.id} onDelete={deleteMeasurement} />}
        </div>
        {latest ? (
          <div className="flex min-h-12 items-center justify-between gap-3 border-t border-line">
            <span className="flex flex-col"><b className="tabular-nums">Last measured {latest.lengthIn} in</b><span className="text-xs text-muted">{day(latest.date)}</span></span>
            <form action={deleteMeasurement}>
              <input type="hidden" name="id" value={latest.id} />
              <input type="hidden" name="childId" value={child.id} />
              <button className="text-sm text-bad underline" type="submit">Delete</button>
            </form>
          </div>
        ) : <p className="text-sm text-muted">No measurements yet. Add one to see the forecast.</p>}
        <details className="group">
          <summary className={`${btnGhostCls} w-full cursor-pointer list-none justify-center group-open:hidden [&::-webkit-details-marker]:hidden`}>+ Add a measurement</summary>
          <form action={addMeasurement} className="flex flex-wrap items-end gap-2 pt-1">
            <input type="hidden" name="childId" value={child.id} />
            <label className={labelCls}>Date<input className={inputCls} type="date" name="date" defaultValue={todayIso()} max={todayIso()} required /></label>
            <label className={labelCls}>Length (inches)<input className={`${inputCls} w-28`} type="number" name="length" min={10} max={60} step="0.25" inputMode="decimal" required /></label>
            <button className={btnCls} type="submit">Add</button>
          </form>
        </details>
      </section>

      {f && t && (
        <details className={`${cardCls} group px-4`}>
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span className="flex flex-col"><b className="text-sm">Growth chart</b><span className="text-xs text-muted">{ordinal(f.percentile)} percentile length · size lines{offset ? ` adjusted by ${Math.abs(offset).toFixed(1)} in` : ''}</span></span>
            <span aria-hidden="true" className="text-2xl font-light leading-none text-muted transition-transform group-open:rotate-90">›</span>
          </summary>
          <div className="flex flex-col gap-3 pb-4">
          <ForecastChart f={f} sex={child.growth_reference as Sex} offset={offset} color={toneHex(ctx.toneOf.get(child.id))} sizeNames={Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i, nameOf(i)]))} />
          <details className="text-sm">
            <summary className="cursor-pointer font-bold text-accent">How to read this</summary>
            <div className="mt-2 flex flex-col gap-2 text-muted">
              <p>
                Length is around the <b className="text-ink">{ordinal(f.percentile)} percentile</b> on the {child.growth_reference} reference.{' '}
                {t.next
                  ? <>On the standard chart, {child.name} is likely to move into <b className="text-ink">{nameOf(t.next.size)}</b> around <b className="text-ink">{month(t.next.date)}</b>.</>
                  : <>On the standard chart, {child.name} stays in <b className="text-ink">{nameOf(t.now)}</b> through {month(t.end)}.</>}
              </p>
              <p>Grey lines are the 3rd, 50th and 97th percentiles. Dots are measurements. The dashed line is the projection and the shaded band its likely range, which widens as time passes since the last measurement. Orange dashed lines show where the chart moves up a size.</p>
              {f.rows[f.rows.length - 1].age >= MAX_AGE_MONTHS - 0.01 && <p>The growth reference ends at {MAX_AGE_MONTHS} months, so the forecast stops there.</p>}
            </div>
          </details>
          </div>
        </details>
      )}

      <section className={`${cardCls} px-4`}>
        {f && (
          <details>
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-sm font-bold [&::-webkit-details-marker]:hidden">Size by month <span className="text-muted" aria-hidden="true">›</span></summary>
            {/* One line a month, under a heading for each size it falls in. */}
            <div className="flex flex-col gap-1 pb-3 text-sm">
              <div className="grid grid-cols-3 px-2 text-xs text-muted"><span>Month</span><span className="text-center">Age</span><span className="text-right">Length</span></div>
              {f.rows.map((r, i) => {
                const size = sizeFor(r.mid, offset);
                const starts = i === 0 || size !== sizeFor(f.rows[i - 1].mid, offset);
                return (
                  <div key={r.month} className="flex flex-col gap-1">
                    {starts && <p className="mt-1 rounded-md bg-accent-soft px-2 py-0.5 text-xs font-extrabold text-accent">{nameOf(size)}</p>}
                    <div className="grid grid-cols-3 px-2 tabular-nums">
                      <span>{monYY(r.date)}</span>
                      <span className="text-center text-muted">{r.month === 0 ? 'now' : `${Math.round(r.age)} mo`}</span>
                      <span className="text-right">{r.low.toFixed(1)}–{r.high.toFixed(1)}″</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        )}
      </section>
      <p className="text-xs text-muted">
        An estimate from the WHO growth standard and Carter&apos;s size chart. Check fit before buying ahead.
      </p>
    </>
  );
}
