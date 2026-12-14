'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { BoardPiece } from '@/components/outfit-board';
import { Sheet } from '@/components/sheet';
import { Initial } from '@/components/initial';
import { btnCls, btnGhostCls, inputCls, labelCls } from '@/components/ui';
import { StickyActions } from '@/components/sticky-actions';
import type { PickItem } from '@/lib/outfit-data';
import { outfitSize, outfitSizeText } from '@/lib/outfit-size';
import { ColorDot } from '@/components/color-dot';
import { Pill } from '@/components/pill';
import { COLORS, GENDERS, STATUSES } from '@/lib/db';
import { autoLayout, keepOnBoard, MAX_W, MIN_W, posField, type Placed } from '@/lib/outfit-layout';

const MAX_ITEMS = 12;
/** The closet's household fit pill words. */
const HF_LABEL: Record<string, string> = { fits: 'Fits', between: 'Between kids · next', ahead: 'Next for', outgrown: 'Outgrown by all', style: 'Nobody’s style', unknown: 'Size unknown' };
const WEATHER: [string, string][] = [['warm', '☀ Warm'], ['cold', '❄ Cold'], ['any', 'Any']];

export interface BuilderKid { id: string; name: string; initial: string; tone: number | string }

/**
 * Builds an outfit on a board: pieces from the closet are dropped on, dragged into place and resized (corner dot, or two
 * fingers). A piece with no photo is its item icon on a white tile. Then an optional name, an occasion (the account's own
 * list, or a new one), the weather, and who it is for (no one picked = anyone). Fields travel as hidden inputs.
 */
