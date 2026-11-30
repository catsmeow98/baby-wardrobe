'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { btnCls } from '@/components/ui';
import { TypeIcon } from '@/components/item-icon';
import type { CategoryRow } from '@/lib/db';

/**
 * The Filters button and the sheet it opens. The sheet stays in the page while closed (just hidden), so its fields still
 * submit with the search box. Put it inside the GET form.
 */
/** What the filters look at on one piece, for counting results as filters are ticked. */
export interface Facet { fit: string; cat: string; group: string; size: string; status: string; color: string; gender: string; tags: string[]; pic: string }

export function FilterSheet({ count, clearHref, facets, defaultFit, children }: { count: number; clearHref: string; facets: Facet[]; defaultFit: string | null; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // How many pieces the ticked filters would show, worked out on the device as they change.
  const [hits, setHits] = useState<number | null>(null);
  const recount = useCallback(() => {
    const form = document.getElementById('closet-filters') as HTMLFormElement | null;
    if (!form) return;
    const fd = new FormData(form);
    const all = (k: string) => fd.getAll(k).map(String);
    const fit = all('fit'), cat = all('cat'), group = all('group'), size = all('size'), status = all('status'), color = all('color'), gender = all('gender'), tag = all('tag'), pic = all('pic');
    setHits(facets.filter((x) =>
      (fit.length ? fit.includes(x.fit) : !defaultFit || x.fit === defaultFit)
      && ((!cat.length && !group.length) || cat.includes(x.cat) || group.includes(x.group))
      && (!size.length || size.includes(x.size))
      && (!status.length || status.includes(x.status))
      && (!color.length || color.includes(x.color))
      && (!gender.length || gender.includes(x.gender))
      && (!tag.length || x.tags.some((t) => tag.includes(t)))
      && (!pic.length || pic.includes(x.pic))).length);
  }, [facets, defaultFit]);
  useEffect(() => { if (open) recount(); }, [open, recount]);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(true)}
        className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold ${count ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface'}`}>
        Filters{count > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-accent text-[11px] text-accent-ink">{count}</span>}
      </button>
      <div className={`fixed inset-0 z-50 items-end justify-center bg-black/40 ${open ? 'flex' : 'hidden'}`} onClick={() => setOpen(false)}>
        <div role="dialog" aria-modal="true" aria-label="Filters" onClick={(e) => e.stopPropagation()} onChange={recount}
          className="flex max-h-[88dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-t-2xl bg-surface p-4 pb-[calc(1rem+var(--safe-bottom))] shadow-xl">
          <span aria-hidden="true" className="mx-auto h-1.5 w-10 rounded-full bg-line" />
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Filters</h2>
          </div>
          {children}
          <div className="sticky bottom-0 flex items-center gap-3 bg-surface pt-2">
            <a className="px-2 text-sm text-accent underline" href={clearHref}>Clear</a>
            <button type="submit" className={`${btnCls} flex-1 justify-center`}>{hits === null ? 'Show results' : hits === 0 ? 'No matches' : `Show ${hits} item${hits === 1 ? '' : 's'}`}</button>
          </div>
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

/** Item type in the filters: each item category is a chip (all its types); open it to tick single types instead. */
export function CategoryChips({ groups, pickedGroups, pickedTypes, chipCls }: {
  groups: { id: string; name: string; types: CategoryRow[] }[]; pickedGroups: string[]; pickedTypes: string[]; chipCls: string;
}) {
  const [open, setOpen] = useState<string[]>(groups.filter((g) => g.types.some((c) => pickedTypes.includes(c.id))).map((g) => g.id));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Item type</legend>
      {groups.filter((g) => g.types.length).map((g) => {
        const on = open.includes(g.id);
        return (
          <div key={g.id} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <label className={chipCls}><input type="checkbox" name="group" value={g.id} defaultChecked={pickedGroups.includes(g.id)} className="sr-only" />{g.name}</label>
              <button type="button" aria-expanded={on} onClick={() => setOpen((o) => (on ? o.filter((x) => x !== g.id) : [...o, g.id]))} className="h-9 px-2 text-xs text-muted">
                {g.types.length} type{g.types.length === 1 ? '' : 's'} <span aria-hidden="true" className={`inline-block ${on ? 'rotate-90' : ''}`}>›</span>
              </button>
            </div>
            {/* Closed types stay in the form (hidden), so a ticked one still counts. */}
            <div className={`flex-wrap gap-2 pl-3 ${on ? 'flex' : 'hidden'}`}>
              {g.types.map((c) => (
                <label key={c.id} className={chipCls}>
                  <input type="checkbox" name="cat" value={c.id} defaultChecked={pickedTypes.includes(c.id)} className="sr-only" /><TypeIcon type={c} size={16} className="mr-1" />{c.name}
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}
