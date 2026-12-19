'use client';

import { Fragment, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ItemIcon } from '@/components/item-icon';
import { Sheet } from '@/components/sheet';
import { EmptyState } from '@/components/empty-state';
import { showToast } from '@/lib/toast';
import { GoalStepper } from '@/components/goal-stepper';
import { Initial, initialsCls } from '@/components/initial';
import { NeedBar, NeedKey } from '@/components/need-row';
import { FilterSelect } from '@/components/nav-select';
import { defaultOrderName } from '@/components/order-select';
import { btnCls, btnGhostCls, inputCls } from '@/components/ui';
import { MAX_IN_CART, cartKey, cartLines, cartPieces, cartStorageKey, leftToFind, mergeCarts, parseCart, setInCart, type Cart } from '@/lib/cart';
import Link from 'next/link';
import { closetPieces, markCartBought, receiveCart, type ClosetPiece } from '@/app/(app)/shopping/actions';
import { ReceiveChoice, afterReceive, defaultMode, receiveButton, type ReceiveMode } from '@/components/receive-choice';

/** One need: an item type in a size, with its goal and what is owned and coming. */
export interface NeedsListRow {
  categoryId: string; sizeId: string; sizeOrder: number; sizeLabel: string; months?: string; goal: number; owned: number; incoming: number; need: number;
  /** Goals mode: false for an item type with no goal in this size (shown with Show all item types). */
  tracked?: boolean;
  /** Shop, with several children in this size: what each still needs, by initial. */
  split?: { initial: string; name: string; n: number; tone: number | string }[];
  /** Goals mode with Everyone: whose goal this row is. */
  who?: { id: string; initial: string; name: string; tone: number | string };
  /** Goals mode with Everyone: children in the same size with the same goal, set together. */
  twins?: { id: string; initial: string; name: string; tone: number | string }[];
  /**
   * Goals with several children: every child who has not outgrown the size, with their own goal and expected months. The
   * line's goal is the household's (see poolTotals) and tapping it opens a stepper per child.
   */
  members?: { who: { id: string; initial: string; name: string; tone: number | string }; goal: number; tracked: boolean; months?: string; start?: string; later?: boolean; pool?: string; together?: string }[];
  /** The children here wear the size at different times, so pieces are handed down and the need is the biggest one, not the sum. */
  shared?: boolean;
}
type MonthsBy = Record<number, { who: { id: string; initial: string; name: string; tone: number | string }[]; label: string }[]>;
export interface CellInfo { goal: number; owned: number; incoming: number }
export interface TypeInfo { name: string; icon: string; group: string }

const GROUP_KEY = 'bw-needs-group';
const GROUP_EVENT = 'bw-needs-group';