export function OutfitBuilder({ action, items, groups, occasions, kids, sizes = [], initial, extra, cancelHref = '/outfits', error }: {
  /** A save that failed, shown by the Save button (the page's message is off screen up top). */
  error?: string;
  cancelHref?: string;
  /** Sizes in order, for the piece panel's size filter. */
  sizes?: { order: number; name: string }[];
  extra?: React.ReactNode;
  action: (formData: FormData) => Promise<void>;
  items: PickItem[];
  groups: { id: string; name: string }[];
  occasions: { id: string; name: string }[];
  kids: BuilderKid[];
  initial?: { id: string; name: string; notes: string; pieces: Placed[]; occasionId: string; weather: string; childIds: string[] };
}) {
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const [pieces, setPieces] = useState<Placed[]>((initial?.pieces ?? []).filter((p) => byId.has(p.id)));
  const [sel, setSel] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  // The piece panel's filters, like the closet's: ticks within a filter are "any of".
  const [filtering, setFiltering] = useState(false);
  const [pane, setPane] = useState<'type' | 'fit' | 'size' | 'color' | 'status' | 'gender'>('type');
  const NONE = { group: [], type: [], fit: [], size: [], color: [], status: [], gender: [] };
  const [f, setF] = useState<Record<'group' | 'type' | 'fit' | 'size' | 'color' | 'status' | 'gender', string[]>>(NONE);
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const tick = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));
  const filterCount = f.group.length + f.type.length + f.fit.length + f.size.length + f.color.length + f.status.length + f.gender.length;
  const [occasion, setOccasion] = useState(initial?.occasionId ?? '');
  const [newOccasion, setNewOccasion] = useState('');
  const [adding, setAdding] = useState(false);
  const [weather, setWeather] = useState(initial?.weather ?? '');
  const [who, setWho] = useState<string[]>(initial?.childIds ?? []);
  const board = useRef<HTMLDivElement>(null);

  // Dragging and resizing: one finger moves (or, on the corner dot, resizes); two fingers on the board resize the selected piece.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ id: string; mode: 'move' | 'size' | 'pinch'; start: Placed; px: number; py: number; dist: number } | null>(null);
  const size = () => board.current?.getBoundingClientRect().width ?? 1;
  const update = (id: string, f: (p: Placed) => Placed) => setPieces((ps) => ps.map((p) => (p.id === id ? keepOnBoard(f(p)) : p)));
  const toTop = (id: string) => setPieces((ps) => [...ps.filter((p) => p.id !== id), ...ps.filter((p) => p.id === id)]);
  const toBottom = (id: string) => setPieces((ps) => [...ps.filter((p) => p.id === id), ...ps.filter((p) => p.id !== id)]);
  const spread = () => { const [a, b] = [...pointers.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const onDown = (e: React.PointerEvent, id: string, mode: 'move' | 'size') => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pieces.find((x) => x.id === id);
    if (!p) return;
    setSel(id);
    gesture.current = pointers.current.size >= 2
      ? { id, mode: 'pinch', start: p, px: e.clientX, py: e.clientY, dist: spread() }
      : { id, mode, start: p, px: e.clientX, py: e.clientY, dist: 0 };
  };
  const onBoardDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (pointers.current.size >= 2 && sel) {
      const p = pieces.find((x) => x.id === sel);
      if (p) gesture.current = { id: sel, mode: 'pinch', start: p, px: e.clientX, py: e.clientY, dist: spread() };
    } else if (!g) setSel(null);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const s = size();
    if (g.mode === 'pinch') {
      const d = spread();
      if (g.dist > 0 && d > 0) {
        const w = Math.min(MAX_W, Math.max(MIN_W, g.start.w * (d / g.dist)));
        update(g.id, () => ({ ...g.start, w, x: g.start.x - (w - g.start.w) / 2, y: g.start.y - (w - g.start.w) / 2 }));
      }
    } else if (g.mode === 'move') {
      update(g.id, () => ({ ...g.start, x: g.start.x + (e.clientX - g.px) / s, y: g.start.y + (e.clientY - g.py) / s }));
    } else {
      const grow = Math.max(e.clientX - g.px, e.clientY - g.py) / s;
      update(g.id, () => ({ ...g.start, w: g.start.w + grow }));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) gesture.current = null;
  };

  const add = (id: string) => {
    if (pieces.some((p) => p.id === id)) {
      setPieces((ps) => ps.filter((p) => p.id !== id));
      return;
    }
    if (pieces.length >= MAX_ITEMS) return;
    // Lands where a tidy layout would put the next piece, on top.
    const spot = autoLayout([...pieces.map((p) => p.id), id]).at(-1)!;
    setPieces((ps) => [...ps, { ...spot, w: Math.min(0.42, spot.w) }]);
    setSel(id);
    setPicking(false);
  };
  const remove = (id: string) => { setPieces((ps) => ps.filter((p) => p.id !== id)); setSel(null); };
  const tidy = () => setPieces((ps) => autoLayout(ps.map((p) => p.id)));

  // Who it is for: picked children, or everyone when none is picked.
  const forKids = who.length ? kids.filter((k) => who.includes(k.id)) : kids;
  const chosen = pieces.map((p) => byId.get(p.id)).filter((i): i is PickItem => Boolean(i));
  const fitsAll = forKids.filter((k) => chosen.length > 0 && chosen.every((i) => i.now.includes(k.id)));
  const names = (ks: BuilderKid[]) => (ks.length < 3 ? ks.map((k) => k.name).join(' and ') : `${ks.slice(0, -1).map((k) => k.name).join(', ')} and ${ks.at(-1)!.name}`);
  const badge = (i: PickItem): { text: string; ok: boolean; kids?: BuilderKid[] } => {
    const ids = forKids.map((k) => k.id);
    const now = ids.filter((id) => i.now.includes(id));
    if (now.length === ids.length && ids.length) return { text: 'Fits now', ok: true };
    // Some of them: "Fits" and their initials, short enough for a small tile.
    if (now.length) return { text: 'Fits', ok: true, kids: forKids.filter((k) => now.includes(k.id)) };
    if (ids.some((id) => i.later.includes(id))) return { text: `Too big${i.sizeText ? ` · ${i.sizeText}` : ''}`, ok: false };
    if (ids.some((id) => i.past.includes(id))) return { text: 'Outgrown', ok: false };
    return { text: i.sizeText ?? 'Size not set', ok: false };
  };
  const autoName = chosen.slice(0, 3).map((i) => i.typeName).join(' + ');
  const needle = q.trim().toLowerCase();
  // Categories that hold something, each with its types (as the closet's Item type filter).
  const typeGroups = groups.map((g) => ({ ...g, types: [...new Map(items.filter((i) => i.groupId === g.id).map((i) => [i.typeId, i.typeName])).entries()].map(([id, name]) => ({ id, name })) })).filter((g) => g.types.length);
  const fitOf = (i: PickItem) => {
    const ids = forKids.map((k) => k.id);
    return ids.some((id) => i.now.includes(id)) ? 'now' : ids.some((id) => i.later.includes(id)) ? 'later' : ids.some((id) => i.past.includes(id)) ? 'past' : 'unknown';
  };
  // Item type as in the closet: a whole category, or single types within it (either matches).
  const passes = (i: PickItem) => ((!f.group.length && !f.type.length) || f.group.includes(i.groupId) || f.type.includes(i.typeId))
    && (!f.fit.length || f.fit.includes(fitOf(i)))
    && (!f.size.length || (i.sizeOrders ?? []).some((o) => f.size.includes(String(o))))
    && (!f.color.length || f.color.includes(i.color ?? 'none'))
    && (!f.status.length || f.status.includes(i.status ?? 'active'))
    && (!f.gender.length || f.gender.includes(i.gender ?? 'none'));
  const shown = items
    .filter((i) => (!needle || i.name.toLowerCase().includes(needle) || i.typeName.toLowerCase().includes(needle)) && passes(i))
    .map((i) => ({ i, b: badge(i) }))
    .sort((a, b) => Number(b.b.ok) - Number(a.b.ok));
  const selItem = sel ? byId.get(sel) : undefined;
  const chip = (on: boolean) => `flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`;

  return (
    <form action={action} className="flex flex-col gap-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      {extra}
      {pieces.map((p) => <input key={p.id} type="hidden" name="item" value={p.id} />)}
      {pieces.map((p) => <input key={`pos-${p.id}`} type="hidden" name="pos" value={posField(p)} />)}
      <input type="hidden" name="occasionId" value={adding ? '' : occasion} />
      <input type="hidden" name="newOccasion" value={adding ? newOccasion : ''} />
      <input type="hidden" name="weather" value={weather} />
      {who.map((id) => <input key={id} type="hidden" name="child" value={id} />)}

      {/* The board. */}
      <div>
        <div ref={board} onPointerDown={onBoardDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          className="relative aspect-square w-full touch-none overflow-hidden rounded-2xl bg-line/60" aria-label="Outfit board">
          {pieces.length === 0 && (
            <button type="button" onClick={() => setPicking(true)} className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted">
              <span className="flex size-14 items-center justify-center rounded-2xl border-2 border-dashed border-line text-3xl text-accent">+</span>
              Add pieces from the closet
            </button>
          )}
          {pieces.map((p) => {
            const it = byId.get(p.id);
            if (!it) return null;
            return (
              <PieceOnBoard key={p.id} at={p} item={it} on={sel === p.id}
                onDown={(e, mode) => onDown(e, p.id, mode)} onMove={onMove} onUp={onUp} onRemove={() => remove(p.id)} />
            );
          })}
          {pieces.length > 1 && <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={tidy} className="absolute right-2.5 top-2.5 rounded-full bg-surface px-3 py-1 text-xs shadow">↺ Tidy up</button>}
        </div>
        {selItem ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="min-w-0 flex-1">{selItem.name}: drag to move, pull the corner dot (or pinch) to resize.</span>
            <button type="button" onClick={() => toTop(selItem.id)} disabled={pieces.at(-1)?.id === selItem.id} className="rounded-full border border-line bg-surface px-3 py-1.5 font-semibold text-ink disabled:opacity-40">↑ To front</button>
            <button type="button" onClick={() => toBottom(selItem.id)} disabled={pieces[0]?.id === selItem.id} className="rounded-full border border-line bg-surface px-3 py-1.5 font-semibold text-ink disabled:opacity-40">↓ To back</button>
          </div>
        ) : <p className="mt-1.5 text-xs text-muted">Tap a piece to move, resize, or bring it to the front.</p>}
      </div>

      {/* The pieces in it, and + to add more. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {pieces.map((p) => {
          const it = byId.get(p.id);
          return it ? (
            <button key={p.id} type="button" onClick={() => setSel(p.id)} aria-label={`Select ${it.name}`}
              className={`size-16 shrink-0 rounded-xl border bg-surface p-1.5 ${sel === p.id ? 'border-accent ring-2 ring-accent' : 'border-line'}`}>
              <BoardPiece item={it} />
            </button>
          ) : null;
        })}
        {pieces.length < MAX_ITEMS && (
          <button type="button" onClick={() => setPicking(true)} aria-label="Add a piece" className="flex size-16 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-line text-2xl text-accent">+</button>
        )}
      </div>

      {chosen.length > 0 && <SizeLine pieces={chosen} sizes={sizes} />}
      {chosen.length > 0 && (
        <p className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${fitsAll.length ? 'bg-accent-soft text-accent' : 'bg-warn-soft text-warn'}`}>
          {fitsAll.map((k) => <Initial key={k.id} letter={k.initial} name={k.name} tone={k.tone} />)}
          <b>{fitsAll.length ? `Fits ${who.length || kids.length === 1 ? names(fitsAll) : fitsAll.length === kids.length ? 'everyone' : names(fitsAll)} now` : `Doesn't fit ${who.length ? names(forKids) : 'anyone'} now`}</b>
        </p>
      )}

      <label className={labelCls}><span>Name <span className="font-normal text-muted">· optional</span></span>
        <input className={inputCls} name="name" maxLength={80} defaultValue={initial?.name ?? ''} placeholder={autoName || 'Park day'} />
      </label>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Occasion</legend>
        <div className="flex flex-wrap gap-2">
          {occasions.map((o) => (
            <button key={o.id} type="button" aria-pressed={!adding && occasion === o.id} className={chip(!adding && occasion === o.id)}
              onClick={() => { setAdding(false); setOccasion(occasion === o.id ? '' : o.id); }}>{o.name}</button>
          ))}
          {adding ? (
            <input className={`${inputCls} h-9 w-40`} autoFocus maxLength={40} value={newOccasion} onChange={(e) => setNewOccasion(e.target.value)} placeholder="New occasion" aria-label="New occasion" />
          ) : (
            <button type="button" onClick={() => setAdding(true)} className="flex h-9 items-center rounded-full border-[1.5px] border-dashed border-line px-3 text-sm font-bold text-accent">+ New</button>
          )}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Weather</legend>
        <div className="flex flex-wrap gap-2">
          {WEATHER.map(([v, l]) => <button key={v} type="button" aria-pressed={weather === v} className={chip(weather === v)} onClick={() => setWeather(weather === v ? '' : v)}>{l}</button>)}
        </div>
      </fieldset>

      {kids.length > 1 && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Who</legend>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={who.length === 0} className={chip(who.length === 0)} onClick={() => setWho([])}>Anyone</button>
            {kids.map((k) => {
              const on = who.includes(k.id);
              return (
                <button key={k.id} type="button" aria-pressed={on} className={chip(on)} onClick={() => setWho((w) => (on ? w.filter((x) => x !== k.id) : [...w, k.id]))}>
                  <Initial letter={k.initial} name={k.name} tone={k.tone} />{k.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <label className={labelCls}><span>Notes <span className="font-normal text-muted">· optional</span></span>
        <input className={inputCls} name="notes" maxLength={500} defaultValue={initial?.notes ?? ''} />
      </label>

      <StickyActions className="-mx-4 px-4">
        {error && <p role="alert" className="w-full rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
        <SaveButton disabled={pieces.length === 0} label={initial ? 'Save outfit' : 'Create outfit'} />
        <Link className={btnGhostCls} href={cancelHref}>Cancel</Link>
      </StickyActions>

      {picking && (
        <Sheet label="Add a piece" onClose={() => setPicking(false)} panelCls="h-[85dvh]">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-extrabold">Add a piece</h2>
            <span className="text-xs text-muted">{who.length ? `Fits ${names(forKids)} first` : 'Fits now first'}</span>
          </div>
          <div className="flex shrink-0 gap-2">
            <input className={`${inputCls} min-w-0 flex-1`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the closet" aria-label="Search the closet" />
            <button type="button" onClick={() => setFiltering(true)} aria-expanded={filtering}
              className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold ${filterCount ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface'}`}>
              Filters{filterCount > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-accent text-[11px] text-accent-ink">{filterCount}</span>}
            </button>
          </div>
          {items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line p-6 text-center text-muted">Add items to the closet first, then build outfits from them.</p>
          ) : shown.length === 0 ? (
            <p className="text-sm text-muted">Nothing here matches.</p>
          ) : (
            <ul className="grid shrink-0 grid-cols-3 gap-2">
              {shown.map(({ i, b }) => {
                const on = pieces.some((p) => p.id === i.id);
                return (
                  <li key={i.id} className="flex">
                    <button type="button" aria-pressed={on} onClick={() => add(i.id)}
                      className={`flex h-full w-full flex-col gap-1 rounded-xl border p-1.5 text-left text-xs ${on ? 'border-accent bg-accent-soft' : 'border-line bg-surface'}`}>
                      <span className="relative block aspect-square rounded-lg bg-bg p-1.5">
                        <BoardPiece item={i} plain />
                        {on && <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-accent text-accent-ink" aria-hidden="true">✓</span>}
                      </span>
                      <span className="line-clamp-2 min-h-[2lh] font-bold leading-tight [overflow-wrap:anywhere]">{i.name}</span>
                      <span className="mt-auto flex flex-wrap gap-1">
                        {who.length === 0 && i.hf ? (
                          // No one picked: the closet's own pill ("Fits", "Next for", "Outgrown by all"…).
                          <Pill tone={i.hf.kind === 'fits' ? 'fits' : i.hf.kind === 'between' || i.hf.kind === 'ahead' ? 'notyet' : i.hf.kind === 'outgrown' ? 'outgrown' : 'unknown'}>
                            <span className="inline-flex items-center gap-1 text-[10px]">
                              {HF_LABEL[i.hf.kind] ?? 'Size unknown'}
                              {kids.length > 1 && i.hf.kids.slice(0, 4).map((id) => { const k = kids.find((x) => x.id === id); return k ? <Initial key={id} letter={k.initial} name={k.name} tone={k.tone} /> : null; })}
                            </span>
                          </Pill>
                        ) : (
                          <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-px text-[10px] ${b.ok ? 'bg-accent-soft text-accent' : 'bg-warn-soft text-warn'}`}>
                            {b.text}{b.kids?.map((k) => <Initial key={k.id} letter={k.initial} name={k.name} tone={k.tone} />)}
                          </span>
                        )}
                        {i.status && i.status !== 'active' && <Pill><span className="text-[10px]">{STATUSES.find(([v]) => v === i.status)?.[1]}</span></Pill>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-center text-xs text-muted">Tap to drop it on the outfit, then drag it into place.</p>
        </Sheet>
      )}
      {picking && filtering && (() => {
        const panes: { key: 'type' | 'fit' | 'size' | 'color' | 'status' | 'gender'; label: string; options: [string, string][] }[] = [
          { key: 'type', label: 'Item type', options: [] },
          { key: 'fit', label: 'Fit', options: [['now', 'Fits now'], ['later', 'Up next'], ['past', 'Outgrown'], ['unknown', 'Unknown']] },
          { key: 'size', label: 'Size', options: sizes.map((z) => [String(z.order), z.name]) },
          { key: 'color', label: 'Color', options: [...COLORS.map(([v, l]) => [v, l] as [string, string]), ['none', 'Not set']] },
          { key: 'status', label: 'Status', options: STATUSES },
          { key: 'gender', label: 'Gender', options: [...GENDERS.map(([v, l]) => [v, l] as [string, string]), ['none', 'Not set']] },
        ];
        const cur = panes.find((x) => x.key === pane)!;
        return (
          <Sheet label="Filters" layer="z-[70]" onClose={() => setFiltering(false)} bare panelCls="h-[75dvh] max-h-none">
            <div className="flex shrink-0 items-baseline justify-between px-4 pb-2">
              <h2 className="text-lg font-extrabold">Filters</h2>
              <button type="button" className="text-sm text-accent underline" onClick={() => setF(NONE)}>Clear all</button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-[7rem_1fr] border-t border-line">
              <nav aria-label="Filter by" data-sheet-scroll className="overflow-y-auto bg-bg">
                {panes.map((x) => (
                  <button key={x.key} type="button" aria-current={pane === x.key ? 'true' : undefined} onClick={() => setPane(x.key)}
                    className={`flex w-full items-center gap-1.5 border-l-[3px] px-3 py-3.5 text-left text-sm ${pane === x.key ? 'border-accent bg-surface font-extrabold' : 'border-transparent'}`}>
                    {x.label}{(x.key === 'type' ? f.group.length + f.type.length : f[x.key].length) > 0 && <span aria-label="(set)" className="size-1.5 rounded-full bg-accent" />}
                  </button>
                ))}
              </nav>
              <div data-sheet-scroll className="overflow-y-auto px-4 pb-4">
                {cur.key === 'type' ? typeGroups.map((g) => {
                  const open = openGroups.includes(g.id);
                  return (
                    <div key={g.id}>
                      <div className="flex items-center gap-2">
                        <TickBtn on={f.group.includes(g.id)} onClick={() => tick('group', g.id)}>{g.name}</TickBtn>
                        <button type="button" aria-expanded={open} onClick={() => setOpenGroups((o) => (open ? o.filter((x) => x !== g.id) : [...o, g.id]))}
                          className="flex min-h-12 shrink-0 items-center border-b border-line/60 pl-1 text-xs text-muted">
                          {g.types.length} type{g.types.length === 1 ? '' : 's'} <span aria-hidden="true" className={`ml-1 inline-block ${open ? 'rotate-90' : ''}`}>›</span>
                        </button>
                      </div>
                      {open && <div className="pl-6">{g.types.map((t) => <TickBtn key={t.id} on={f.type.includes(t.id)} onClick={() => tick('type', t.id)}>{t.name}</TickBtn>)}</div>}
                    </div>
                  );
                }) : cur.options.map(([v, l]) => (
                  <TickBtn key={v} on={f[cur.key as 'fit'].includes(v)} onClick={() => tick(cur.key as 'fit', v)}>
                    {cur.key === 'color' && v !== 'none' && <ColorDot color={v} className="size-4" />}{l}
                  </TickBtn>
                ))}
              </div>
            </div>
            <div className="shrink-0 border-t border-line px-4 pb-[calc(0.75rem+var(--safe-bottom))] pt-3">
              <button type="button" className={`${btnCls} w-full justify-center`} onClick={() => setFiltering(false)}>{shown.length ? `Show ${shown.length} piece${shown.length === 1 ? '' : 's'}` : 'No matches'}</button>
            </div>
          </Sheet>
        );
      })()}
    </form>
  );
}

/** Where a photo's visible part sits in its square tile (fractions), found once per photo; the whole tile when unknown. */
type Box = { l: number; t: number; r: number; b: number };
const FULL: Box = { l: 0, t: 0, r: 1, b: 1 };
const boxes = new Map<string, Box>();
function useContentBox(url: string | null, cutout: boolean): Box {
  const [box, setBox] = useState<Box>(() => (url && boxes.get(url)) || FULL);
  useEffect(() => {
    if (!url || !cutout) return;
    const known = boxes.get(url);
    if (known) { setBox(known); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        // Drawn into a small square the way the tile shows it (whole, centered), then the see-through edges trimmed.
        const N = 96;
        const c = document.createElement('canvas');
        c.width = N; c.height = N;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) return;
        const k = Math.min(N / img.width, N / img.height);
        const w = img.width * k, h = img.height * k;
        g.drawImage(img, (N - w) / 2, (N - h) / 2, w, h);
        const d = g.getImageData(0, 0, N, N).data;
        let l = N, t = N, r = -1, b = -1;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          if (d[(y * N + x) * 4 + 3] > 24) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
        }
        const found = r < 0 ? FULL : { l: l / N, t: t / N, r: (r + 1) / N, b: (b + 1) / N };
        boxes.set(url, found);
        setBox(found);
      } catch {
        // The photo could not be read (another site's rules): the whole tile.
      }
    };
    img.src = url;
  }, [url, cutout]);
  return box;
}

