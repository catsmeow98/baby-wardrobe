'use client';

import { useState } from 'react';
import { displaySize, pluralName, windowLabel, type SizeSuggestion } from '@/lib/domain';
import { ItemIcon } from '@/components/item-icon';

/**
 * The public shopping list: one card per size, each a checklist of what to have (icon, how many, why). Ticks are only on
 * this screen (nothing is saved); Print prints the cards.
 */
export function ShoppingListCards({ results }: { results: SizeSuggestion[] }) {
  const [done, setDone] = useState<Set<string>>(new Set());
  const flip = (id: string) => setDone((d) => { const n = new Set(d); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-2">
        {results.map((r) => {
          const rows = r.rows.filter((x) => x.qty > 0);
          const total = rows.reduce((t, x) => t + x.qty, 0);
          return (
            <section key={r.size} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm break-inside-avoid">
              <header className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-xl font-bold">{displaySize(r.size)}</h3>
                <span className="text-sm text-muted">{total} pieces</span>
              </header>
              <p className="-mt-2 text-sm text-accent">{windowLabel(r.window)}</p>
              {r.notes.map((n) => <p key={n} className="text-sm text-warn">{n}</p>)}
              <ul className="flex flex-col">
                {rows.map((x) => {
                  const id = `${r.size}-${x.key}`;
                  const on = done.has(id);
                  return (
                    <li key={x.key} className="border-t border-line first:border-t-0">
                      <button type="button" role="checkbox" aria-checked={on} onClick={() => flip(id)} className="flex w-full items-start gap-3 py-2.5 text-left">
                        <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border-2 ${on ? 'border-accent bg-accent text-accent-ink' : 'border-muted/50'}`}>
                          {on && <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4 4 10-10" /></svg>}
                        </span>
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"><ItemIcon itemKey={x.key} size={20} /></span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className={on ? 'text-muted line-through' : ''}><b className="tabular-nums">{x.qty}</b> {pluralName(x.name, x.qty)}</span>
                          {x.why && <span className="text-xs text-muted">{x.why}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm print:hidden">
        <button type="button" className="font-semibold text-accent underline" onClick={() => window.print()}>Print a one-page list</button>
        <span className="text-muted">Tap an item to tick it off. Ticks aren&apos;t saved.</span>
      </div>
    </div>
  );
}
