'use client';

import { useEffect, useState, type ReactNode } from 'react';

export type GroupBy = 'size' | 'type' | 'who' | 'tag';
const LABEL: Record<GroupBy, string> = { size: 'Size', type: 'Item type', who: 'Who it’s for', tag: 'Tag' };

/** How to read each piece for grouping. */
export interface GroupKeys<T> {
  id: (t: T) => string;
  /** Smallest size it fits (for order) and its label; null when unknown. */
  size: (t: T) => { order: number; label: string } | null;
  type: (t: T) => string;
  /** Who it is for: names, "Nobody here", or "" when unknown. */
  who: (t: T) => string;
  tags: (t: T) => string[];
}

interface Group<T> { key: string; label: string; items: T[] }

function groupsOf<T>(list: readonly T[], by: GroupBy, k: GroupKeys<T>): Group<T>[] {
  const map = new Map<string, Group<T> & { sort: string | number }>();
  const add = (key: string, label: string, sort: string | number, t: T) => {
    const g = map.get(key) ?? { key, label, sort, items: [] };
    g.items.push(t);
    map.set(key, g);
  };
  for (const t of list) {
    if (by === 'size') { const s = k.size(t); add(s ? `s${s.order}` : 'none', s ? s.label : 'Size unknown', s ? s.order : 999, t); }
    else if (by === 'type') { const n = k.type(t) || 'Other'; add(n, n, n.toLowerCase(), t); }
    else if (by === 'who') { const n = k.who(t) || 'Not sure'; add(n, n, n === 'Nobody here' || n === 'Not sure' ? `~${n}` : n.toLowerCase(), t); }
    else {
      const tags = k.tags(t);
      if (!tags.length) add('~none', 'No tag', '~', t);
      for (const n of tags) add(`t:${n.toLowerCase()}`, n, n.toLowerCase(), t);
    }
  }
  return [...map.values()].sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0));
}

/** The picked "Group by", remembered on this device per picker. */
export function useGroupBy(storeKey: string, fallback: GroupBy): [GroupBy, (g: GroupBy) => void] {
  const [by, setBy] = useState<GroupBy>(fallback);
  useEffect(() => {
    try {
      const v = localStorage.getItem(`group-by:${storeKey}`);
      if (v && v in LABEL) setBy(v as GroupBy);
    } catch { /* storage off: use the default */ }
  }, [storeKey]);
  const set = (g: GroupBy) => {
    setBy(g);
    try { localStorage.setItem(`group-by:${storeKey}`, g); } catch { /* not remembered */ }
  };
  return [by, set];
}

export function GroupBySelect({ value, onChange, options = ['size', 'type', 'who', 'tag'] }: { value: GroupBy; onChange: (g: GroupBy) => void; options?: GroupBy[] }) {
  return (
    <label className="flex items-center gap-1.5 text-sm text-muted">
      Group by
      <select className="h-9 rounded-full border border-line bg-surface px-3 text-sm text-ink" value={value} onChange={(e) => onChange(e.target.value as GroupBy)}>
        {options.map((o) => <option key={o} value={o}>{LABEL[o]}</option>)}
      </select>
    </label>
  );
}

/**
 * A picker grid in groups (size, item type, who it is for, tag), each with a heading and its own All / None. A piece with
 * several tags shows under each; ticking it anywhere ticks it everywhere.
 */
export function GroupedGrid<T>({ items, by, keys, isOn, setMany, card }: {
  items: readonly T[];
  by: GroupBy;
  keys: GroupKeys<T>;
  isOn: (id: string) => boolean;
  setMany: (ids: string[], on: boolean) => void;
  card: (t: T) => ReactNode;
}) {
  const groups = groupsOf(items, by, keys);
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => {
        const ids = g.items.map(keys.id);
        const n = ids.filter(isOn).length;
        return (
          <section key={g.key} aria-label={g.label} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <b className="min-w-0 truncate">{g.label} <span className="font-normal text-muted">· {n} of {ids.length}</span></b>
              <span className="flex shrink-0 gap-3 font-bold text-accent">
                <button type="button" onClick={() => setMany(ids, true)} aria-label={`Pick all in ${g.label}`}>All</button>
                <button type="button" onClick={() => setMany(ids, false)} aria-label={`Pick none in ${g.label}`}>None</button>
              </span>
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {g.items.map((t) => <li key={keys.id(t)} className="flex">{card(t)}</li>)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