/**
 * A piece on the board. Only its visible part (a cutout's trimmed edges) takes taps and shows the selection, so a photo
 * with a wide see-through border does not cover its neighbours.
 */
function PieceOnBoard({ at, item, on, onDown, onMove, onUp, onRemove }: {
  at: Placed; item: PickItem; on: boolean;
  onDown: (e: React.PointerEvent, mode: 'move' | 'size') => void;
  onMove: (e: React.PointerEvent) => void; onUp: (e: React.PointerEvent) => void; onRemove: () => void;
}) {
  const box = useContentBox(item.photoUrl, item.cutout);
  return (
    <div className="pointer-events-none absolute aspect-square" style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%`, width: `${at.w * 100}%` }}>
      <BoardPiece item={item} />
      <div onPointerDown={(e) => onDown(e, 'move')} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        className={`pointer-events-auto absolute cursor-grab touch-none active:cursor-grabbing ${on ? 'rounded-lg outline-2 outline-offset-2 outline-accent outline-dashed' : ''}`}
        style={{ left: `${box.l * 100}%`, top: `${box.t * 100}%`, width: `${(box.r - box.l) * 100}%`, height: `${(box.b - box.t) * 100}%` }}>
        {on && (
          <>
            <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onRemove} aria-label={`Take ${item.name} off`}
              className="absolute -right-3.5 -top-3.5 flex size-7 items-center justify-center rounded-full border border-line bg-surface text-sm shadow">×</button>
            <span onPointerDown={(e) => { e.stopPropagation(); onDown(e, 'size'); }} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-hidden="true"
              className="absolute -bottom-3.5 -right-3.5 size-7 cursor-nwse-resize touch-none rounded-full border-2 border-accent bg-surface shadow" />
          </>
        )}
      </div>
    </div>
  );
}

/** A tick row in the piece filters. */
function TickBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={onClick} className="flex min-h-12 w-full min-w-0 flex-1 items-center gap-3 border-b border-line/60 text-left text-sm">
      <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-md border-2 text-[12px] font-black ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line text-transparent'}`}>✓</span>
      <span className="flex min-w-0 items-center gap-1.5">{children}</span>
    </button>
  );
}

