import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { getContext } from '@/lib/context';
import { nowSizeOf } from '@/lib/size-months';
import { initialOf, loadHousehold } from '@/lib/household-data';
import { CopyButton } from '@/components/copy-button';
import { FormMessage } from '@/components/form-message';
import { NoChild } from '@/components/no-child';
import { sizeName } from '@/lib/db';
import { canWear, countsTowardSize, incomingFor, poolTotals, spansOverlap, type GoalProgress } from '@/lib/domain';
import { currentUrl } from '@/lib/back';
import { GroupPick, NeedsCart } from '@/components/needs-cart';
import { NavSelect } from '@/components/nav-select';
import { Crown, PremiumLock, PremiumPreview } from '@/components/premium';
import { TripCard } from '@/components/trip-card';
import { ReceiveOrder } from '@/components/receive-order';
import { LocalDay, LocalTime } from '@/components/local-time';
import { closetRoom, loadOpenOrders, loadParked } from '@/lib/orders-data';
import { ParkedList } from '@/components/parked-list';
import { OrderTitle } from '@/components/order-title';
import { loadHistory } from '@/lib/history-data';
import { loadSizeMonths } from '@/lib/size-months';
import { ShowMoreList } from '@/components/show-more-list';
import { loadTrips } from '@/lib/trips-data';
import { iconForType } from '@/lib/item-icons';
import { OrderMenu } from '@/components/order-menu';
import { btnGhostCls, inputCls } from '@/components/ui';
import { copyGoals } from '../goals/actions';
import { gapFor } from '@/lib/goal-gap-data';
import { GoalGapCard } from '@/components/goal-gap-card';
import { reviewedGoalReminder } from '../reminder-actions';

export const metadata: Metadata = { title: 'Shopping' };

type Tab = 'need' | 'orders' | 'history';

