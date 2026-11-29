'use client';

import { useState, type ReactNode } from 'react';
import { btnCls } from '@/components/ui';

/**
 * The Filters button and the sheet it opens. The sheet stays in the page while closed (just hidden), so its fields still
 * submit with the search box. Put it inside the GET form.
 */
export function FilterSheet({ count, clearHref, children }: { count: number; clearHref: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(true)}
        className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold ${count ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface'}`}>
        Filters{count > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-accent text-[11px] text-accent-ink">{count}</span>}
      </button>
      <div className={`fixed inset-0 z-50 items-end justify-center bg-black/40 ${open ? 'flex' : 'hidden'}`} onClick={() => setOpen(false)}>
        <div role="dialog" aria-modal="true" aria-label="Filters" onClick={(e) => e.stopPropagation()}
          className="flex max-h-[88dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-t-2xl bg-surface p-4 pb-[calc(1rem+var(--safe-bottom))] shadow-xl">
          <span aria-hidden="true" className="mx-auto h-1.5 w-10 rounded-full bg-line" />
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Filters</h2>
            <a className="text-sm text-accent underline" href={clearHref}>Clear all</a>
          </div>
          {children}
          <button type="submit" className={`${btnCls} sticky bottom-0 w-full justify-center`}>Show results</button>
        </div>
      </div>
    </>
  );
}

/** Sort, beside the results: picking one applies it straight away. */
export function SortSelect({ value, options }: { value: string; options: [string, string][] }) {
  return (
    <select name="sort" defaultValue={value} aria-label="Sort by" onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="rounded-lg border-0 bg-transparent py-1 pr-1 text-sm text-muted">
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

/** Select in the page header: turns the closet cards into ticks for changing many at once. */
export function SelectToggle() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event('closet:select'))}
      className="flex h-10 items-center rounded-[10px] border border-accent bg-surface px-3.5 text-sm font-bold text-accent">Select</button>
  );
}
