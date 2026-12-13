import type { Metadata } from 'next';
import { gapFor } from '@/lib/goal-gap-data';
import { GoalGapCard } from '@/components/goal-gap-card';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { getContext } from '@/lib/context';
import { NoChild } from '@/components/no-child';
import { SetupBanner } from '@/components/setup-banner';
import { btnCls, btnGhostCls } from '@/components/ui';
import { FormMessage } from '@/components/form-message';
import { sizeName } from '@/lib/db';
import { loadSizeMonths, nowSizeOf } from '@/lib/size-months';
import { reminderFor, type ReminderRow } from '@/lib/goal-reminders';
import { reviewedGoalReminder, snoozeGoalReminder } from '../reminder-actions';
import { KEPT_STATUSES, SURVEY_SIZES, canWear, poolTotals, handDowns, sizeProgress, transition, type GoalProgress } from '@/lib/domain';
import { forecastFor, loadMeasurements } from '@/lib/forecast-data';
import { TypeIcon } from '@/components/item-icon';
import { TripCard } from '@/components/trip-card';
import { loadTrips } from '@/lib/trips-data';
import { ReceiveOrder } from '@/components/receive-order';
import { LocalTime } from '@/components/local-time';
import { loadOpenOrders } from '@/lib/orders-data';
import { iconForType } from '@/lib/item-icons';
import { NeedBadge } from '@/components/needs-cart';
import { NavSelect } from '@/components/nav-select';
import { Crown } from '@/components/premium';
import { AddToCart } from '@/components/add-to-cart';
import { HandDownRows, type HandDownGroup } from '@/components/hand-down';
import { initialOf, loadHousehold } from '@/lib/household-data';
import { seasonShifts, shiftSignature } from '@/lib/season-shift';
import { dismissSeasonShift } from '../survey/actions';
import { Initial, initialsCls } from '@/components/initial';

export const metadata: Metadata = { title: 'Home' };

const monthOf = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const cardCls = 'rounded-xl border border-line bg-surface';
const headCls = 'text-xs font-semibold uppercase tracking-wide text-muted';