/** The outfit's size from its pieces: "Size 6-9M", or which pieces are off when they share no size. */
export function SizeLine({ pieces, sizes }: { pieces: readonly PickItem[]; sizes: readonly { order: number; name: string }[] }) {
  const name = (o: number) => sizes.find((z) => z.order === o)?.name ?? '';
  const sz = outfitSize(pieces.map((i) => i.sizeOrders ?? []));
  const unknown = sz.unknown ? ` · ${sz.unknown} piece${sz.unknown === 1 ? ' has' : 's have'} no size` : '';
  if (sz.kind === 'mixed') {
    return (
      <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">
        <b>Mixed sizes:</b> {sz.odd.map((k) => `${pieces[k].name} is ${pieces[k].sizeText ?? 'another size'}`).join(', ')}; the rest {pieces.length - sz.unknown - sz.odd.length === 1 ? 'is' : 'are'} {name(sz.best)}{unknown}
      </p>
    );
  }
  const text = outfitSizeText(sz, name);
  return <p className="text-sm text-muted">{text ? <>Size <b className="text-ink">{text}</b>{unknown}</> : 'No sizes set on these pieces'}</p>;
}

/** The builder's submit: says it is saving, and can't be tapped twice. */
function SaveButton({ disabled, label }: { disabled: boolean; label: string }) {
  const { pending } = useFormStatus();
  return <button className={btnCls} type="submit" disabled={disabled || pending} aria-busy={pending}>{pending ? 'Saving…' : label}</button>;
}
