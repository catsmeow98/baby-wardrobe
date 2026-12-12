'use client';

import { useState } from 'react';
import { displaySize, pluralName, windowLabel, type SizeSuggestion, type Suggestion } from '@/lib/domain';
import { ItemIcon } from '@/components/item-icon';
import { Sheet } from '@/components/sheet';

const OCC_LABEL = { day: 'Daytime', sleep: 'Sleep', dressy: 'Dressy' } as const;
const WEATHER = { all: 'for all weather', warm: 'for warm weather', cold: 'for cold weather' } as const;

/**
 * The survey's suggested goals, laid out like the Goals page: a card for each size, a row for each item with its goal.
 * Tapping an item opens a panel showing the outfits it's included in, each with how many sets and for what weather.
 * names / groups: item names and categories by key, for the outfits' piece tiles and the person's own item types' icons.
 * current: the child's goals now, by size and item key; where a suggestion differs, the row shows what it was.
 */
export function GoalReview({ results, names, groups = {}, current = {}, newSizes = [] }: { results: SizeSuggestion[]; names: Record<string, string>; groups?: Record<string, string>; current?: Record<number, Record<string, number>>; newSizes?: number[] }) {
  const [open, setOpen] = useState<{ r: SizeSuggestion; x: Suggestion } | null>(null);
  const nameOf = (k: string) => names[k] ?? 'Item';
  return (
    <>
      {results.map((r) => {
        const rows = r.rows.filter((x) => x.qty > 0);
        return (
          <section key={r.size} className="rounded-xl border border-line bg-surface px-4 pb-1 pt-3">
            <h2 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold uppercase tracking-wide text-muted">
              {displaySize(r.size)} <span className="font-normal normal-case tracking-normal">{windowLabel(r.window)}</span>
              {newSizes.includes(r.size) && <span className="rounded-full bg-hi/40 px-2 py-0.5 text-[10px] text-ink">New · typical answers</span>}
            </h2>
            {r.notes.map((n) => <p key={n} className="mt-1.5 text-sm text-warn">{n}</p>)}
            <ul className="mt-1">
              {rows.length === 0 && <li className="py-2 text-sm text-muted">Nothing suggested for this size.</li>}
              {rows.map((x) => (
                <li key={x.key} className="border-t border-line first:border-t-0">
                  <button type="button" onClick={() => setOpen({ r, x })} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                    <ItemIcon itemKey={x.key} group={groups[x.key]} size={26} className="shrink-0 text-accent" />
                    <b className="min-w-0 flex-1 text-sm">{pluralName(x.name, x.qty)}</b>
                    {(() => {
                      const was = current[r.size]?.[x.key];
                      return was !== undefined && was !== x.qty ? <span className="shrink-0 text-xs text-muted">was {was}</span> : null;
                    })()}
                    <span className="flex shrink-0 flex-col items-center">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">Goal</span>
                      <span className="rounded-full border border-line px-3 py-0.5 text-sm font-bold tabular-nums">{x.qty}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {open && (
        <Sheet label={pluralName(open.x.name, open.x.qty)} onClose={() => setOpen(null)}>
          <div className="flex items-start gap-3">
            <ItemIcon itemKey={open.x.key} group={groups[open.x.key]} size={34} className="shrink-0 text-accent" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <h2 className="font-display text-xl font-bold leading-tight">{pluralName(open.x.name, open.x.qty)}</h2>
              <p className="text-sm text-muted">{displaySize(open.r.size)} · {windowLabel(open.r.window)} · <b className="text-ink">Goal {open.x.qty}</b></p>
            </div>
          </div>
          {open.x.outfits?.length ? (
            <div className="flex flex-col gap-2">
              <b className="text-sm">Included in:</b>
              {open.x.outfits.map((o, i) => (
                <div key={i} className="flex flex-col gap-2 rounded-xl border border-line p-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">{OCC_LABEL[o.occ]}</span>
                    <span className="text-sm font-extrabold text-accent">{o.n} {o.n === 1 ? 'set' : 'sets'}, {WEATHER[o.weather]}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {o.pieces.map((k, j) => (
                      <span key={k} className="flex items-center gap-1.5">
                        {j > 0 && <span aria-hidden className="font-extrabold text-muted">+</span>}
                        <span className={`flex min-w-[4.5rem] max-w-[8rem] flex-col items-center gap-0.5 rounded-xl border-2 px-2 py-1.5 text-center text-xs leading-tight ${k === open.x.key ? 'border-accent bg-surface' : 'border-line bg-surface'}`}>
                          <ItemIcon itemKey={k} group={groups[k]} size={24} className="text-muted" />
                          <span className="break-words text-ink">{nameOf(k)}</span>
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">{open.x.short || open.x.why}</p>
          )}
        </Sheet>
      )}
    </>
  );
}