export default async function ShoppingPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; trip?: string; tab?: string; mode?: string; all?: string; size?: string; kid?: string; when?: string; review?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <NoChild />;
  const child = ctx.active;
  const tab: Tab = sp.tab === 'orders' || sp.tab === 'history' ? sp.tab : 'need';
  // On Need: Shop (the cart) or Goals (the same list, every goal, −/+ changes the goal).
  const mode = tab === 'need' && sp.mode === 'goals' ? 'goals' : 'shop';
  const showAll = mode === 'goals' && sp.all === '1';
  // Need: all children (default) or one, by pill.
  const kidF = ctx.children.length > 1 ? ctx.children.find((c) => c.id === sp.kid) : undefined;
  const here = currentUrl('/shopping', { tab: tab === 'need' ? undefined : tab, mode: mode === 'goals' ? 'goals' : undefined, all: showAll ? '1' : undefined, kid: kidF?.id });
  const needHref = (o: { mode?: string; kid?: string | null; all?: boolean; when?: string }) => {
    const p = new URLSearchParams();
    const m = o.mode ?? (mode === 'goals' ? 'goals' : '');
    if (m) p.set('mode', m);
    const k = o.kid === undefined ? kidF?.id : o.kid;
    if (k) p.set('kid', k);
    const w = o.when ?? sp.when;
    if (w && w !== '3' && m !== 'goals') p.set('when', w);
    if (o.all ?? showAll) p.set('all', '1');
    const q = p.toString();
    return q ? `/shopping?${q}` : '/shopping';
  };

  // One shopping list for the household: the shared closet against every child's goals (see householdProgress).
  const [h, orders, months, parked, room] = await Promise.all([loadHousehold(ctx), loadOpenOrders(ctx, ctx.children.map((c) => c.id)), loadSizeMonths(ctx), loadParked(ctx), closetRoom(ctx)]);
  // Received, not in closet, kept with its own order: open orders show it in their card; orders that have all arrived
  // (and in-store buys, which have no order) get a card of their own.
  const openIds = new Set(orders.map((o) => o.id));
  const parkedOf = (orderId: string) => parked.filter((p) => p.orderId === orderId);
  const parkedOnly = [...parked.filter((p) => !p.orderId || !openIds.has(p.orderId)).reduce((m, p) => {
    const key = p.orderId ?? 'store';
    const g = m.get(key) ?? { key, name: p.orderName ?? 'Bought in store', at: p.orderedAt, rows: [] as typeof parked };
    g.rows.push(p);
    return m.set(key, g);
  }, new Map<string, { key: string; name: string; at: string | null; rows: typeof parked }>()).values()];
  const firstParked = parkedOnly[0]?.key;
  const parkedRow = (p: (typeof parked)[number]) => ({ item: p.item, typeName: typeName(p.categoryId), sizeLabel: sizeOf(p.sizeId), icon: iconForType(ctx.catById.get(p.categoryId)), parked: p.parked });
  const parkedBy = Object.fromEntries(parked.reduce((m, p) => m.set(`${p.categoryId}|${p.sizeId}`, (m.get(`${p.categoryId}|${p.sizeId}`) ?? 0) + p.parked), new Map<string, number>()));
  const shopRowsT = h.shopRows;
  // Just received (a Receive, or Bought & received in the cart): offer to add photos for that trip.
  const tripId = sp.trip && /^[0-9a-f-]{36}$/i.test(sp.trip) ? sp.trip : undefined;
  const justReceived = tripId ? (await loadTrips(ctx, ctx.children.map((c) => c.id), tripId))[0] : undefined;
  // Goals mode edits the active child's goals; Shop adds up every child's.
  // The child Goals tools (survey, copy goals) work on: the one picked by pill, else the only child.
  const goalChild = kidF ?? child;
  const goals = h.goals.filter((g) => g.childId === goalChild.id);
  const inventory = h.items;
  const visibleIds = new Set(ctx.categories.map((c) => c.id));
  // Each child's goals from their own current size up.
  const live = h.progress.filter((p) => visibleIds.has(p.categoryId) && p.size >= (ctx.sizesOf.get(p.childId)?.from ?? 0) && (!kidF || p.childId === kidF.id));
  const kidOrder = new Map(ctx.children.map((c, i) => [c.id, i]));
  // Item type order as in Settings: by item category, then the type's own order.
  const groupOrder = new Map(ctx.groups.map((g, i) => [g.id, i]));
  const catOrder = (id: string) => { const c = ctx.catById.get(id); return (groupOrder.get(c?.group_id ?? '') ?? 99) * 10000 + (c?.sort_order ?? 0); };
  // One line per item type and size. Children in the size at the same time add up; at different times the closet only has
  // to cover the biggest need (see poolTotals).
  const byLine = new Map<string, GoalProgress[]>();
  for (const p of live) byLine.set(`${p.categoryId}|${p.size}`, [...(byLine.get(`${p.categoryId}|${p.size}`) ?? []), p]);
  // Shop's time filter: Now, within 3 months (the default), within 6 months, or All. Each includes everything sooner. Only the
  // children who are in a size by then count toward its line: a younger child reaching 12-18M in February is not part of
  // what 12-18M needs now. The current size starts today; with no dates known, a child counts as now.
  const today = new Date().toISOString().slice(0, 10);
  const WHEN = [['now', 'Now', 0], ['3', '3 months', 3], ['6', '6 months', 6], ['all', 'All', null]] as const;
  // The time filter is Premium; the free plan shows the current size and the next (see inTime).
  const whenKey = !ctx.plan.premium ? 'all' : WHEN.some(([k]) => k === sp.when) ? sp.when! : '3';
  const whenMonths = WHEN.find(([k]) => k === whenKey)![2];
  const cutoff = (() => {
    if (whenMonths === null || mode === 'goals') return '9999-12-31';
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + whenMonths);
    return d.toISOString().slice(0, 10);
  })();
  // Free plan: one size ahead, the size each child wears now and the next one. Premium chooses a time window instead.
  const freeLimit = new Map(ctx.children.map((c) => { const n = nowSizeOf(ctx, h.spans, c.id, today); return [c.id, n === null ? Infinity : n + 1] as const; }));
  const inTime = (p: GoalProgress) => ctx.plan.premium
    ? (h.spans.get(p.childId)?.[p.size]?.start ?? today) <= cutoff
    : mode === 'goals' || p.size <= (freeLimit.get(p.childId) ?? Infinity);
  const pooled = new Map<string, { categoryId: string; size: number; target: number; owned: number; incoming: number; remaining: number; shared: boolean; split: { initial: string; name: string; n: number; tone: string }[] }>();
  for (const [k, all] of byLine) {
    const rows = all.filter(inTime);
    if (!rows.length) continue;
    const t = poolTotals(rows);
    // Whose need it is, by initial, when there is more than one child.
    const split = ctx.children.length > 1
      ? rows.filter((p) => p.remaining > 0).map((p) => { const name = ctx.children.find((c) => c.id === p.childId)?.name ?? ''; return { initial: initialOf(name), name, n: p.remaining, tone: ctx.toneOf.get(p.childId) ?? 'sage' }; })
      : [];
    pooled.set(k, { categoryId: rows[0].categoryId, size: rows[0].size, ...t, split });
  }
  const gaps = [...pooled.values()].filter((p) => p.remaining > 0).sort((a, b) => a.size - b.size || b.remaining - a.remaining);
  // Shop also lists goals that are covered, folded away under each section (see NeedsCart).
  const covered = [...pooled.values()].filter((p) => p.remaining === 0 && p.target > 0);
  const history = tab === 'history' ? await loadHistory(ctx, ctx.children.map((c) => c.id), 200) : [];

  // Plain text for pasting into a note or message: what is still to buy, from the gaps and from list entries not yet ordered.
  const loose = shopRowsT.filter((s) => s.status === 'needed' && !s.order_id);
  const wanted = [
    ...gaps.map((g) => ({ n: g.remaining, type: ctx.catById.get(g.categoryId)?.name ?? 'Item', size: ctx.sizeByOrder.get(g.size), who: g.split.length ? g.split.map((x) => `${x.name} ${x.n}`).join(', ') : '' })),
    ...loose.map((s) => ({ n: s.quantity_needed, type: ctx.catById.get(s.category_id)?.name ?? 'Item', size: ctx.sizeById.get(s.size_id), who: '' })),
  ];
  const listText = wanted.map((w) => `${w.n}× ${w.type}, size ${w.size ? sizeName(w.size) : '?'}${w.who ? ` (${w.who})` : ''}`).join('\n');

  const typeName = (id: string) => ctx.catById.get(id)?.name ?? 'Item';
  const sizeOf = (id: string) => { const z = ctx.sizeById.get(id); return z ? sizeName(z) : ''; };
  // One row of tabs: Shop and Goals are the two views of what is needed, then Orders and History.
  const tabs: { key: string; label: React.ReactNode; href: string; on: boolean }[] = [
    { key: 'shop', label: 'Shop', href: needHref({ mode: '', all: false }), on: tab === 'need' && mode === 'shop' },
    { key: 'goals', label: 'Goals', href: needHref({ mode: 'goals' }), on: tab === 'need' && mode === 'goals' },
    { key: 'orders', label: orders.length + parkedOnly.length
      ? <span className="relative inline-flex items-center">Orders<span aria-hidden="true" className="absolute -right-2.5 -top-0.5 size-2 rounded-full bg-bad" /><span className="sr-only">, open orders</span></span>
      : 'Orders', href: '/shopping?tab=orders', on: tab === 'orders' },
    { key: 'history', label: ctx.plan.premium ? 'History' : <span className="inline-flex items-center gap-1">History <Crown /></span>, href: '/shopping?tab=history', on: tab === 'history' },
  ];
  const allSizes = ctx.sizes.map((z) => ({ sizeId: z.id, label: sizeName(z) }));
  const types = ctx.categories.map((c) => ({ id: c.id, name: c.name, icon: iconForType(c), group: c.grp }));
  // Goals mode: the picked child's goals, or with Everyone, every child's (each row marked with their initial), from each
  // child's own size up. With Show all, every item type in those sizes (or the current and next size when there are none).
  const goalKids = kidF ? [kidF] : ctx.everyone ? ctx.children : [child];
  const many = ctx.children.length > 1;
  const goalRows = mode !== 'goals' ? [] : goalKids.flatMap((kid) => {
    const from = ctx.sizesOf.get(kid.id)?.from ?? 0;
    const wears = ctx.kids.find((k) => k.id === kid.id)?.wears ?? 'any';
    const theirs = h.goals.filter((g) => g.childId === kid.id);
    const who = ctx.children.length > 1 ? { id: kid.id, initial: initialOf(kid.name), name: kid.name, tone: ctx.toneOf.get(kid.id) ?? 0 } : undefined;
    const rowFor = (categoryId: string, order: number, target: number | null) => {
      const z = ctx.sizeByOrder.get(order)!;
      // A goal's share of the shared closet; for an item type with no goal, everything this child could wear.
      const share = h.progress.find((p) => p.childId === kid.id && p.categoryId === categoryId && p.size === order);
      const owned = share ? share.owned : inventory.filter((i) => i.categoryId === categoryId && countsTowardSize(i, order) && canWear(wears, i.gender)).reduce((t, i) => t + i.quantity, 0);
      const incoming = share ? share.incoming : incomingFor(h.shopping.map((x) => ({ ...x, childId: kid.id })), kid.id, categoryId, order);
      const need = Math.max(0, (target ?? 0) - owned - incoming);
      return { categoryId, sizeId: z.id, sizeOrder: order, sizeLabel: sizeName(z), months: many ? undefined : months[order], goal: target ?? 0, owned, incoming, need, tracked: target !== null, who,
        split: who && need > 0 ? [{ initial: who.initial, name: who.name, n: need, tone: who.tone }] : undefined };
    };
    const sizes = [...new Set(theirs.filter((g) => g.size >= from).map((g) => g.size))].sort((a, b) => a - b);
    const shownSizes = sizes.length ? sizes : [from, from + 1].filter((o) => ctx.sizeByOrder.has(o));
    return showAll
      ? shownSizes.flatMap((o) => ctx.categories.map((c) => rowFor(c.id, o, theirs.find((g) => g.categoryId === c.id && g.size === o)?.target ?? null)))
      : theirs.filter((g) => g.size >= from && visibleIds.has(g.categoryId)).map((g) => rowFor(g.categoryId, g.size, g.target));
  });
  // With several children: one line per item type and size, showing the household's goal (the biggest need among children
  // who wear the size at different times, the sum for children in it at the same time). Tapping it opens a stepper for every
  // child who has not outgrown the size, even at zero.
  type Who = { id: string; initial: string; name: string; tone: number | string };
  type GoalRow_ = (typeof goalRows)[number] & { members?: { who: Who; goal: number; tracked: boolean; months?: string }[]; shared?: boolean };
  const whoOf = (id: string): Who => { const c = ctx.children.find((x) => x.id === id)!; return { id, initial: initialOf(c.name), name: c.name, tone: ctx.toneOf.get(id) ?? 0 }; };
  const notPast = (id: string, order: number) => (ctx.sizesOf.get(id)?.from ?? 0) <= order;
  /** Children in a size at the same time (a chain of overlapping months), whatever their goals: the sheets group by this. */
  const togetherIn = (ids: string[], order: number) => {
    const chains: string[][] = [];
    for (const id of ids) {
      const span = h.spans.get(id)?.[order];
      const touching = chains.filter((ch) => ch.some((x) => spansOverlap(h.spans.get(x)?.[order], span)));
      for (const ch of touching) chains.splice(chains.indexOf(ch), 1);
      chains.push([id, ...touching.flat()]);
    }
    return new Map(chains.flatMap((ch) => ch.map((id) => [id, [...ch].sort().join(',')] as const)));
  };
  const merged: GoalRow_[] = [];
  for (const r of goalRows) {
    if (kidF || !many || !r.who) { merged.push(r); continue; }
    if (merged.some((x) => x.categoryId === r.categoryId && x.sizeOrder === r.sizeOrder)) continue;
    const rows = h.progress.filter((p) => p.categoryId === r.categoryId && p.size === r.sizeOrder && notPast(p.childId, r.sizeOrder));
    const t = poolTotals(rows);
    const ownedAny = goalRows.filter((x) => x.categoryId === r.categoryId && x.sizeOrder === r.sizeOrder).reduce((m, x) => Math.max(m, x.owned), 0);
    const kids = ctx.children.filter((c) => notPast(c.id, r.sizeOrder));
    const together = togetherIn(kids.map((c) => c.id), r.sizeOrder);
    const members = kids.map((c) => {
      const g = h.goals.find((x) => x.childId === c.id && x.categoryId === r.categoryId && x.size === r.sizeOrder);
      return { who: whoOf(c.id), goal: g?.target ?? 0, tracked: g !== undefined, months: h.spans.get(c.id)?.[r.sizeOrder]?.label, start: h.spans.get(c.id)?.[r.sizeOrder]?.start,
        pool: h.progress.find((p) => p.childId === c.id && p.categoryId === r.categoryId && p.size === r.sizeOrder)?.pool, together: together.get(c.id) };
    });
    merged.push({
      ...r, who: undefined, members, shared: t.shared,
      goal: t.target, tracked: members.some((m) => m.tracked), owned: rows.length && t.target > 0 ? t.owned : ownedAny, incoming: t.incoming, need: t.remaining,
      split: rows.filter((p) => p.remaining > 0).map((p) => { const w = whoOf(p.childId); return { initial: w.initial, name: w.name, n: p.remaining, tone: w.tone }; }),
    });
  }
  const goalList = merged.sort((a, b) => catOrder(a.categoryId) - catOrder(b.categoryId) || a.sizeOrder - b.sizeOrder || (kidOrder.get(a.who?.id ?? '') ?? 0) - (kidOrder.get(b.who?.id ?? '') ?? 0));
  // Each child's expected months in each size they have not outgrown, for labelling sizes when there are several children.
  // Children with the same months (twins) share one label.
  const monthsBy: Record<number, { who: Who[]; label: string }[]> = many
    ? Object.fromEntries(ctx.sizes.map((z) => {
      const out: { who: Who[]; label: string }[] = [];
      for (const c of ctx.children) {
        const sp = h.spans.get(c.id)?.[z.sort_order];
        if ((kidF && c.id !== kidF.id) || !notPast(c.id, z.sort_order) || !sp) continue;
        const same = out.find((x) => x.label === sp.label);
        if (same) same.who.push(whoOf(c.id)); else out.push({ who: [whoOf(c.id)], label: sp.label });
      }
      return [z.sort_order, out];
    }))
    : {};
  const copyFrom = ctx.sizes.filter((z) => goals.some((g) => g.size === z.sort_order && g.target > 0));
  const menuItem = 'rounded-lg px-3 py-2.5 hover:bg-accent-soft';

  // Goals: sizes a child will wear with no goals below sizes that have some (a younger sibling's copied goals, say).
  const gaps_ = mode !== 'goals' ? [] : (await Promise.all(goalKids.map(async (kid) => ({ kid, info: await gapFor(ctx, kid.id) }))))
    .filter((x): x is { kid: (typeof goalKids)[number]; info: NonNullable<typeof x.info> } => x.info !== null);
  // Children with the same empty sizes (twins, say) share one notice.
  const gapGroups: { kids: { id: string; name: string }[]; gap: number[]; smallest: number }[] = [];
  for (const { kid, info } of gaps_) {
    const same = gapGroups.find((g) => g.gap.join() === info.gap.join() && g.smallest === info.smallest);
    if (same) same.kids.push({ id: kid.id, name: kid.name }); else gapGroups.push({ kids: [{ id: kid.id, name: kid.name }], gap: info.gap, smallest: info.smallest });
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Shopping</h1>
        <details className="relative">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-surface text-xl leading-none [&::-webkit-details-marker]:hidden" aria-label="More shopping options">⋯</summary>
          <div className="absolute right-0 z-20 mt-2 flex w-72 flex-col gap-1 rounded-xl border border-line bg-surface p-2 text-sm shadow-lg">
            {tab === 'need' && <GroupPick />}
            {tab !== 'need' ? (
              <div className="flex flex-col gap-2 p-1">
                <span className="text-muted">Everything still to buy, as text for a note or message.</span>
                <CopyButton text={listText} label="Copy shopping list" />
              </div>
            ) : mode === 'goals' ? (
              <>
                <Link className={menuItem} href={kidF ? `/survey/start?child=${kidF.id}` : many ? '/survey?pick=1' : '/survey'}>{goals.length ? 'Retake goal survey' : 'Take goal survey'}</Link>
                <Link className={menuItem} href={needHref({ all: !showAll })}>{showAll ? 'Show only item types with goals' : 'Show all item types'}</Link>
                {copyFrom.length > 0 && (!ctx.everyone || kidF) && (
                  <form action={copyGoals} className="flex flex-col gap-2 border-t border-line px-3 pb-1 pt-3">
                    <input type="hidden" name="back" value={kidF ? `/goals?kid=${kidF.id}` : '/goals'} />
                    <input type="hidden" name="childId" value={goalChild.id} />
                    <span className="font-semibold">Copy goals</span>
                    <label className="flex items-center justify-between gap-2">From
                      <select className={`${inputCls} w-36`} name="fromSizeId" defaultValue={copyFrom[0].id}>{copyFrom.map((z) => <option key={z.id} value={z.id}>{sizeName(z)}</option>)}</select>
                    </label>
                    <label className="flex items-center justify-between gap-2">Into
                      <select className={`${inputCls} w-36`} name="sizeId" defaultValue={(ctx.sizes.find((z) => z.sort_order > copyFrom[copyFrom.length - 1].sort_order) ?? ctx.sizes[ctx.sizes.length - 1]).id}>{ctx.sizes.map((z) => <option key={z.id} value={z.id}>{sizeName(z)}</option>)}</select>
                    </label>
                    <button className={btnGhostCls} type="submit">Copy</button>
                    <span className="text-xs text-muted">Only fills item types the size has no goal for.</span>
                  </form>
                )}
              </>
            ) : (
              <div className="flex flex-col gap-2 p-1">
                <span className="text-muted">Everything still to buy, as text for a note or message.</span>
                <CopyButton text={listText} label="Copy shopping list" />
              </div>
            )}
          </div>
        </details>
      </div>
      <FormMessage error={sp.error} message={sp.ok} />
      {/* From Home's "look over goals" reminder: finish the review here. */}
      {mode === 'goals' && sp.review === '1' && sp.size && /^\d+$/.test(sp.size) && (
        <form action={reviewedGoalReminder}>
          <input type="hidden" name="ids" value={kidF?.id ?? ctx.active?.id ?? ''} />
          <input type="hidden" name="size" value={sp.size} />
          <button type="submit" className="fixed bottom-[calc(var(--nav-h,0px)+0.75rem)] right-4 z-30 flex h-12 items-center gap-1.5 rounded-full bg-accent px-5 text-sm font-bold text-accent-ink shadow-lg md:bottom-6 md:right-8">
            <span aria-hidden="true">✓</span> Looks good
          </button>
        </form>
      )}
      {justReceived && (
        <TripCard trip={justReceived} typeName={typeName} sizeName={sizeOf} back={here} prompt laterHref={here} />
      )}

      <nav aria-label="Shopping" className="grid grid-cols-4 gap-1 rounded-xl bg-line/70 p-1">
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} aria-current={t.on ? 'page' : undefined}
            className={`flex h-10 items-center justify-center whitespace-nowrap rounded-lg px-1 text-sm font-bold ${t.on ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>{t.label}</Link>
        ))}
      </nav>

      {gapGroups.map((g) => <GoalGapCard key={g.kids.map((k) => k.id).join()} kids={g.kids} gap={g.gap} smallest={g.smallest} back={kidF ? `/goals?kid=${kidF.id}` : '/goals'} />)}

      {tab === 'need' && (
        <NeedsCart
          key={mode + (showAll ? '-all' : '') + (kidF?.id ?? '') + whenKey}
          mode={mode}
          initialChip={sp.size && /^\d+$/.test(sp.size) ? sp.size : ''}
          childId={ctx.user.id}
          legacyIds={ctx.children.map((c) => c.id)}
          currentSize={ctx.currentSize}
          room={room}
          parkedBy={parkedBy}
          onlyChild={!many && ctx.children[0] ? { initial: initialOf(ctx.children[0].name), name: ctx.children[0].name, tone: ctx.toneOf.get(ctx.children[0].id) ?? 0 } : undefined}
          types={Object.fromEntries(ctx.categories.map((c) => [c.id, { name: c.name, icon: iconForType(c), group: c.grp }]))}
          sizeLabels={Object.fromEntries(ctx.sizes.map((z) => [z.id, !many && months[z.sort_order] ? `${sizeName(z)} · ${months[z.sort_order]}` : sizeName(z)]))}
          monthsBy={monthsBy}
          filters={<>
            {many && <NavSelect label="Whose" value={kidF?.id ?? ''}
              options={[{ value: '', label: 'All children', href: needHref({ kid: null }) }, ...ctx.children.map((c) => ({ value: c.id, label: c.name, href: needHref({ kid: c.id }) }))]} />}
            {mode === 'shop' && !ctx.plan.premium && (
              <PremiumLock title="Needed by" what="See what you'll need in the next 3 or 6 months, or for every size ahead, so you can buy on sale and out of season."
                className="flex h-10 w-full items-center justify-between rounded-full border border-line bg-surface px-3 text-sm">This size and next <Crown /></PremiumLock>
            )}
            {mode === 'shop' && ctx.plan.premium && <NavSelect label="Needed by" value={whenKey} base="3"
              options={[['now', 'Needed now'], ['3', 'Next 3 months'], ['6', 'Next 6 months'], ['all', 'Any time']].map(([k, l]) => ({ value: k, label: l, href: needHref({ when: k }) }))} />}
          </>}
          nowBy={many ? Object.fromEntries(ctx.sizes.map((z) => [z.sort_order, ctx.children.filter((c) => { const r = ctx.sizesOf.get(c.id); return r && r.from !== null && z.sort_order >= r.from && z.sort_order <= (r.to ?? r.from); }).map((c) => whoOf(c.id))])) : undefined}
          allSizes={allSizes}
          // Both views in item type order (Settings → Item types), then size; sections by size come out smallest first.
          list={mode === 'goals' ? goalList : [...gaps, ...covered].sort((a, b) => catOrder(a.categoryId) - catOrder(b.categoryId) || a.size - b.size).flatMap((g) => {
            const z = ctx.sizeByOrder.get(g.size);
            // With several children: each child's goal and months here, shown when the line is tapped.
            // Children in this size at the same time (a chain of overlaps), whatever their goals: the sheet groups by this.
            const kids = many ? ctx.children.filter((c) => (!kidF || c.id === kidF.id) && notPast(c.id, g.size)) : [];
            const together = togetherIn(kids.map((c) => c.id), g.size);
            const members = many ? kids.map((c) => {
              const goal = h.goals.find((x) => x.childId === c.id && x.categoryId === g.categoryId && x.size === g.size);
              const start = h.spans.get(c.id)?.[g.size]?.start ?? today;
              return { who: whoOf(c.id), goal: goal?.target ?? 0, tracked: goal !== undefined, months: h.spans.get(c.id)?.[g.size]?.label, start, later: start > cutoff,
                pool: h.progress.find((p) => p.childId === c.id && p.categoryId === g.categoryId && p.size === g.size)?.pool, together: together.get(c.id) };
            }) : undefined;
            return z ? [{ categoryId: g.categoryId, sizeId: z.id, sizeOrder: g.size, sizeLabel: sizeName(z), months: many ? undefined : months[g.size], goal: g.target, owned: g.owned, incoming: g.incoming, need: g.remaining, split: g.split, shared: g.shared, members }] : [];
          })}
        />
      )}

      {tab === 'history' && !ctx.plan.premium && (
        // History is Premium: a preview with sample entries. Orders are on every plan.
        <PremiumPreview title="History" what="See everything you bought before, by order and store trip, with the pieces and photos from each." note="Sample history">
          <ul className="text-sm">
            <li className="flex justify-between border-b border-line py-2"><span>Online order · 8 pieces</span><span>Arrived</span></li>
            <li className="flex justify-between border-b border-line py-2"><span>Store trip · 5 pieces</span><span>Received</span></li>
            <li className="flex justify-between py-2"><span>Hand-me-down bag · 12 pieces</span><span>Checked in</span></li>
          </ul>
        </PremiumPreview>
      )}
      {tab === 'orders' && (orders.length === 0 ? (parkedOnly.length > 0 ? null :
        <EmptyState icon="truck" title="Nothing on order" href="/shopping" action="Open the shopping list" />
      ) : orders.map((o) => {
        const total = o.lines.reduce((t, l) => t + l.ordered, 0);
        const got = o.lines.reduce((t, l) => t + Math.min(l.received, l.ordered), 0);
        return (
          <section key={o.id} data-del-id={o.id} className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
            {/* Folded: name, date, how much has arrived and the one next step. The pieces, rename and delete open on tap. */}
            <details className="group">
              <summary className="flex cursor-pointer list-none flex-col gap-2 [&::-webkit-details-marker]:hidden">
                <span className="flex items-baseline justify-between gap-2">
                  <b className="truncate">{o.name}</b>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted">Ordered <LocalDay iso={o.orderedAt} /><span aria-hidden="true" className="text-xl font-light leading-none transition-transform group-open:rotate-90">›</span></span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-1.5 flex-1 rounded-full bg-line"><span className="block h-1.5 rounded-full bg-accent" style={{ width: `${total ? Math.round((got / total) * 100) : 0}%` }} /></span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">{got} of {total} arrived</span>
                </span>
              </summary>
              <div className="mt-3 flex items-start justify-between gap-2 border-t border-line pt-3">
                <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted">
                  {o.lines.map((l, i) => (
                    <span key={l.item} className="inline-flex items-center gap-1">
                      {i > 0 && <span aria-hidden="true">·</span>}
                      {typeName(l.categoryId)} {sizeOf(l.sizeId)}{l.ordered > 1 ? ` ×${l.ordered}` : ''}
                    </span>
                  ))}
                </p>
                <OrderMenu orderId={o.id} name={o.name} back={here} types={types} sizes={allSizes}
                  lines={o.lines.map((l) => ({ item: l.item, categoryId: l.categoryId, typeName: typeName(l.categoryId), sizeLabel: sizeOf(l.sizeId), icon: iconForType(ctx.catById.get(l.categoryId)), ordered: l.ordered, received: l.received }))} />
              </div>
            </details>
            {parkedOf(o.id).length > 0 && <ParkedList inCard room={room} returnTo={here} rows={parkedOf(o.id).map(parkedRow)} />}
            <ReceiveOrder orderId={o.id} name={o.name} returnTo={here} wide room={room}
              lines={o.lines.filter((l) => l.ordered > l.received && ['ordered', 'partially_received'].includes(l.status)).map((l) => ({
                item: l.item, typeName: typeName(l.categoryId), sizeLabel: sizeOf(l.sizeId), icon: iconForType(ctx.catById.get(l.categoryId)), outstanding: l.ordered - l.received,
              }))} />
          </section>
        );
      }))}
      {tab === 'orders' && parkedOnly.map((g) => (
        // Below the orders still coming: ones that have all arrived but still have pieces waiting to go in the closet,
        // and in-store buys likewise.
        <section key={g.key} id={g.key === firstParked ? 'parked' : undefined} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
          <span className="flex min-w-0 flex-col">
            {g.key !== 'store' ? <OrderTitle orderId={g.key} name={g.name} back={here}><b className="[overflow-wrap:anywhere]">{g.name}</b></OrderTitle> : <b>{g.name}</b>}
            <span className="text-xs text-muted">{g.at ? <>Ordered <LocalDay iso={g.at} /> · </> : ''}all arrived</span>
          </span>
          <ParkedList inCard room={room} returnTo={here} rows={g.rows.map(parkedRow)} />
        </section>
      ))}

      {tab === 'history' && ctx.plan.premium && (
        <section className="rounded-xl border border-line bg-surface px-4 py-1">
          {history.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted">No past orders yet.</p>
          ) : (
            <ShowMoreList
              className="flex flex-col"
              items={history.map((h) => (
                <li key={h.key} className="border-t border-line py-3 first:border-t-0">
                  <p>
                    {h.kind === 'earlier'
                      ? <b>Earlier</b>
                      : <Link className="font-bold text-accent underline" href={`/shopping/history?${h.kind === 'order' ? 'o' : 't'}=${h.key.slice(2)}`}>{h.name ?? 'In store'}</Link>}{' '}
                    <span className="text-sm text-muted">· {h.kind === 'order' ? 'order' : h.kind === 'store' ? 'in store' : 'list'} · <LocalTime iso={h.at} /></span>{h.returned && <span className="text-sm font-bold text-bad"> · Returned</span>}
                  </p>
                  <p className="text-sm text-muted">
                    {h.lines.map((l, i) => {
                      const label = `${typeName(l.categoryId)} ${sizeOf(l.sizeId)}`;
                      return (
                        <span key={i}>
                          {i > 0 && ', '}
                          {l.qty > 0 && `${label}${l.qty > 1 ? ` ×${l.qty}` : ''}`}
                          {l.cancelled > 0 && <span className="line-through">{l.qty > 0 ? ` (${l.cancelled} cancelled)` : `${label}${l.cancelled > 1 ? ` ×${l.cancelled}` : ''}`}</span>}
                        </span>
                      );
                    })}
                  </p>
                </li>
              ))}
            />
          )}
        </section>
      )}
    </>
  );
}