/** "Group by size / item" for the page's ⋯ menu: remembered on this device, and the list follows at once. */
export function GroupPick() {
  const [g, setG] = useState<'size' | 'item'>('size');
  useEffect(() => {
    try { if (window.localStorage.getItem(GROUP_KEY) === 'item') setG('item'); } catch { /* by size */ }
  }, []);
  const pick = (v: 'size' | 'item') => {
    setG(v);
    try { window.localStorage.setItem(GROUP_KEY, v); } catch { /* not remembered */ }
    window.dispatchEvent(new CustomEvent(GROUP_EVENT, { detail: v }));
  };
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2">
      <span>Group by</span>
      <div role="group" aria-label="Group needs by" className="inline-grid w-36 grid-cols-2 gap-1 rounded-xl bg-line/70 p-1 font-bold">
        {(['size', 'item'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={g === v} onClick={() => pick(v)} className={`h-8 rounded-lg ${g === v ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>{v === 'size' ? 'Size' : 'Item'}</button>
        ))}
      </div>
    </div>
  );
}

/**
 * What is still to buy, as a list grouped by size or by item type, made for shopping in a store. The −/+ on each line sets
 * how many are in the cart. A bar at the bottom shows the cart; Check out opens it, where everything can be marked bought
 * and received, or ordered. The cart is kept on this device only, one per child.
 */
/** Tells the message bar how tall the cart bar is, so a message sits above it rather than on top. */
function keepBarHeight(el: HTMLDivElement | null) {
  if (!el) return;
  const root = document.documentElement;
  const set = () => root.style.setProperty('--bar-h', `${el.offsetHeight + 8}px`);
  set();
  const ro = new ResizeObserver(set);
  ro.observe(el);
  return () => { ro.disconnect(); root.style.removeProperty('--bar-h'); };
}

export function NeedsCart({ childId, legacyIds = [], list, types, sizeLabels, monthsBy = {}, nowBy, filters, allSizes, currentSize, mode = 'shop', initialChip = '', onlyChild, room = null, parkedBy = {} }: {
  /** Free plan: pieces of room left in the closet (null = no limit). */
  room?: number | null;
  /** Pieces received but not in the closet yet, by "categoryId|sizeId". */
  parkedBy?: Record<string, number>;
  /** Whose cart: the household's (the account id). */
  childId: string;
  /** Older per-child carts on this device, merged into this one the first time. */
  legacyIds?: string[];
  /** Shop: −/+ fills the cart. Goals: the same list, every goal in it, and −/+ changes the goal. */
  mode?: 'shop' | 'goals';
  /** A size order to start on (grouped by size), such as from Home's progress by size. */
  initialChip?: string;
  list: NeedsListRow[];
  types: Record<string, TypeInfo>;
  /** Every size's label by id, for cart lines that are not needs. */
  sizeLabels: Record<string, string>;
  /** With several children: each child's expected months in each size (by size order), shown in place of one set of months. */
  monthsBy?: MonthsBy;
  /** Drop-down filters from the page (whose, how soon), shown in one row with this list's own size or item filter. */
  filters?: React.ReactNode;
  /** With several children: who is in each size now (by size order), marked on the size chips in place of one child's "now". */
  nowBy?: Record<number, { id: string; initial: string; name: string; tone: number | string }[]>;
  /** Every size in order, for adding something not on the list. */
  allSizes: { sizeId: string; label: string }[];
  currentSize: number | null;
  /** With one child: who the goals are for, named in the item panel. */
  onlyChild?: { initial: string; name: string; tone: number | string };
}) {
  // By size or by item, remembered on this device.
  const [group, setGroup] = useState<'size' | 'item'>('size');
  // Size and item group filters, both offered whichever way the list is grouped.
  const [sizePick, setSizePick] = useState<string>(initialChip);
  const [itemPick, setItemPick] = useState<string>('');
  useEffect(() => {
    try {
      if (window.localStorage.getItem(GROUP_KEY) === 'item' && !initialChip) setGroup('item');
    } catch {
      // No storage: by size.
    }
  }, [initialChip]);
  // Changed from the page's ⋯ menu (see GroupPick).
  useEffect(() => {
    const on = (e: Event) => setGroup((e as CustomEvent<'size' | 'item'>).detail);
    window.addEventListener(GROUP_EVENT, on);
    return () => window.removeEventListener(GROUP_EVENT, on);
  }, []);
  // Adding something not on the list, from a section: that section's size (by size) or item type (by item) filled in.
  const [adding, setAdding] = useState<{ categoryId?: string; sizeId?: string } | null>(null);
  // + Add to cart starts on the size picked in the filter (set below, once the filters are known).
  const startRef = { size: '' as string | undefined };
  const startAdding = () => setAdding({ sizeId: startRef.size || undefined });
  const router = useRouter();
  const [cart, setCart] = useState<Cart>({});
  const [loaded, setLoaded] = useState(false);
  // Sections whose folded rows are showing.
  const [showCovered, setShowCovered] = useState(false);
  const [unfolded, setUnfolded] = useState<Set<string>>(new Set());
  // Who each cart line is for, when changed from the default (kept on this device with the cart).
  const [open, setOpen] = useState<{ categoryId: string; sizeId: string; need: number; info?: CellInfo; goalRow?: NeedsListRow; shopRow?: NeedsListRow } | null>(null);
  /** In the Shop panel, the goal row whose stepper is open (one at a time). */
  const [goalOpen, setGoalOpen] = useState<string | null>(null);
  useEffect(() => setGoalOpen(null), [open?.categoryId, open?.sizeId]);
  const [showCart, setShowCart] = useState(false);
  // Counts for a panel opened without them (an extra with no goal): looked up when it opens.
  const [looked, setLooked] = useState<{ key: string; info: CellInfo } | null>(null);
  useEffect(() => {
    if (!open || open.info) return;
    const key = cartKey(open.categoryId, open.sizeId);
    let live = true;
    closetPieces(open.categoryId, open.sizeId)
      .then((res) => { if (live && !res.error) setLooked({ key, info: { goal: 0, owned: res.pieces.reduce((t, p) => t + p.quantity, 0), incoming: 0 } }); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [open]);
  const openInfo = open ? (open.info ?? (looked?.key === cartKey(open.categoryId, open.sizeId) ? looked.info : undefined)) : undefined;
  // The closet pieces behind "N in closet", loaded when tapped.
  const [closet, setCloset] = useState<{ title: string; pieces: ClosetPiece[] | null; error?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  // The name for this shopping trip or order (empty: the date and time).
  const [tripName, setTripName] = useState('');
  /** Bought & received, step 2: what to do with them. */
  const [receiving, setReceiving] = useState<ReceiveMode | null>(null);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);

  // Read the stored cart after the first render (the server cannot see it), and keep it saved on every change.
  useEffect(() => {
    try {
      const own = parseCart(window.localStorage.getItem(cartStorageKey(childId)));
      const old = legacyIds.map((id) => parseCart(window.localStorage.getItem(cartStorageKey(id))));
      setCart(mergeCarts(own, ...old));
      for (const id of legacyIds) window.localStorage.removeItem(cartStorageKey(id));
      // Who each line was for is no longer asked (the closet is shared); drop what an older version saved.
      window.localStorage.removeItem(`${cartStorageKey(childId)}:for`);
    } catch {
      // Storage can be unavailable (private mode); the cart then lasts as long as the page.
    }
    setLoaded(true);
  }, [childId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loaded) return;
    try {
      const key = cartStorageKey(childId);
      if (Object.keys(cart).length) window.localStorage.setItem(key, JSON.stringify(cart));
      else window.localStorage.removeItem(key);
    } catch {
      // See above.
    }
  }, [cart, childId, loaded]);
  const inCart = (categoryId: string, sizeId: string) => cart[cartKey(categoryId, sizeId)] ?? 0;
  const set = (categoryId: string, sizeId: string, n: number) => setCart((c) => setInCart(c, cartKey(categoryId, sizeId), n));
  const needOf = (categoryId: string, sizeId: string) => list.find((g) => g.categoryId === categoryId && g.sizeId === sizeId)?.need ?? 0;
  const lines = cartLines(cart);
  const pieces = cartPieces(cart);

  async function bought() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await markCartBought(lines, tripName.trim() || defaultOrderName());
      if (res.saved.length) setCart((c) => res.saved.reduce((acc, k) => setInCart(acc, k, 0), c));
      setMessage(res.error ? { text: res.error, bad: true } : { text: 'Marked as ordered. It is under Orders on the Shopping page and counts as incoming until it arrives.', bad: false });
      if (!res.error) { setShowCart(false); setTripName(''); }
      router.refresh();
    } catch {
      setMessage({ text: 'Could not reach the server. Your cart is still here; try again when you have signal.', bad: true });
    }
    setSaving(false);
  }

  async function showCloset(categoryId: string, sizeId: string) {
    const title = `${types[categoryId]?.name ?? 'Item'} · ${sizeLabels[sizeId] ?? ''}`;
    setCloset({ title, pieces: null });
    try {
      const res = await closetPieces(categoryId, sizeId);
      setCloset({ title, pieces: res.pieces, error: res.error });
    } catch {
      setCloset({ title, pieces: [], error: 'Your closet could not be loaded. Check your signal and try again.' });
    }
  }

  /** In the store: bought and in hand. Step 2 chose: photos now, into the closet without them, or not yet. */
  async function received(mode: ReceiveMode) {
    setSaving(true);
    setMessage(null);
    try {
      const res = await receiveCart(lines, tripName.trim() || defaultOrderName(), mode === 'later');
      if (res.saved.length) setCart((c) => res.saved.reduce((acc, k) => setInCart(acc, k, 0), c));
      if (res.error) setMessage({ text: res.error, bad: true });
      else { setShowCart(false); setTripName(''); setReceiving(null); }
      if (res.saved.length) router.push(afterReceive(mode, res.waiting && !res.now ? '/shopping?tab=orders' : '/shopping', res.trip, res.now ?? 0, res.waiting ?? 0));
      else router.refresh();
    } catch {
      setMessage({ text: 'Could not reach the server. Your cart is still here; try again when you have signal.', bad: true });
    }
    setSaving(false);
  }

  function clearCart() {
    const before = cart;
    setCart({});
    setShowCart(false);
    showToast({ text: 'Cart cleared', undo: () => setCart(before) });
  }

  const name = (categoryId: string) => types[categoryId]?.name ?? 'Item';
  const icon = (categoryId: string) => types[categoryId]?.icon ?? 'g_other';
  const goals = mode === 'goals';
  // A line's goal: the household's with several children (already combined), else the child's.
  const goalTotal = (g: NeedsListRow) => (g.tracked === false ? 0 : g.goal);
  type Member = NonNullable<NeedsListRow['members']>[number];
  /** Children in the size at the same time (twins) form a group; groups wear it at different times. Soonest first. */
  const groupsOf = (counted: Member[], by: 'pool' | 'together' = 'pool') => {
    const groups: Member[][] = [];
    for (const m of counted) {
      const g = groups.find((x) => m[by] && x[0][by] === m[by]);
      if (g) g.push(m); else groups.push([m]);
    }
    return groups.sort((x, y) => (x[0].start ?? '\uffff').localeCompare(y[0].start ?? '\uffff'));
  };
  /**
   * Goals sheet rows, soonest first. With one group (one child, twins) just the rows, months on each. With more, a small
   * heading per group (its months, "together" for two or more). Grouping goes by when each child wears the size, whatever
   * their goal, so a child at 0 still sits in their own group; children outside the time filter follow as plain rows.
   */
  const memberGroups = (members: Member[], row: (m: Member, months: boolean) => React.ReactNode) => {
    const counted = members.filter((m) => !m.later);
    const groups = groupsOf(counted, 'together');
    if (groups.length < 2) return <ul className="flex flex-col">{groupsOf(members, 'together').flat().map((m) => row(m, true))}</ul>;
    const rest = members.filter((m) => !counted.includes(m));
    return (
      <div className="flex flex-col gap-1">
        {groups.map((g) => (
          <div key={g[0].who.id}>
            <p className="pt-1 text-xs text-muted">{[...new Set(g.map((m) => m.months).filter(Boolean))].join(', ') || 'When unknown'}{g.length > 1 ? ' · together' : ''}</p>
            <ul className="flex flex-col">{g.map((m) => row(m, false))}</ul>
          </div>
        ))}
        {rest.length > 0 && <ul className="flex flex-col">{rest.map((m) => row(m, true))}</ul>}
      </div>
    );
  };
  // A household line: one goal for everyone, changed per child in its sheet.
  const differs = (g: NeedsListRow) => Boolean(g.members && g.members.length > 0);
  /** Each child's months for a size, as initials with months. */
  const whoMonths = (order: number, cls = '') => (monthsBy[order]?.length
    ? <span className={`inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 font-normal normal-case tracking-normal ${cls}`}>{monthsBy[order].map((m) => <span key={m.who[0].id} className="inline-flex items-center gap-1"><span className={initialsCls}>{m.who.map((w) => <Initial key={w.id} letter={w.initial} name={w.name} tone={w.tone} />)}</span>{m.label}</span>)}</span>
    : null);
  const isFolded = (g: NeedsListRow) => (goals ? g.tracked === false || g.goal === 0 : g.need === 0 && inCart(g.categoryId, g.sizeId) === 0);
  // Filters: the sizes and the item groups on the list, in order.
  const sizeOpts = [...new Map([...list].sort((a, b) => a.sizeOrder - b.sizeOrder).map((g) => [String(g.sizeOrder), {
    value: String(g.sizeOrder),
    label: nowBy ? (nowBy[g.sizeOrder]?.length ? `${g.sizeLabel} · ${nowBy[g.sizeOrder].map((k) => k.name).join(' & ')} now` : g.sizeLabel) : `${g.sizeLabel}${g.sizeOrder === currentSize ? ' · now' : ''}`,
  }])).values()];
  const itemOpts = [...new Set(list.map((g) => types[g.categoryId]?.group ?? ''))].filter(Boolean).map((x) => ({ value: x, label: x }));
  const sizeF = sizeOpts.some((o) => o.value === sizePick) ? sizePick : '';
  startRef.size = sizeF ? list.find((g) => String(g.sizeOrder) === sizeF)?.sizeId : undefined;
  const itemF = itemOpts.some((o) => o.value === itemPick) ? itemPick : '';
  const shown = list.filter((g) => (!sizeF || String(g.sizeOrder) === sizeF) && (!itemF || types[g.categoryId]?.group === itemF));
  const sections: { key: string; title: string; rows: NeedsListRow[] }[] = [];
  for (const g of shown) {
    const key = group === 'size' ? String(g.sizeOrder) : g.categoryId;
    let sec = sections.find((x) => x.key === key);
    if (!sec) {
      sec = { key, title: group === 'size' ? `${g.sizeLabel}${g.months ? ` · ${g.months}` : ''}` : name(g.categoryId), rows: [] };
      sections.push(sec);
    }
    sec.rows.push(g);
  }
  // By size: sizes smallest first, rows in item type order (as the list comes). By item: item types as the list comes.
  if (group === 'item') for (const sec of sections) sec.rows.sort((p, q) => p.sizeOrder - q.sizeOrder);
  else sections.sort((a, b) => Number(a.key) - Number(b.key));
  const stepBtn = 'flex size-11 items-center justify-center rounded-full border border-line bg-surface text-xl font-bold disabled:opacity-40';

  // Sections that still need something (Shop) or have a goal (Goals) first; the rest fold into one line at the end.
  const allCovered = (sec: (typeof sections)[number]) => sec.rows.length > 0 && sec.rows.every(isFolded);
  const shopFirst = sections.filter((sec) => !allCovered(sec));
  const coveredSecs = sections.filter(allCovered);
  const renderSection = (sec: (typeof sections)[number]) => {
        // Folded away under the section: goals at zero (Goals), or goals already covered (Shop).
        const folded = sec.rows.filter(isFolded);
        // Unfolded, they stay at the bottom under their own header.
        const rowsShown = unfolded.has(sec.key) ? [...sec.rows.filter((g) => !isFolded(g)), ...folded] : sec.rows.filter((g) => !isFolded(g));
        const firstFolded = unfolded.has(sec.key) ? folded[0] : undefined;
        return (
        <section key={sec.key} className="rounded-xl border border-line bg-surface px-4 pb-1 pt-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className={group === 'size' ? 'flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold uppercase tracking-wide text-muted' : 'flex items-center gap-2 font-bold'}>
              {group === 'item' && <ItemIcon itemKey={icon(sec.key)} size={24} className="shrink-0 text-accent" />}{sec.title}
              {group === 'size' && whoMonths(Number(sec.key), 'text-xs text-muted')}
            </h2>
            {!goals && <span className="text-xs text-muted">need {sec.rows.reduce((t, g) => t + leftToFind(g.need, inCart(g.categoryId, g.sizeId)), 0)}</span>}
          </div>
          {goals && (() => {
            // How much of this section's goals the closet covers.
            const want = sec.rows.reduce((t, g) => t + goalTotal(g), 0);
            const have = sec.rows.reduce((t, g) => t + Math.min(g.owned, goalTotal(g)), 0);
            if (!want) return null;
            const pct = Math.round((100 * have) / want);
            return (
              <div className="mt-2 flex items-center gap-2">
                <div role="progressbar" aria-valuemin={0} aria-valuemax={want} aria-valuenow={have} aria-label={`${sec.title}: ${have} of ${want} owned`} className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                  <span className={`block h-full rounded-full ${pct >= 100 ? 'bg-good' : 'bg-accent'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <span className="shrink-0 text-xs tabular-nums text-muted">{have}/{want}</span>
              </div>
            );
          })()}
          <ul className="mt-1">
            {rowsShown.length === 0 && folded.length > 0 && !unfolded.has(sec.key) && (
              <li className="py-2 text-sm text-muted">{goals ? 'No goals in this section yet.' : 'Everything here is covered.'}</li>
            )}
            {rowsShown.map((g) => {
              const got = inCart(g.categoryId, g.sizeId);
              const rest = leftToFind(g.need, got);
              const k = cartKey(g.categoryId, g.sizeId) + (g.who?.id ?? '') + (g.twins?.map((t) => t.id).join() ?? '');
              return (
                <Fragment key={k}>
                {g === firstFolded && (
                  <li className="border-t border-line pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted first:border-t-0">{goals ? 'No goal' : 'Covered'}</li>
                )}
                {(() => {
                  // One line each: icon, name, whose (color dots), have/goal (+ in cart), a two-shade bar. Tapping the row
                  // opens its sheet (goal steppers on Goals, the cart count on Shop).
                  const total = goals ? goalTotal(g) : g.goal;
                  const have = goals ? g.owned : Math.max(g.goal - g.need, g.owned + g.incoming);
                  const noGoal = goals && (g.tracked === false || total === 0);
                  const parked = parkedBy[`${g.categoryId}|${g.sizeId}`];
                  const openRow = () => setOpen({ categoryId: g.categoryId, sizeId: g.sizeId, need: g.need, info: { goal: g.goal, owned: g.owned, incoming: g.incoming }, goalRow: goals ? g : undefined, shopRow: goals ? undefined : g });
                  return (
                    <li className="flex min-h-[3.25rem] items-center gap-3 border-t border-line py-1.5 first:border-t-0">
                      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={openRow}>
                        {group === 'size' && <ItemIcon itemKey={icon(g.categoryId)} size={22} className="shrink-0 text-muted" />}
                        {g.who && <Initial letter={g.who.initial} name={g.who.name} tone={g.who.tone} />}
                        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <span className="flex items-baseline justify-between gap-2">
                            <b className="truncate text-sm">{group === 'size' ? name(g.categoryId) : g.sizeLabel}{group === 'item' && g.months && <span className="font-normal text-muted"> · {g.months}</span>}</b>
                            <span className="flex shrink-0 items-center gap-1 text-xs">
                              {g.split && g.split.length > 1 && <span className={initialsCls}>{g.split.map((k) => <Initial key={k.name} letter={k.initial} name={k.name} tone={k.tone} />)}</span>}
                              {noGoal ? <span className="text-muted">No goal</span> : <b className="ml-0.5 tabular-nums">{have}/{total}</b>}
                              {!goals && got > 0 && <b className="tabular-nums text-accent">+{got}</b>}
                            </span>
                          </span>
                          {!noGoal && <NeedBar have={have} cart={goals ? 0 : got} goal={total} />}
                          {parked ? <span className="text-xs text-muted">{parked} received, not in closet</span> : null}
                        </span>
                        {goals && <span aria-hidden="true" className="shrink-0 text-2xl font-light leading-none text-muted">›</span>}
                      </button>
                      {!goals && (got === 0 && rest > 0
                        ? <button type="button" onClick={() => { set(g.categoryId, g.sizeId, 1); showToast({ text: `Added ${name(g.categoryId)} ${g.sizeLabel} to the cart`, undo: () => set(g.categoryId, g.sizeId, 0) }); }} aria-label={`Add 1 ${name(g.categoryId)} ${g.sizeLabel} to the cart`}
                            className="flex size-10 shrink-0 items-center justify-center rounded-full border border-accent text-xl leading-none text-accent">+</button>
                        : <CartStepper label={`${name(g.categoryId)} ${g.sizeLabel}`} n={got} onChange={(n) => set(g.categoryId, g.sizeId, n)} />)}
                    </li>
                  );
                })()}
                </Fragment>
              );
            })}
            {folded.length > 0 && (
              <li className="border-t border-line py-2.5">
                <button type="button" aria-expanded={unfolded.has(sec.key)} className="text-sm text-accent"
                  onClick={() => setUnfolded((u) => { const n = new Set(u); if (n.has(sec.key)) n.delete(sec.key); else n.add(sec.key); return n; })}>
                  {unfolded.has(sec.key) ? '▾ Hide' : '▸'} {folded.length} {goals ? `item type${folded.length === 1 ? '' : 's'} with no goal` : 'covered'}
                </button>
              </li>
            )}
          </ul>
        </section>
        );
  };

  return (
    <>
      {message && <p role={message.bad ? 'alert' : 'status'} className={`text-sm ${message.bad ? 'text-bad' : 'text-good'}`}>{message.text}</p>}
      {/* One row of drop-downs: the page's (whose, how soon), then size or item group. */}
      {/* One way to put anything in the cart, needed or not: a floating button above the cart bar; starts on the size
          picked in the filter. */}
      {!goals && !open && !showCart && !adding && pieces === 0 && (
        <button type="button" onClick={startAdding}
          className="fixed bottom-[calc(var(--nav-h,0px)+0.75rem)] right-4 z-30 flex h-12 items-center gap-1 rounded-full bg-accent px-5 text-sm font-bold text-accent-ink shadow-lg md:bottom-6 md:right-8">
          <span aria-hidden="true" className="text-lg leading-none">+</span> Add to cart
        </button>
      )}
      {(filters || sizeOpts.length > 1 || itemOpts.length > 1) && (
        // Every filter the same size: two to a row.
        <div className="grid grid-cols-2 gap-2">
          {filters}
          {sizeOpts.length > 1 && <FilterSelect label="Size" value={sizeF} onChange={setSizePick} options={[{ value: '', label: 'All sizes' }, ...sizeOpts]} />}
          {itemOpts.length > 1 && <FilterSelect label="Item group" value={itemF} onChange={setItemPick} options={[{ value: '', label: 'All items' }, ...itemOpts]} />}
        </div>
      )}
      {sections.length === 0 ? (
        (goals ? <EmptyState icon="target" title="No goals here yet" note="Show all item types (in ⋯) to set some." />
          : list.length ? <EmptyState icon="check" title="None needed" note="Everything here is covered." />
          : <EmptyState icon="target" title="Nothing to buy yet" href="/shopping?mode=goals" action="Set goals" />)
      ) : (
        <>
          {shopFirst.map(renderSection)}
          {!goals && shopFirst.length > 0 && <div className="-mt-2 px-1"><NeedKey /></div>}
          {coveredSecs.length > 0 && (
            <section className="rounded-xl border border-dashed border-line px-4 py-3">
              <button type="button" aria-expanded={showCovered} className="flex w-full items-center justify-between gap-2 text-left text-sm" onClick={() => setShowCovered((v) => !v)}>
                <span><b>{goals ? 'No goals' : 'Covered'}</b> <span className="text-muted">· {coveredSecs.length} {group === 'size' ? `size${coveredSecs.length === 1 ? '' : 's'}` : `item type${coveredSecs.length === 1 ? '' : 's'}`} {goals ? 'with no goals set' : 'with everything they need'}</span></span>
                <span className="text-accent">{showCovered ? 'Hide' : 'Show'}</span>
              </button>
            </section>
          )}
          {showCovered && coveredSecs.map(renderSection)}
        </>
      )}
      {!goals && sections.length === 0 && <button type="button" className="tap self-center text-sm text-accent underline" onClick={() => setAdding({})}>+ Add something not on the list</button>}
      {adding && (
        <Sheet onClose={() => setAdding(null)} label="Add something not on the list">
          <h2 className="font-display text-lg font-bold">Add something not on the list</h2>
          <AddOther types={types} sizes={allSizes} initialCat={adding.categoryId} initialSize={adding.sizeId}
            onPick={(categoryId, sizeId) => { setAdding(null); setOpen({ categoryId, sizeId, need: needOf(categoryId, sizeId) }); }} />
        </Sheet>
      )}

      {/* Room at the end of the page so the cart bar never covers the last lines. */}
      {!goals && <div aria-hidden="true" className="h-16" />}
      {/* The cart bar, above the phone's bottom navigation. */}
      {pieces > 0 && !goals && !open && !showCart && (
        // The cart bar, with + Add to cart as a round button to its left.
        <div ref={keepBarHeight} className="fixed inset-x-3 bottom-[calc(var(--nav-h,0px)+0.75rem)] z-30 mx-auto flex max-w-md items-stretch gap-2 md:bottom-6">
        {!adding && (
          <button type="button" onClick={startAdding} aria-label="Add something to the cart"
            className="flex w-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-2xl font-bold text-accent-ink shadow-lg">+</button>
        )}
        <button type="button" onClick={() => setShowCart(true)}
          className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-2xl bg-ink py-2 pl-4 pr-2 text-left text-bg shadow-lg">
          <span className="flex min-w-0 flex-col">
            <b>Cart · {pieces} piece{pieces === 1 ? '' : 's'}</b>
            <span className="truncate text-xs opacity-75">{lines.map((l) => `${name(l.categoryId)}${l.qty > 1 ? ` ×${l.qty}` : ''}`).join(', ')}</span>
          </span>
          <span className="shrink-0 rounded-xl bg-hi px-4 py-2.5 text-sm font-extrabold text-hi-ink">Check out</span>
        </button>
        </div>
      )}

      {/* One item and size: how many are in the cart. */}
      {open && (
        <Sheet onClose={() => setOpen(null)} label={open.goalRow ? `${name(open.categoryId)} goal` : `${name(open.categoryId)} in the cart`}>
          <div className="flex items-center gap-3">
            <span className="text-accent"><ItemIcon itemKey={icon(open.categoryId)} size={40} /></span>
            <div>
              <p className="font-display text-lg font-bold">{name(open.categoryId)}</p>
              {/* One line: size, then Goal (Goals) or Need (Shop), what you have, what's coming, and the closet. */}
              <p className="text-sm text-muted">
                {sizeLabels[open.sizeId] ?? ''}
                {open.goalRow ? ` · Goal ${openInfo?.goal ?? goalTotal(open.goalRow)}` : open.need ? ` · Need ${open.need}` : ' · Not needed for your goals'}
                {openInfo ? <> · have {openInfo.owned}{openInfo.incoming > 0 ? ` · ${openInfo.incoming} on order` : ''}</> : ' · …'}
                {' · '}<button type="button" className="text-accent underline" onClick={() => showCloset(open.categoryId, open.sizeId)}>View closet</button>
              </p>
            </div>
          </div>
          {open.goalRow && differs(open.goalRow) ? (
            <>
              {memberGroups(open.goalRow.members!, (m, months) => (
                <li key={m.who.id} className="flex min-h-12 items-center justify-between gap-3 border-t border-line/60 py-1.5 first:border-t-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <Initial letter={m.who.initial} name={m.who.name} tone={m.who.tone} />
                    <span className="truncate"><b>{m.who.name}</b>{months && m.months && <span className="text-xs text-muted"> · {m.months}</span>}</span>
                  </span>
                  <GoalStepper key={`sheet:${open.categoryId}:${open.sizeId}:${m.who.id}`} childId={m.who.id} categoryId={open.categoryId} sizeId={open.sizeId}
                    target={m.tracked ? m.goal : null} label={`${m.who.name}’s ${name(open.categoryId)} ${open.goalRow!.sizeLabel}`} />
                </li>
              ))}
              <p className="pt-1 text-xs text-muted">Saves as you tap · <Link className="text-accent underline" href="/survey?pick=1">Retake survey</Link></p>
            </>
          ) : open.goalRow ? (
            <>
              <div className="flex flex-wrap items-center justify-center gap-2 py-2 text-sm text-muted">
                {open.goalRow.twins
                  ? <span className="flex items-center gap-1"><span className={initialsCls}>{open.goalRow.twins.map((t) => <Initial key={t.id} letter={t.initial} name={t.name} tone={t.tone} size="md" />)}</span> goal each</span>
                  : open.goalRow.who && <span className="flex items-center gap-1"><Initial letter={open.goalRow.who.initial} name={open.goalRow.who.name} tone={open.goalRow.who.tone} size="md" />{open.goalRow.who.name}&apos;s goal</span>}
              </div>
              <div className="flex justify-center">
                <GoalStepper key={`sheet:${open.categoryId}:${open.sizeId}:${open.goalRow.who?.id ?? ''}`} childId={open.goalRow.who?.id} childIds={open.goalRow.twins?.map((t) => t.id)}
                  categoryId={open.categoryId} sizeId={open.sizeId} target={open.goalRow.tracked === false ? null : open.goalRow.goal} label={`${name(open.categoryId)} ${open.goalRow.sizeLabel}`} />
              </div>
            </>
          ) : (<>
          <div className="flex items-center justify-center gap-5 py-2">
            <button type="button" className={stepBtn} aria-label="One fewer" disabled={inCart(open.categoryId, open.sizeId) === 0}
              onClick={() => set(open.categoryId, open.sizeId, inCart(open.categoryId, open.sizeId) - 1)}>−</button>
            <div className="text-center">
              <span className="block font-display text-4xl font-bold tabular-nums" aria-live="polite">{inCart(open.categoryId, open.sizeId)}</span>
              <span className="text-sm text-muted">in cart</span>
            </div>
            <button type="button" className={stepBtn} aria-label="One more" disabled={inCart(open.categoryId, open.sizeId) >= MAX_IN_CART}
              onClick={() => set(open.categoryId, open.sizeId, inCart(open.categoryId, open.sizeId) + 1)}>+</button>
          </div>
          {/*
            Shop: who needs it, one row per group of children who wear the size at the same time (twins together), soonest
            first, each with its months, its need and its goal. The group that needs the most sets the number (bold); the others
            get its pieces handed down. A goal pill opens a stepper under its row, one row at a time.
          */}
          {open.shopRow && (() => {
            const row = list.find((g) => g.categoryId === open.categoryId && g.sizeId === open.sizeId) ?? open.shopRow;
            const members = (row.members ?? []).filter((m) => !m.later);
            const label = (who?: { name: string }) => `${who ? `${who.name}’s ` : ''}${name(open.categoryId)} ${row.sizeLabel}`;
            const pill = (key: string, text: React.ReactNode) => (
              <button type="button" aria-expanded={goalOpen === key} onClick={() => setGoalOpen(goalOpen === key ? null : key)}
                className={`shrink-0 rounded-full border px-3 py-1 text-sm ${goalOpen === key ? 'border-accent bg-accent-soft' : 'border-line bg-bg'}`}>{text} ✎</button>
            );
            const goalText = (m: Member) => (m.tracked ? String(m.goal) : '–');
            if (members.length <= 1) {
              // One child (or a goal for the whole household): just the goal.
              const m = members[0];
              const who = m?.who ?? row.who ?? onlyChild;
              const target = m ? (m.tracked ? m.goal : null) : row.tracked === false ? null : row.goal;
              return (
                <div className="flex flex-col rounded-xl border border-line bg-surface">
                  <div className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                    {who && <Initial letter={who.initial} name={who.name} tone={who.tone} />}
                    <b className="min-w-0 flex-1 truncate">{who ? who.name : 'How many to have'}</b>
                    {pill('one', <>Goal <b>{target ?? '–'}</b></>)}
                  </div>
                  {goalOpen === 'one' && (
                    <div className="flex justify-end border-t border-line px-3.5 py-2">
                      <GoalStepper key={`shop:${open.categoryId}:${open.sizeId}:${who?.id ?? ''}`} childId={m?.who.id ?? row.who?.id} childIds={m ? undefined : row.twins?.map((t) => t.id)}
                        categoryId={open.categoryId} sizeId={open.sizeId} target={target} label={label(who)} />
                    </div>
                  )}
                </div>
              );
            }
            const groups = groupsOf(members);
            const needOf = (g: Member[]) => g.reduce((t, m) => t + (row.split?.find((x) => x.name === m.who.name)?.n ?? 0), 0);
            const top = groups.reduce((best, g) => (needOf(g) > needOf(best) ? g : best), groups[0]);
            return (
              <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
                {groups.map((g) => {
                  const key = g.map((m) => m.who.id).join();
                  const same = g.every((m) => m.tracked === g[0].tracked && m.goal === g[0].goal);
                  const months = [...new Set(g.map((m) => m.months).filter(Boolean))].join(', ') || 'When unknown';
                  const need = needOf(g);
                  return (
                    <li key={key} className="flex flex-col">
                      <div className="flex items-center gap-3 px-3.5 py-2.5 text-sm">
                        <span className={initialsCls}>{g.map((m) => <Initial key={m.who.id} letter={m.who.initial} name={m.who.name} tone={m.who.tone} />)}</span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <b className="truncate">{g.map((m) => m.who.name).join(' & ')}</b>
                          <span className="text-xs text-muted">
                            {months} · {g === top || groups.length === 1
                              ? <span className="font-bold text-warn">{need ? `need ${need}` : 'covered'}</span>
                              : <>{need ? `need ${need} · ` : ''}handed down</>}
                          </span>
                        </span>
                        {pill(key, g.length === 1 ? <>Goal <b>{goalText(g[0])}</b></> : same ? <>Goal <b>{goalText(g[0])}</b> each</> : <>Goals <b>{g.map(goalText).join(' · ')}</b></>)}
                      </div>
                      {goalOpen === key && (
                        <div className="flex flex-col gap-1 border-t border-line/60 px-3.5 py-2">
                          {g.length > 1 && same ? (
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm text-muted">Goal each</span>
                              <GoalStepper key={`shop:${open.categoryId}:${open.sizeId}:${key}`} childIds={g.map((m) => m.who.id)} categoryId={open.categoryId} sizeId={open.sizeId}
                                target={g[0].tracked ? g[0].goal : null} label={`${g.map((m) => m.who.name).join(' and ')}’s ${name(open.categoryId)} ${row.sizeLabel}`} />
                            </div>
                          ) : g.map((m) => (
                            <div key={m.who.id} className="flex items-center justify-between gap-3">
                              <span className="text-sm">{g.length > 1 ? m.who.name : 'Goal'}</span>
                              <GoalStepper key={`shop:${open.categoryId}:${open.sizeId}:${m.who.id}`} childId={m.who.id} categoryId={open.categoryId} sizeId={open.sizeId}
                                target={m.tracked ? m.goal : null} label={label(m.who)} />
                            </div>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            );
          })()}
          {/* Only once something is in the cart: with none, it would just repeat the need. */}
          {inCart(open.categoryId, open.sizeId) > 0 && (
            <p className="text-center text-sm text-muted">
              {open.need === 0 ? 'Extra: this is beyond your goals, and that is fine.'
                : leftToFind(open.need, inCart(open.categoryId, open.sizeId)) === 0 ? 'That covers it.' : `${leftToFind(open.need, inCart(open.categoryId, open.sizeId))} still to find.`}
            </p>
          )}
          {inCart(open.categoryId, open.sizeId) > 0 && (
            <div><button type="button" className="tap text-sm text-bad underline" onClick={() => { set(open.categoryId, open.sizeId, 0); setOpen(null); }}>Remove from cart</button></div>
          )}
          </>)}
        </Sheet>
      )}

      {/* What is already in the closet for that item and size. Opens over the cart panel; closing returns to it. */}
      {closet && (
        <Sheet onClose={() => setCloset(null)} label="In the closet">
          <h2 className="font-display text-lg font-bold">In the closet</h2>
          <p className="-mt-2 text-sm text-muted">{closet.title}</p>
          {closet.pieces === null ? (
            <p className="py-4 text-center text-muted">Loading…</p>
          ) : (
            <ul className="max-h-[50vh] overflow-y-auto">
              {closet.pieces.map((p) => (
                <li key={p.id} className="border-t border-line first:border-t-0">
                  <Link href={`/closet/${p.id}?back=${encodeURIComponent('/shopping')}`} className="flex items-center gap-3 py-2">
                    {p.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.photoUrl} alt="" className={`size-14 shrink-0 rounded-lg bg-line ${p.cutout ? 'object-contain' : 'object-cover'}`} />
                    ) : (
                      <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-line/60 text-accent"><ItemIcon itemKey={open ? icon(open.categoryId) : 'g_other'} size={30} /></span>
                    )}
                    <span className="min-w-0 flex-1">
                      <b className="block truncate">{p.name}</b>
                      <span className="block text-xs text-muted">{[p.brand, `Fits ${p.fits}`].filter(Boolean).join(' · ')}</span>
                    </span>
                    {p.quantity > 1 && <span className="rounded-full bg-line px-2 text-xs">×{p.quantity}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {closet.error && <p role="alert" className="text-sm text-bad">{closet.error}</p>}
          {closet.pieces?.length === 0 && !closet.error && <p className="py-3 text-center text-muted">Nothing in the closet counts toward this size.</p>}
          <div className="flex justify-end"><button type="button" className={btnCls} onClick={() => setCloset(null)}>Back</button></div>
        </Sheet>
      )}

      {/* The whole cart. */}
      {showCart && (
        <Sheet onClose={() => { setShowCart(false); setReceiving(null); }} label="Cart">
          <h2 className="font-display text-lg font-bold">Cart · {pieces} piece{pieces === 1 ? '' : 's'}</h2>
          <ul className="max-h-[45vh] overflow-y-auto">
            {lines.map((l) => {
              const need = needOf(l.categoryId, l.sizeId);
              return (
                <li key={cartKey(l.categoryId, l.sizeId)} className="flex items-center gap-2 border-t border-line py-2 first:border-t-0">
                  <span className="shrink-0 text-accent"><ItemIcon itemKey={icon(l.categoryId)} size={24} /></span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate">{name(l.categoryId)}</b>
                    <span className="text-xs text-muted">{sizeLabels[l.sizeId] ?? ''}{need ? ` · need ${need}` : ''}</span>
                  </span>
                  <button type="button" className="flex size-9 items-center justify-center rounded-full border border-line" aria-label="One fewer" onClick={() => set(l.categoryId, l.sizeId, l.qty - 1)}>−</button>
                  <b className="w-6 text-center tabular-nums">{l.qty}</b>
                  <button type="button" className="flex size-9 items-center justify-center rounded-full border border-line" aria-label="One more" disabled={l.qty >= MAX_IN_CART} onClick={() => set(l.categoryId, l.sizeId, l.qty + 1)}>+</button>
                  <button type="button" className="tap ml-1 text-sm text-bad underline" onClick={() => set(l.categoryId, l.sizeId, 0)} aria-label={`Remove ${name(l.categoryId)} from cart`}>Remove</button>
                </li>
              );
            })}
          </ul>
          {lines.length === 0 && <p className="py-3 text-center text-muted">The cart is empty.</p>}
          {lines.length > 0 && (
            <div className="flex flex-col gap-2 pt-2">
              <label className="flex flex-col gap-1 text-sm font-medium">Name (optional)
                <input className={inputCls} value={tripName} maxLength={80} placeholder={defaultOrderName()} onChange={(e) => setTripName(e.target.value)} />
              </label>
              {receiving ? (
                <>
                  <p className="text-sm font-bold">{pieces} piece{pieces === 1 ? '' : 's'} bought. What would you like to do with them?</p>
                  <ReceiveChoice total={pieces} room={room} mode={receiving} onMode={setReceiving} />
                  <div className="flex gap-2">
                    <button type="button" className={btnGhostCls} onClick={() => setReceiving(null)}>Back</button>
                    <button type="button" className={`${btnCls} flex-1 justify-center`} disabled={saving} onClick={() => received(receiving)}>{saving ? 'Saving…' : receiveButton(receiving, pieces, room)}</button>
                  </div>
                </>
              ) : (
                <>
                  <button type="button" className={btnCls} disabled={saving} onClick={() => setReceiving(defaultMode(room))}>Bought & received</button>
                  <p className="text-xs text-muted">Bought and in hand: next, add them to the closet now or later, as one shopping trip.</p>
                  <button type="button" className={btnGhostCls} disabled={saving} onClick={bought}>Mark ordered (not here yet)</button>
                </>
              )}
              <div className="flex justify-between">
                <button type="button" className="tap text-sm text-bad underline" onClick={clearCart}>Clear cart</button>
                <button type="button" className={btnGhostCls} onClick={() => setShowCart(false)}>Close</button>
              </div>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}

/** For anything not on the list (no goal for it, or beyond it): pick an item type and size, then set how many are in the cart. */
function AddOther({ types, sizes, onPick, initialCat = '', initialSize = '' }: { types: Record<string, TypeInfo>; sizes: { sizeId: string; label: string }[]; onPick: (categoryId: string, sizeId: string) => void; initialCat?: string; initialSize?: string }) {
  const [cat, setCat] = useState(initialCat);
  const [size, setSize] = useState(initialSize);
  // Item types under their group headings, in the closet's own order (types arrive sorted by group, then type).
  const grouped = Object.entries(types).reduce<Map<string, [string, TypeInfo][]>>((m, e) => m.set(e[1].group, [...(m.get(e[1].group) ?? []), e]), new Map());
  return (
    <div className="flex flex-col gap-3">
      <select className={inputCls} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Item type">
        <option value="">Item type…</option>
        {[...grouped.entries()].map(([g, list]) => (
          <optgroup key={g} label={g}>
            {list.map(([id, t]) => <option key={id} value={id}>{t.name}</option>)}
          </optgroup>
        ))}
      </select>
      <select className={inputCls} value={size} onChange={(e) => setSize(e.target.value)} aria-label="Size">
        <option value="">Size…</option>
        {sizes.map((z) => <option key={z.sizeId} value={z.sizeId}>{z.label}</option>)}
      </select>
      <button type="button" className={btnCls} disabled={!cat || !size} onClick={() => onPick(cat, size)}>Choose how many</button>
    </div>
  );
}

/** −/+ for how many of one need are in the cart, labelled so it is clear the cart is what changes. */
export function CartStepper({ label, n, onChange }: { label: string; n: number; onChange: (n: number) => void }) {
  const b = 'flex size-9 items-center justify-center rounded-full border border-line bg-surface text-lg font-bold text-accent disabled:opacity-40';
  return (
    <span className="flex shrink-0 flex-col items-center">
      <span className={`text-xs font-semibold uppercase tracking-wide ${n ? 'text-accent' : 'text-muted'}`} aria-hidden="true">🛒 In cart</span>
      <span className="flex items-center gap-1.5" role="group" aria-label={`${label} in the cart`}>
        <button type="button" className={b} aria-label={`Take one ${label} out of the cart`} disabled={n === 0} onClick={() => onChange(n - 1)}>−</button>
        <output className="w-6 text-center font-bold tabular-nums" aria-live="polite">{n}</output>
        <button type="button" className={b} aria-label={`Add one ${label} to the cart`} disabled={n >= MAX_IN_CART} onClick={() => onChange(n + 1)}>+</button>
      </span>
    </span>
  );
}

/** Need with each child's share by initial ("Need [J]2 [D]3"), or Covered; nothing without a goal. */
export function NeedBadge({ need, split, hasGoal }: { need: number; split?: { initial: string; name: string; n: number; tone: number | string }[]; shared?: boolean; hasGoal: boolean }) {
  if (!hasGoal) return <span className="rounded-full bg-line px-2 py-0.5 font-semibold">No goal</span>;
  if (need <= 0) return <span className="rounded-full bg-good-soft px-2 py-0.5 font-bold text-good">Covered</span>;
  const parts = split?.filter((x) => x.n > 0) ?? [];
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-warn-soft py-0.5 pl-2 pr-1.5 font-bold text-warn" aria-label={`Need ${need}${parts.length ? `: ${parts.map((x) => `${x.name} ${x.n}`).join(', ')}` : ''}`}>
      <span>Need</span>
      {/* Always the total, then whose it is. Each child's share is in the row's sheet. */}
      <span className="tabular-nums">{need}</span>{parts.length > 0 && <span className={initialsCls}>{parts.map((x) => <Initial key={x.initial + x.name} letter={x.initial} name={x.name} tone={x.tone} />)}</span>}
    </span>
  );
}