/** One To do row: an icon, what it is, and the one thing to do about it. */
function TodoRow({ icon, tone, title, note, action }: { icon: ReactNode; tone: 'warn' | 'accent' | 'muted'; title: ReactNode; note: ReactNode; action: ReactNode }) {
  const toneCls = tone === 'warn' ? 'bg-warn-soft text-warn' : tone === 'accent' ? 'bg-accent-soft text-accent' : 'bg-line text-muted';
  return (
    <li className="flex min-h-14 items-center gap-3 border-t border-line py-2 first:border-t-0">
      <span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${toneCls}`}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col"><b className="text-sm [overflow-wrap:anywhere]">{title}</b><span className="text-xs text-muted">{note}</span></span>
      <span className="shrink-0">{action}</span>
    </li>
  );
}

const box = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10" /></svg>;
const camera = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
const ruler = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2" /></svg>;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ trip?: string; ok?: string; error?: string; needs?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <><SetupBanner ctx={ctx} /><NoChild /></>;
  const child = ctx.active;
  const [trips, orders, months] = await Promise.all([loadTrips(ctx, ctx.children.map((c) => c.id)), loadOpenOrders(ctx, ctx.children.map((c) => c.id)), loadSizeMonths(ctx)]);
  // Just received an order from here: offer photos for it (Later leaves it in To do).
  const justReceived = sp.trip ? trips.find((t) => t.id === sp.trip) : undefined;
  const typeName = (id: string) => ctx.catById.get(id)?.name ?? 'Item';
  const sizeOf = (id: string) => { const z = ctx.sizeById.get(id); return z ? sizeName(z) : ''; };
  // The closet is shared by the household; goals are each child's, worked out together (see householdProgress).
  const [h, { data: photoRows }] = await Promise.all([loadHousehold(ctx), ctx.supabase.from('inventory_photos').select('inventory_item_id')]);
  const rawItems = h.rows;
  const pictured = new Set(((photoRows ?? []) as { inventory_item_id: string }[]).map((p) => p.inventory_item_id));
  const noPhoto = rawItems.filter((r) => !r.needs_details && !pictured.has(r.id));
  const items = h.items;
  const progress = h.progress.filter((p) => p.childId === child.id);
  // Hand-downs, when there is more than one child.
  const hd: ReturnType<typeof handDowns> = ctx.kids.length > 1 ? handDowns(items, ctx.kids) : { store: new Map(), unpack: new Map() };
  const nameOfKid = (id: string) => ctx.children.find((c) => c.id === id)?.name ?? '';
  const sizesText = (list: readonly { fitTo: number | null }[]) => [...new Set<number>(list.map((i) => i.fitTo).filter((o): o is number => o !== null))].sort((a, b) => a - b).map((o) => ctx.sizeByOrder.get(o)?.label).filter(Boolean).join(', ');
  // Each hand-down is for one child or several in the same size (twins): "Tessa and Nessa".
  const namesOf = (key: string) => { const n = key.split(',').map(nameOfKid); return n.length <= 2 ? n.join(' and ') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`; };
  const pcs = (list: readonly { quantity: number }[]) => { const n = list.reduce((t, i) => t + i.quantity, 0); return `${n} piece${n === 1 ? '' : 's'}`; };
  // Packing away and unpacking don't flip-flop: a piece is only suggested for packing away when the child grows into it more
  // than two months from now, and stored pieces are only suggested for unpacking within a month of the child's next size.
  const daysUntil = (iso: string | undefined) => (iso ? (new Date(`${iso}T00:00:00Z`).getTime() - Date.now()) / 86400000 : null);
  const growsInAt = (kidId: string, i: { fitFrom: number | null }) => {
    const r = ctx.sizesOf.get(kidId);
    const size = Math.max(i.fitFrom ?? 0, (r?.to ?? r?.from ?? 0) + 1);
    return daysUntil(h.spans.get(kidId)?.[size]?.start);
  };
  const PACK_AFTER_DAYS = 60;
  const UNPACK_WITHIN_DAYS = 31; // a month: size dates come in whole months, and a month can be 31 days
  for (const [key, list] of hd.store) {
    const kept = list.filter((i) => key.split(',').every((id) => { const d = growsInAt(id, i); return d === null || d > PACK_AFTER_DAYS; }));
    if (kept.length) hd.store.set(key, kept); else hd.store.delete(key);
  }
  const handDownGroups: HandDownGroup[] = [
    ...[...hd.store.entries()].map(([key, list]) => ({
      key: `store:${key}`, childId: key.split(','), mode: 'store' as const, ids: list.map((i) => i.id),
      title: `${pcs(list)} nobody fits now are ahead for ${namesOf(key)}`,
      note: `${sizesText(list)}. Pack away for ${namesOf(key)}? They stay in the closet as Stored and still count toward goals.`,
    })),
    ...[...hd.unpack.entries()].map(([key, list]) => ({
      key: `unpack:${key}`, childId: key.split(','), mode: 'unpack' as const, ids: list.map((i) => i.id),
      title: `${list.length === 1 && list[0].quantity === 1 ? '1 stored piece fits' : `${pcs(list).replace('piece', 'stored piece')} fit`} ${namesOf(key)} now`,
      note: `${sizesText(list)}. Take them out so they show as in use?`,
    })),
  ];
  const noFit = items.filter((i) => KEPT_STATUSES.includes(i.status) && i.fitFrom === null && !i.fitOverride).length;

  // Now cards: one per child shown (every child for Everyone, else the picked one).
  const shownKids = ctx.everyone ? ctx.children : [child];
  const nowCards = await Promise.all(shownKids.map(async (kid) => {
    const cur = ctx.sizesOf.get(kid.id)?.from ?? null;
    const curTo = ctx.sizesOf.get(kid.id)?.to ?? null;
    const f = kid.birth_date && kid.growth_reference ? forecastFor(ctx, await loadMeasurements(ctx, kid.id), 12, kid) : null;
    const t = f ? transition(f, 0) : null;
    const nextOrder = curTo === null || curTo + 1 >= ctx.sizes.length ? null : curTo + 1;
    return {
      kid, cur, f, t,
      curSize: cur === null ? null : ctx.sizeByOrder.get(cur),
      comp: cur === null ? null : sizeProgress(h.progress, kid.id, cur),
      nextSize: t?.next ? ctx.sizeByOrder.get(t.next.size) : nextOrder === null ? null : ctx.sizeByOrder.get(nextOrder),
      months: kid.id === child.id ? months : await loadSizeMonths(ctx, kid),
    };
  }));
  // Gaps in what each child wears now (their current size range), then in their next size, added up across children
  // (each line shows each child's share by initial).
  const source: GoalProgress[] = ctx.everyone ? h.progress : progress;
  type Gap = { categoryId: string; size: number; target: number; owned: number; incoming: number; remaining: number; shared: boolean; split: { id: string; n: number }[] };
  const bucket = (pick: (p: GoalProgress) => boolean) => {
    // Children in a size at the same time add up; at different times the closet covers the biggest need (see poolTotals).
    const lines = new Map<string, GoalProgress[]>();
    for (const p of source.filter(pick)) lines.set(`${p.categoryId}|${p.size}`, [...(lines.get(`${p.categoryId}|${p.size}`) ?? []), p]);
    const pooled = new Map<string, Gap>();
    for (const [k, rows] of lines) {
      const t = poolTotals(rows);
      pooled.set(k, { categoryId: rows[0].categoryId, size: rows[0].size, target: t.target, owned: t.owned, incoming: t.incoming, remaining: t.remaining, shared: t.shared, split: rows.filter((p) => p.remaining > 0).map((p) => ({ id: p.childId, n: p.remaining })) });
    }
    const all = [...pooled.values()].filter((g) => g.remaining > 0).sort((x, y) => y.remaining - x.remaining || x.size - y.size);
    const target = [...pooled.values()].reduce((t, g) => t + g.target, 0);
    return { all, target };
  };
  const range = (id: string) => ctx.sizesOf.get(id) ?? { from: null, to: null };
  const anyGoals = source.some((p) => p.target > 0);
  // Top needs, by when they're needed (as Shop's filter): Now, the next 3 months (default), 6 months, or any time. A child
  // counts toward a size once they're in it by then; the current size starts today.
  const WHEN: [string, string, number | null][] = [['now', 'Needed now', 0], ['3', 'Next 3 months', 3], ['6', 'Next 6 months', 6], ['all', 'Any time', null]];
  const when = WHEN.find(([k]) => k === sp.needs) ?? WHEN[1];
  const today = new Date().toISOString().slice(0, 10);
  const cutoff = (() => { if (when[2] === null) return '9999-12-31'; const d = new Date(`${today}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + when[2]); return d.toISOString().slice(0, 10); })();
  const allNeeds = bucket((p) => { const r = range(p.childId); return r.from !== null && p.size >= r.from && (h.spans.get(p.childId)?.[p.size]?.start ?? today) <= cutoff; }).all;
  const topNeeds = allNeeds.slice(0, 5);
  // Unpack soon: stored pieces that fit a child's next size, so they come out before buying more.
  const unpackEach = nowCards.flatMap(({ kid, t }) => {
    const r = range(kid.id);
    if (r.from === null) return [];
    const next = (r.to ?? r.from) + 1;
    // Only close to the move: within a month of the next size (no dates known: as before).
    const d = daysUntil(h.spans.get(kid.id)?.[next]?.start ?? t?.next?.date);
    if (d !== null && d > UNPACK_WITHIN_DAYS) return [];
    const wears = ctx.kids.find((k) => k.id === kid.id)?.wears ?? 'any';
    const list = items.filter((i) => i.status === 'stored' && i.fitFrom !== null && i.fitTo !== null && i.fitFrom <= next && next <= i.fitTo && canWear(wears, i.gender));
    const n = list.reduce((s, i) => s + i.quantity, 0);
    return n ? [{ kid, n, next, when: t?.next ? monthOf(t.next.date) : null, ids: list.map((i) => i.id).sort().join(',') }] : [];
  });
  // Children moving up to the same size with the same stored pieces (twins) share one row.
  const unpackSoon: { kids: (typeof unpackEach)[number]['kid'][]; n: number; next: number; when: string | null; ids: string }[] = [];
  for (const u of unpackEach) {
    const same = unpackSoon.find((x) => x.next === u.next && x.ids === u.ids);
    if (same) same.kids.push(u.kid); else unpackSoon.push({ kids: [u.kid], n: u.n, next: u.next, when: u.when, ids: u.ids });
  }
  // Goal reminders (see lib/goal-reminders): for each child, the size after the one they wear now. Set its goals right after
  // moving up (with Remind me later), or look them over a month before the move.
  const [{ data: remRows }, { data: goalStamps }] = await Promise.all([
    ctx.supabase.from('goal_reminders').select('child_id, size_order, snoozed_until, reviewed_at').in('child_id', shownKids.map((k) => k.id)),
    ctx.supabase.from('wardrobe_goals').select('child_id, size_id, updated_at').in('child_id', shownKids.map((k) => k.id)).gt('target_quantity', 0),
  ]);
  const changedAt = new Map<string, string>();
  for (const g of (goalStamps ?? []) as { child_id: string; size_id: string; updated_at: string }[]) {
    const k = `${g.child_id}:${ctx.orderOf.get(g.size_id)}`;
    const d = g.updated_at.slice(0, 10);
    if (!changedAt.has(k) || changedAt.get(k)! < d) changedAt.set(k, d);
  }
  // Sizes a child will wear with no goals below sizes that have some (a younger sibling's copied goals, say); twins share one.
  const gapKids = (await Promise.all((ctx.everyone ? ctx.children : [child]).map(async (kid) => ({ kid, info: await gapFor(ctx, kid.id) }))))
    .flatMap(({ kid, info }) => (info ? [{ kid, info }] : []));
  const gapGroups: { kids: { id: string; name: string }[]; gap: number[]; smallest: number }[] = [];
  for (const { kid, info } of gapKids) {
    const same = gapGroups.find((g) => g.gap.join() === info.gap.join() && g.smallest === info.smallest);
    if (same) same.kids.push({ id: kid.id, name: kid.name }); else gapGroups.push({ kids: [{ id: kid.id, name: kid.name }], gap: info.gap, smallest: info.smallest });
  }
  const inGap = (id: string, size: number) => gapKids.some((x) => x.kid.id === id && x.info.gap.includes(size));
  const noGoalIds = new Set((ctx.everyone ? ctx.children : [child]).filter((c) => !h.goals.some((g) => g.childId === c.id && g.target > 0)).map((c) => c.id));
  const soon = shownKids.flatMap((kid) => {
    if (noGoalIds.has(kid.id)) return []; // the general "Set goals" To do covers it
    const now = nowSizeOf(ctx, h.spans, kid.id, today);
    if (now === null) return [];
    const size = now + 1;
    if (!SURVEY_SIZES.includes(size) || inGap(kid.id, size)) return []; // the empty-sizes To do covers it
    const date = h.spans.get(kid.id)?.[size]?.start ?? null;
    const hasGoals = h.goals.some((g) => g.childId === kid.id && g.size === size && g.target > 0);
    const row = ((remRows ?? []) as ReminderRow[]).find((r) => r.child_id === kid.id && r.size_order === size);
    const kind = reminderFor({ today, moveDate: date, hasGoals, goalsChanged: changedAt.get(`${kid.id}:${size}`) ?? null, row });
    return kind ? [{ kid, size, date, has: kind === 'review' }] : [];
  });
  // Children with no goals yet: a To do each.
  const noGoals = (ctx.everyone ? ctx.children : [child]).filter((c) => !h.goals.some((g) => g.childId === c.id && g.target > 0));
  const kidName = (id: string) => ctx.children.find((c) => c.id === id)?.name ?? '';
  // Children moving up to the same size in the same month (twins) share one To do.
  const soonGroups: { kids: (typeof ctx.children)[number][]; size: number; month: string; has: boolean }[] = [];
  for (const x of soon) {
    const month = x.date ? monthOf(x.date) : '';
    const g = soonGroups.find((y) => y.size === x.size && y.month === month && y.has === x.has);
    if (g) g.kids.push(x.kid); else soonGroups.push({ kids: [x.kid], size: x.size, month, has: x.has });
  }
  const names = (ks: readonly { name: string }[]) => (ks.length <= 2 ? ks.map((k) => k.name).join(' and ') : `${ks.slice(0, -1).map((k) => k.name).join(', ')} and ${ks[ks.length - 1].name}`);
  const Initials = ({ kids: ks }: { kids: readonly { id: string; name: string }[] }) => (
    <span className={initialsCls}>{ks.map((k) => <Initial key={k.id} letter={initialOf(k.name)} name={k.name} tone={ctx.toneOf.get(k.id) ?? 0} size={ks.length > 1 ? undefined : 'md'} />)}</span>
  );
  const todo = orders.length + trips.filter((x) => x.id !== justReceived?.id).length + (noPhoto.length ? 1 : 0) + (noFit ? 1 : 0) + (noGoals.length ? 1 : 0) + gapGroups.length + soon.length + handDownGroups.length + unpackSoon.length;

  return (
    <>
      <SetupBanner ctx={ctx} />
      <h1 className="sr-only">Home</h1>
      {/* Trial reminders: 3 days before it ends and on the last day (no email yet). */}
      {ctx.plan.tier === 'trial' && ctx.plan.trialDaysLeft !== null && ctx.plan.trialDaysLeft <= 3 && (
        <Link href="/settings?s=plan" className="flex items-center justify-between gap-3 rounded-xl border border-[#EF9F27] bg-[#FAEEDA] px-4 py-3 text-sm text-[#633806]">
          <span className="flex items-center gap-2"><Crown /><span><b>{ctx.plan.trialDaysLeft <= 1 ? 'Your Premium trial ends today.' : `Your Premium trial ends in ${ctx.plan.trialDaysLeft} days.`}</b> Nothing is deleted after it ends.</span></span>
          <span className="shrink-0 font-bold">See plans ›</span>
        </Link>
      )}
      <FormMessage error={sp.error} message={sp.ok} />

      {/* A new measurement moved a size into different weather: its goals (seasonal clothes too) were planned for the old months. */}
      {ctx.children.map((kid) => {
        const spans = h.spans.get(kid.id);
        const shifts = seasonShifts(kid.survey_answers, spans, ctx.settings.monthClasses);
        if (!shifts.length || !spans) return null;
        return (
          <section key={`moved-${kid.id}`} className={`${cardCls} flex flex-col gap-2 px-4 py-3`}>
            <h2 className="font-bold">{kid.name}&apos;s sizes have moved</h2>
            <ul className="text-sm">
              {shifts.map((x) => <li key={x.size}><b>{x.label}</b> is now {x.now} <span className="text-muted">(was {x.was})</span></li>)}
            </ul>
            <p className="text-sm text-muted">The goals for {shifts.length === 1 ? 'this size were' : 'these sizes were'} planned for the old months. Check the seasonal clothes and update the goals for the new ones.</p>
            <div className="flex flex-wrap items-center gap-3">
              <Link className={btnCls} href={`/survey/start?child=${kid.id}&reseason=1&why=moved&back=${encodeURIComponent('/dashboard')}`}>Update goals</Link>
              <form action={dismissSeasonShift}>
                <input type="hidden" name="child" value={kid.id} />
                <input type="hidden" name="sig" value={shiftSignature(shifts, spans)} />
                <button type="submit" className="text-sm text-muted underline">Not now</button>
              </form>
            </div>
          </section>
        );
      })}

      {items.length === 0 && (
        <div className="rounded-xl border border-dashed border-line p-6 text-center">
          <p className="mb-3 text-muted">The closet is empty. Add what {ctx.everyone ? 'the children already have' : `${child.name} already has`}, then set goals.</p>
          <Link className={btnGhostCls} href="/shopping?mode=goals">Set goals</Link>
        </div>
      )}

      {justReceived && <TripCard trip={justReceived} typeName={typeName} sizeName={sizeOf} back="/dashboard" prompt laterHref="/dashboard" />}

      {todo > 0 && (
        <section className={`${cardCls} px-4 pb-1 pt-3`}>
          <h2 className={headCls}>To do</h2>
          <ul className="mt-1">
            {orders.map((o) => (
              <TodoRow key={o.id} icon={box} tone="warn" title={o.name}
                note={<>Ordered <LocalTime iso={o.orderedAt} /> · {o.outstanding} piece{o.outstanding === 1 ? '' : 's'} on the way</>}
                action={<ReceiveOrder orderId={o.id} name={o.name} returnTo="/dashboard"
                  lines={o.lines.filter((l) => l.ordered > l.received && ['ordered', 'partially_received'].includes(l.status)).map((l) => {
                    const z = ctx.sizeById.get(l.sizeId);
                    return { item: l.item, typeName: typeName(l.categoryId), sizeLabel: z ? sizeName(z) : '', icon: iconForType(ctx.catById.get(l.categoryId)), outstanding: l.ordered - l.received };
                  })} />} />
            ))}
            {trips.filter((x) => x.id !== justReceived?.id).slice(0, 4).map((x) => (
              <TodoRow key={x.id} icon={camera} tone="accent" title={x.name ?? 'Shopping trip'}
                note={`${x.pieces} piece${x.pieces === 1 ? '' : 's'} need${x.pieces === 1 ? 's' : ''} photos and details`}
                action={<Link className="text-sm font-semibold text-accent" href={`/closet/bulk?trip=${x.id}&back=%2Fdashboard`}>Add details</Link>} />
            ))}
            {noPhoto.length > 0 && (
              <TodoRow icon={camera} tone="muted" title={`${noPhoto.length} item${noPhoto.length === 1 ? '' : 's'} without a photo`}
                note={noPhoto.slice(0, 3).map((r) => typeName(r.category_id)).join(', ') + (noPhoto.length > 3 ? ', and more' : '')}
                action={<Link className="text-sm font-semibold text-accent" href="/closet/add-photos?back=%2Fdashboard">Add photos</Link>} />
            )}
            {soonGroups.map(({ kids: ks, size, month, has }) => (
              <TodoRow key={`soon-${size}-${has}-${month}`} icon={<Initials kids={ks} />} tone="accent"
                title={`${has ? 'Look over' : 'Set'} ${names(ks)}’s ${ctx.sizeByOrder.get(size)?.label} goals`}
                note={month ? `${ks.length > 1 ? 'They move' : `${ks[0].name} moves`} up around ${month}` : 'The next size up'}
                action={
                  <span className="flex flex-col items-end gap-1">
                    <Link className="text-sm font-semibold text-accent" href={has ? `/shopping?mode=goals&size=${size}${ks.length === 1 && ctx.children.length > 1 ? `&kid=${ks[0].id}` : ''}` : ks.length === 1 ? `/survey/start?child=${ks[0].id}&only=${size}` : '/survey?pick=1'}>{has ? 'Review' : 'Start'}</Link>
                    <form action={has ? reviewedGoalReminder : snoozeGoalReminder}>
                      <input type="hidden" name="ids" value={ks.map((k) => k.id).join(',')} />
                      <input type="hidden" name="size" value={size} />
                      <button type="submit" className="text-xs text-muted underline">{has ? 'Looks good' : 'Remind me later'}</button>
                    </form>
                  </span>
                } />
            ))}
            {gapGroups.map((g) => {
              const sizes = g.gap.map((n) => ctx.sizeByOrder.get(n)?.label ?? '').join(', ');
              return (
                <TodoRow key={`gap-${g.kids.map((k) => k.id).join()}`} icon={<Initials kids={g.kids} />} tone="warn"
                  title={`${sizes}: no goals for ${names(g.kids)}`}
                  note="Fill with the survey, typical goals or a copy"
                  action={<GoalGapCard kids={g.kids} gap={g.gap} smallest={g.smallest} back="/dashboard" trigger="link" />} />
              );
            })}
            {noGoals.length > 0 && (
              <TodoRow icon={<Initials kids={noGoals} />} tone="accent" title={`Set ${names(noGoals)}’s goals`}
                note="A few questions about laundry and seasons suggest how many of each to have"
                action={<Link className="text-sm font-semibold text-accent" href={noGoals.length === 1 ? `/survey/start?child=${noGoals[0].id}` : '/survey?pick=1'}>Start</Link>} />
            )}
            {/* Hand-downs and stored pieces to unpack before a child's next size. Orders on the way are their own rows above. */}
            <HandDownRows groups={handDownGroups} icon={box} />
            {unpackSoon.map(({ kids: ks, n, next, when }) => (
              <TodoRow key={`unpack-${ks[0].id}-${next}`} icon={box} tone="accent" title={`Unpack soon: ${n} stored piece${n === 1 ? '' : 's'}`}
                note={`Fit ${names(ks)}’s next size, ${ctx.sizeByOrder.get(next)?.label}${when ? `, around ${when}` : ''}`}
                action={<Link className="text-sm font-semibold text-accent" href="/closet?status=stored&f=1">View</Link>} />
            ))}
            {noFit > 0 && (
              <TodoRow icon={ruler} tone="muted" title={`${noFit} item${noFit === 1 ? '' : 's'} with no size`}
                note="They don't count toward goals yet"
                action={<Link className="text-sm font-semibold text-accent" href="/closet?fit=unknown">Review</Link>} />
            )}
          </ul>
        </section>
      )}

      {ctx.everyone ? (
        // Several children: one card, a row each.
        <section className="flex flex-col rounded-xl bg-accent px-4 py-1 text-accent-ink">
          {nowCards.map(({ kid, cur, f, t, curSize, comp, nextSize, months: m }) => (
            <div key={kid.id} className="flex flex-col gap-1.5 border-t border-accent-ink/20 py-3 first:border-t-0">
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-ink text-xs font-extrabold text-accent">{initialOf(kid.name)}</span>
                  <span className="flex min-w-0 flex-col leading-tight">
                    <b className="truncate">{kid.name} · {curSize ? sizeName(curSize) : 'no size yet'}</b>
                    {curSize && m[cur!] && <span className="text-xs opacity-85">{!kid.birth_date && kid.due_date ? `Due ${monthOf(kid.due_date)}` : `Worn about ${m[cur!]}`}</span>}
                  </span>
                </span>
                {nextSize && (
                  <span className="shrink-0 text-right text-xs leading-tight opacity-90">Next <b className="text-sm">{sizeName(nextSize)}</b><br />{t?.next ? `around ${monthOf(t.next.date)}` : m[nextSize.sort_order] ? `about ${m[nextSize.sort_order]}` : ''}</span>
                )}
              </div>
              {!curSize ? (
                <Link className="text-xs underline" href="/settings?s=children">Set {kid.name}&apos;s size</Link>
              ) : comp && comp.goalTotal > 0 ? (
                <div className="flex items-center gap-2" title={`${comp.ownedTowardGoal} of ${comp.goalTotal} goal pieces in ${sizeName(curSize)}`}>
                  <div className="h-1.5 flex-1 rounded-full bg-accent-ink/25"><div className="h-1.5 rounded-full bg-accent-ink" style={{ width: `${Math.min(100, comp.percent ?? 0)}%` }} /></div>
                  <span className="text-xs tabular-nums">{comp.ownedTowardGoal}/{comp.goalTotal}</span>
                </div>
              ) : (
                <Link className="text-xs underline" href={`/shopping?mode=goals&kid=${kid.id}`}>Set goals for {sizeName(curSize)}</Link>
              )}
              {curSize && !f && kid.birth_date && <Link className="text-xs underline opacity-90" href={`/forecast?kid=${kid.id}`}>Add a measurement to see when the next size comes</Link>}
            </div>
          ))}
        </section>
      ) : (
      <div className="contents">
        {nowCards.map(({ kid, cur, f, t, curSize, comp, nextSize, months: m }) => (
          <section key={kid.id} className="flex flex-col gap-3 rounded-xl bg-accent p-4 text-accent-ink">
            {ctx.everyone && (
              <span className="flex items-center gap-2 text-sm font-bold">
                <span className="flex size-6 items-center justify-center rounded-full bg-accent-ink text-[11px] font-extrabold text-accent">{initialOf(kid.name)}</span>{kid.name}
              </span>
            )}
            {curSize ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="text-xs uppercase tracking-wide opacity-80">{!kid.birth_date && kid.due_date ? `Due ${monthOf(kid.due_date)}` : 'Now'}</span>
                    <b className={`font-display ${ctx.everyone ? 'text-2xl' : 'text-3xl'}`}>{sizeName(curSize)}</b>
                    {m[cur!] && <span className="text-sm opacity-85">Worn about {m[cur!]}</span>}
                  </div>
                  {nextSize && (
                    <div className="flex flex-col text-right">
                      <span className="text-xs uppercase tracking-wide opacity-80">Next</span>
                      <b className="text-lg">{sizeName(nextSize)}</b>
                      <span className="text-sm opacity-85">{t?.next ? `around ${monthOf(t.next.date)}` : m[nextSize.sort_order] ? `about ${m[nextSize.sort_order]}` : ''}</span>
                    </div>
                  )}
                </div>
                {comp && comp.goalTotal > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-sm"><span>{comp.ownedTowardGoal} of {comp.goalTotal} goal pieces in {sizeName(curSize)}</span><b>{comp.percent ?? 0}%</b></div>
                    <div className="h-2 rounded-full bg-accent-ink/25"><div className="h-2 rounded-full bg-accent-ink" style={{ width: `${Math.min(100, comp.percent ?? 0)}%` }} /></div>
                  </div>
                ) : (
                  <Link className="text-sm underline" href={`/shopping?mode=goals${ctx.children.length > 1 ? `&kid=${kid.id}` : ''}`}>Set goals for {sizeName(curSize)}</Link>
                )}
                {!f && kid.birth_date && <Link className="text-xs underline opacity-90" href={`/forecast?kid=${kid.id}`}>Add a measurement to see when the next size comes</Link>}
              </>
            ) : (
              <p>No current size yet. <Link className="underline" href="/settings?s=children">Set {kid.name}&apos;s size</Link> to see fit and goals.</p>
            )}
          </section>
        ))}
      </div>
      )}

      {/* Top needs: the biggest gaps, current sizes first, then next sizes. The full list is in Shopping. */}
      <section className={`${cardCls} px-4 pb-1 pt-3`}>
        <div className="flex items-baseline justify-between">
          <h2 className={headCls}>Top needs</h2>
          <NavSelect label="Needed by" value={when[0]} base="3" options={WHEN.map(([k, l]) => ({ value: k, label: l, href: k === '3' ? '/dashboard' : `/dashboard?needs=${k}` }))} />
        </div>
        {topNeeds.length > 0 && <p className="text-xs text-muted">{allNeeds.reduce((t, x) => t + x.remaining, 0)} to buy</p>}
        {topNeeds.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">{!anyGoals ? 'No goals yet. Set some under Shopping → Goals, or take the goal survey there.' : `Nothing needed ${when[0] === 'now' ? 'right now' : when[0] === 'all' ? 'for your goals' : `in the ${when[1].toLowerCase()}`}.`}</p>
        ) : (
          <ul className="mt-1">
            {topNeeds.map((x) => {
              const z = ctx.sizeByOrder.get(x.size);
              return (
                <li key={`${x.categoryId}-${x.size}`} className="flex min-h-14 items-center gap-3 border-t border-line py-2 first:border-t-0">
                  <TypeIcon type={ctx.catById.get(x.categoryId)} size={24} className="shrink-0 text-accent" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm">{typeName(x.categoryId)} <span className="text-muted">{z ? sizeName(z) : ''}</span></span>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <NeedBadge need={x.remaining} shared={x.shared} hasGoal split={ctx.children.length > 1 ? x.split.map((k) => ({ initial: initialOf(kidName(k.id)), name: kidName(k.id), n: k.n, tone: ctx.toneOf.get(k.id) ?? 0 })) : undefined} />
                      <span>Have {x.owned}{x.incoming ? ` · ${x.incoming} coming` : ''}</span>
                    </span>
                  </span>
                  {z && <AddToCart childId={ctx.user.id} categoryId={x.categoryId} sizeId={z.id} qty={x.remaining} />}
                </li>
              );
            })}
            <li className="border-t border-line py-3 text-center"><Link className="text-sm text-accent underline" href={when[0] === '3' ? '/shopping' : `/shopping?when=${when[0]}`}>See all in Shopping</Link></li>
          </ul>
        )}
      </section>
    </>
  );
}
