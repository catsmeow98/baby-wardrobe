'use client';

import { useMemo, useState } from 'react';
import type { PickOption } from '@/lib/domain';
import { ItemIcon } from '@/components/item-icon';

/**
 * One combination's pieces as tiles joined by "+", each with an × to remove it, and a blank "+" tile to add one. Tapping a
 * piece or the blank tile opens a strip of item types under the row: category chips on top, the category's items scrolling
 * sideways below. Tapping an item swaps it in for the piece tapped, or adds it. A piece can't be in a combination twice.
 */
export function ComboEditor({ cats, options, onChange, max, label, startAdding = false }: {
  cats: string[];
  options: PickOption[];
  onChange: (cats: string[]) => void;
  max: number;
  label: string;
  /** A new, empty combination opens with the strip ready to add its first piece. */
  startAdding?: boolean;
}) {
  const groups = useMemo(() => {
    const m = new Map<string, PickOption[]>();
    for (const o of options) m.set(o.group, [...(m.get(o.group) ?? []), o]);
    return [...m];
  }, [options]);
  const byKey = useMemo(() => new Map(options.map((o) => [o.key, o])), [options]);
  const [sel, setSel] = useState<number | 'add' | null>(startAdding ? 'add' : null);
  const [grp, setGrp] = useState<string>(groups[0]?.[0] ?? '');
  const nameOf = (k: string) => byKey.get(k)?.name ?? 'Item';

  const open = (s: number | 'add') => {
    if (sel === s) { setSel(null); return; }
    setSel(s);
    if (typeof s === 'number') { const g = byKey.get(cats[s])?.group; if (g) setGrp(g); }
  };
  const pick = (k: string) => {
    if (sel === 'add') {
      if (!cats.includes(k) && cats.length < max) onChange([...cats, k]);
      if (cats.length + 1 >= max) setSel(null);
      return;
    }
    if (typeof sel === 'number') {
      if (cats[sel] !== k && !cats.includes(k)) onChange(cats.map((x, i) => (i === sel ? k : x)));
      setSel(null);
    }
  };
  const remove = (i: number) => {
    onChange(cats.filter((_, j) => j !== i));
    setSel(null);
  };

  // Tiles grow with their name (up to about two short words a line), so names aren't cut off, even with large phone text.
  const tile = 'relative flex min-h-[4.5rem] min-w-[4.5rem] max-w-[8rem] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 text-center text-xs leading-tight';
  const shown = groups.find(([g]) => g === grp)?.[1] ?? [];
  return (
    <div className="flex flex-col gap-3" role="group" aria-label={label}>
      <div className="flex flex-wrap items-center gap-1.5 pt-2">
        {cats.map((k, i) => (
          <span key={k} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden className="font-bold text-muted">+</span>}
            <span className="relative">
              <button type="button" onClick={() => open(i)} aria-pressed={sel === i} aria-label={`Swap ${nameOf(k)}`}
                className={`${tile} border-line bg-accent-soft text-accent ${sel === i ? 'outline-2 outline-accent' : ''}`}>
                <ItemIcon itemKey={k} group={byKey.get(k)?.group} size={26} />
                <span className="break-words text-ink">{nameOf(k)}</span>
              </button>
              <button type="button" onClick={() => remove(i)} aria-label={`Remove ${nameOf(k)}`}
                className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full border border-line bg-surface text-xs text-muted">×</button>
            </span>
          </span>
        ))}
        {cats.length < max && (
          <span className="flex items-center gap-1.5">
            {cats.length > 0 && <span aria-hidden className="font-bold text-muted">+</span>}
            <button type="button" onClick={() => open('add')} aria-pressed={sel === 'add'} aria-label="Add a piece"
              className={`${tile} border-2 border-dashed border-line text-muted ${sel === 'add' ? 'outline-2 outline-accent' : ''}`}>
              <span aria-hidden className="text-xl leading-none">+</span>
              <span>Add</span>
            </button>
          </span>
        )}
      </div>

      {sel !== null && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm">{sel === 'add' ? 'Add a piece' : `Swap ${nameOf(cats[sel]).toLowerCase()} for`}</p>
            <button type="button" className="text-sm text-muted underline" onClick={() => setSel(null)}>Done</button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label="Item categories">
            {groups.map(([g]) => (
              <button key={g} type="button" role="tab" aria-selected={g === grp} onClick={() => setGrp(g)}
                className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${g === grp ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-bg'}`}>
                {g}
              </button>
            ))}
          </div>
          <div className="flex snap-x gap-2 overflow-x-auto pb-2">
            {shown.map((o) => {
              const current = typeof sel === 'number' && cats[sel] === o.key;
              const used = cats.includes(o.key) && !current;
              return (
                <button key={o.key} type="button" disabled={used} onClick={() => pick(o.key)} aria-pressed={current}
                  aria-label={used ? `${o.name}, already in this combination` : o.name}
                  className={`flex min-h-[4.5rem] w-[5.5rem] shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-xl border px-1.5 py-1.5 text-center text-xs leading-tight ${current ? 'border-2 border-accent' : 'border-line'} ${used ? 'bg-bg text-muted' : 'bg-surface text-accent'}`}>
                  {used ? <span aria-hidden className="text-base">✓</span> : <ItemIcon itemKey={o.key} group={o.group} size={24} />}
                  <span className={`break-words ${used ? '' : 'text-ink'}`}>{o.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
