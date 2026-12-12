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

/** One filter in the sheet: its name in the left column, its ticks on the right. */
export interface FilterPane { key: string; label: string; content: ReactNode }

export function FilterSheet({ count, clearHref, facets, defaultFit, panes }: { count: number; clearHref: string; facets: Facet[]; defaultFit: string | null; panes: FilterPane[] }) {
  const [open, setOpen] = useState(false);
  const [pane, setPane] = useState(panes[0]?.key ?? '');
  // Filters with something ticked: a dot beside their name.
  const [set, setSet] = useState<string[]>([]);
  // How many pieces the ticked filters would show, worked out on the device as they change.
  const [hits, setHits] = useState<number | null>(null);
  const recount = useCallback(() => {
    const form = document.getElementById('closet-filters') as HTMLFormElement | null;
    if (!form) return;
    setSet(panes.map((p) => p.key).filter((k) => form.querySelector(`[data-pane="${k}"] input:checked`)));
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
  }, [facets, defaultFit, panes]);
  useEffect(() => { if (open) recount(); }, [open, recount]);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(true)}
        className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold ${count ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface'}`}>
        Filters{count > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-accent text-[11px] text-accent-ink">{count}</span>}
      </button>
      {/* Stays in the page while closed (just hidden), so every pane's ticks submit with the search box. */}
      <div className={`fixed inset-0 z-50 items-end justify-center bg-black/40 ${open ? 'flex' : 'hidden'}`} onClick={() => setOpen(false)}>
        <div role="dialog" aria-modal="true" aria-label="Filters" onClick={(e) => e.stopPropagation()} onChange={recount}
          className="flex h-[calc(100dvh-var(--safe-top)-3rem)] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-surface shadow-xl">
          <span aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-12 shrink-0 rounded-full bg-line" />
          <div className="flex shrink-0 items-baseline justify-between px-4 pb-2 pt-1">
            <h2 className="font-display text-xl font-bold">Filters</h2>
            <a className="text-sm text-accent underline" href={clearHref}>Clear all</a>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-[7.5rem_1fr] border-t border-line">
            <nav aria-label="Filter by" className="overflow-y-auto bg-bg">
              {panes.map((p) => (
                <button key={p.key} type="button" aria-current={pane === p.key ? 'true' : undefined} onClick={() => setPane(p.key)}
                  className={`flex w-full items-center gap-1.5 border-l-[3px] px-3 py-3.5 text-left text-sm ${pane === p.key ? 'border-accent bg-surface font-extrabold' : 'border-transparent text-ink'}`}>
                  {p.label}{set.includes(p.key) && <span aria-label="(set)" className="size-1.5 shrink-0 rounded-full bg-accent" />}
                </button>
              ))}
            </nav>
            <div className="overflow-y-auto px-4 pb-4">
              {panes.map((p) => <div key={p.key} data-pane={p.key} className={pane === p.key ? '' : 'hidden'}>{p.content}</div>)}
            </div>
          </div>
          <div className="shrink-0 border-t border-line px-4 pb-[calc(0.75rem+var(--safe-bottom))] pt-3">
            <button type="submit" className={`${btnCls} w-full justify-center`}>{hits === null ? 'Show results' : hits === 0 ? 'No matches' : `Show ${hits} item${hits === 1 ? '' : 's'}`}</button>
          </div>
        </div>
      </div>
    </>
  );
}

/** One tick in a filter pane: a row with a box. */
export function TickRow({ name, value, checked, children }: { name: string; value: string; checked: boolean; children: ReactNode }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-line/60 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="peer sr-only" />
      <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-md border-2 border-line text-[12px] font-black text-transparent peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink">✓</span>
      <span className="flex min-w-0 items-center gap-1.5">{children}</span>
    </label>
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

/** Item type in the filters: each item category is a tick (all its types); open it to tick single types instead. */
export function CategoryChips({ groups, pickedGroups, pickedTypes }: {
  groups: { id: string; name: string; types: CategoryRow[] }[]; pickedGroups: string[]; pickedTypes: string[];
}) {
  const [open, setOpen] = useState<string[]>(groups.filter((g) => g.types.some((c) => pickedTypes.includes(c.id))).map((g) => g.id));
  return (
    <fieldset>
      <legend className="sr-only">Item type</legend>
      {groups.filter((g) => g.types.length).map((g) => {
        const on = open.includes(g.id);
        return (
          <div key={g.id}>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1"><TickRow name="group" value={g.id} checked={pickedGroups.includes(g.id)}>{g.name}</TickRow></div>
              <button type="button" aria-expanded={on} onClick={() => setOpen((o) => (on ? o.filter((x) => x !== g.id) : [...o, g.id]))} className="flex min-h-12 shrink-0 items-center border-b border-line/60 pl-1 text-xs text-muted">
                {g.types.length} type{g.types.length === 1 ? '' : 's'} <span aria-hidden="true" className={`ml-1 inline-block ${on ? 'rotate-90' : ''}`}>›</span>
              </button>
            </div>
            {/* Closed types stay in the form (hidden), so a ticked one still counts. */}
            <div className={`pl-6 ${on ? 'block' : 'hidden'}`}>
              {g.types.map((c) => (
                <TickRow key={c.id} name="cat" value={c.id} checked={pickedTypes.includes(c.id)}><TypeIcon type={c} size={16} />{c.name}</TickRow>
              ))}
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}
