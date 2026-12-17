import type { Metadata } from 'next';
import { gapFor } from '@/lib/goal-gap-data';
import { GoalGapCard } from '@/components/goal-gap-card';
import Link from 'next/link';
import { KeepChildForm } from '@/components/keep-child';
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
import { KEPT_STATUSES, SURVEY_SIZES, nextFrom, poolTotals, sizeProgress, transition, type GoalProgress } from '@/lib/domain';
import { forecastFor, loadMeasurements } from '@/lib/forecast-data';
import { TypeIcon } from '@/components/item-icon';
import { TripCard } from '@/components/trip-card';
import { loadTrips } from '@/lib/trips-data';
import { ReceiveOrder } from '@/components/receive-order';
import { LocalTime } from '@/components/local-time';
import { closetRoom, loadOpenOrders, loadParked } from '@/lib/orders-data';
import { iconForType } from '@/lib/item-icons';
import { NeedBadge } from '@/components/needs-cart';
import { NavSelect } from '@/components/nav-select';
import { Crown } from '@/components/premium';
import { AddToCart } from '@/components/add-to-cart';
import { CleanupOpener } from '@/components/closet-cleanup';
import { TodoBody, TodoSheet, tapCls } from '@/components/todo';
import { DriftQuestion } from '@/components/drift-question';
import { driftOf } from '@/lib/chart-fit-data';
import { loadSortPrompts } from '@/lib/sort-prompts';
import { initialOf, loadHousehold } from '@/lib/household-data';
import { seasonShifts, shiftSignature } from '@/lib/season-shift';
import { dismissSeasonShift } from '../survey/actions';
import { Initial, initialsCls } from '@/components/initial';

export const metadata: Metadata = { title: 'Home' };

const monthOf = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const cardCls = 'rounded-xl border border-line bg-surface';
const headCls = 'text-xs font-semibold uppercase tracking-wide text-muted';

const box = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10" /></svg>;
const camera = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
const ruler = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2" /></svg>;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ trip?: string; ok?: string; error?: string; needs?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <><SetupBanner ctx={ctx} /><NoChild /></>;
  const child = ctx.active;
  const [trips, orders, months, parked, room] = await Promise.all([loadTrips(ctx, ctx.children.map((c) => c.id)), loadOpenOrders(ctx, ctx.children.map((c) => c.id)), loadSizeMonths(ctx), loadParked(ctx), closetRoom(ctx)]);
  // Received pieces waiting to go in the closet: a To do only when there is room for them (never a nag about the limit).
  const parkedN = parked.reduce((t, p) => t + p.parked, 0);
  const parkedTodo = parkedN > 0 && room !== 0;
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
  // Sorting: pieces nobody wears now (store, donate or sell) and stored pieces that fit someone again (take them out).
  const sortPrompts = await loadSortPrompts(ctx, h);
  const noFit = items.filter((i) => KEPT_STATUSES.includes(i.status) && i.fitFrom === null && !i.fitOverride).length;

  // Now cards: one per child shown (every child for Everyone, else the picked one).
  const shownKids = ctx.everyone ? ctx.children : [child];
  const nowCards = await Promise.all(shownKids.map(async (kid) => {
    const cur = ctx.sizesOf.get(kid.id)?.from ?? null;
    const curTo = ctx.sizesOf.get(kid.id)?.to ?? null;
    const f = kid.birth_date && kid.growth_reference ? forecastFor(ctx, await loadMeasurements(ctx, kid.id), 12, kid) : null;
    // Next: the size after the one set (never skipping), when the forecast gets there.
    const nx = f ? nextFrom(f, curTo ?? cur ?? transition(f, 0).now) : null;
    const t = f ? { next: nx } : null;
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
    return kind ? [{ kid, size, date, has: kind === 'review', overdue: Boolean(h.spans.get(kid.id)?.[size]?.overdue) }] : [];
  });
  // Children with no goals yet: a To do each.
  const noGoals = (ctx.everyone ? ctx.children : [child]).filter((c) => !h.goals.some((g) => g.childId === c.id && g.target > 0));
  const kidName = (id: string) => ctx.children.find((c) => c.id === id)?.name ?? '';
  const Initials = ({ kids: ks }: { kids: readonly { id: string; name: string }[] }) => (
    <span className={initialsCls}>{ks.map((k) => <Initial key={k.id} letter={initialOf(k.name)} name={k.name} tone={ctx.toneOf.get(k.id) ?? 0} size={ks.length > 1 ? undefined : 'md'} />)}</span>
  );
  // To do: one row per kind of task (goals: one per child), most urgent first. Every row is tapped as a whole.
  type GoalTask = { title: string; note: string; href?: string; gap?: (typeof gapGroups)[number]; quick?: { size: number; has: boolean }; drift?: { like: string; setTo: string } };
  const goalTasks = new Map<string, GoalTask[]>();
  const addTask = (id: string, t: GoalTask) => goalTasks.set(id, [...(goalTasks.get(id) ?? []), t]);
  // A measurement past the size set on a child: ask first, since the answer moves their other goal tasks.
  const drifts = await Promise.all(ctx.children.map(async (k) => [k, await driftOf(ctx, k)] as const));
  for (const [k, d] of drifts) {
    const span = ctx.sizesOf.get(k.id);
    if (d === null || !span || span.from === null) continue;
    const lab = (o: number) => ctx.sizeByOrder.get(o)?.label ?? '';
    const setTo = span.to !== null && span.to > span.from ? `${lab(span.from)} to ${lab(span.to)}` : lab(span.from);
    addTask(k.id, { title: `measures like ${lab(d)}`, note: `Set to ${setTo}. Moved up?`, drift: { like: lab(d), setTo } });
  }
  for (const k of noGoals) addTask(k.id, { title: 'set goals', note: 'A few questions about laundry and seasons suggest how many of each to have', href: `/survey/start?child=${k.id}` });
  for (const x of soon) {
    const label = ctx.sizeByOrder.get(x.size)?.label ?? '';
    addTask(x.kid.id, {
      title: `${x.has ? 'look over' : 'set'} ${label} goals`,
      note: x.overdue ? 'Moves up any time now' : x.date ? `Moves up around ${monthOf(x.date)}` : 'The next size up',
      href: x.has ? `/shopping?mode=goals&size=${x.size}${ctx.children.length > 1 ? `&kid=${x.kid.id}` : ''}&review=1` : `/survey/start?child=${x.kid.id}&only=${x.size}`,
      quick: { size: x.size, has: x.has },
    });
  }
  for (const g of gapGroups) for (const k of g.kids) {
    const sizes = g.gap.map((n) => ctx.sizeByOrder.get(n)?.label ?? '').join(', ');
    addTask(k.id, { title: `${sizes} ${g.gap.length === 1 ? 'has' : 'have'} no goals`, note: 'Fill with the survey, typical goals or a copy', gap: { ...g, kids: [k] } });
  }
  const goalKids = ctx.children.filter((c) => goalTasks.has(c.id));
  const tripsTodo = trips.filter((x) => x.id !== justReceived?.id);
  const finish = [
    ...tripsTodo.map((x) => ({ key: `trip-${x.id}`, n: x.pieces, part: 'details', title: x.name ?? 'Shopping trip', note: `${x.pieces} piece${x.pieces === 1 ? '' : 's'} need${x.pieces === 1 ? 's' : ''} photos and details`, href: `/closet/bulk?trip=${x.id}&back=%2Fdashboard` })),
    ...(noPhoto.length ? [{ key: 'photo', n: noPhoto.length, part: 'photos', title: `${noPhoto.length} without a photo`, note: noPhoto.slice(0, 3).map((r) => typeName(r.category_id)).join(', ') + (noPhoto.length > 3 ? ', and more' : ''), href: '/closet/add-photos?back=%2Fdashboard' }] : []),
    ...(parkedTodo ? [{ key: 'parked', n: parkedN, part: 'waiting', title: `${parkedN} received, not in closet`, note: 'They arrived but aren’t in the closet yet', href: '/shopping?tab=orders#parked' }] : []),
    ...(noFit ? [{ key: 'fit', n: noFit, part: 'size', title: `${noFit} with no size`, note: 'They don’t count toward goals yet', href: '/closet?fit=unknown' }] : []),
  ];
  const finishN = finish.reduce((t, f) => t + f.n, 0);
  const sum = (part: string) => finish.filter((f) => f.part === part).reduce((t, f) => t + f.n, 0);
  const finishNote = [
    sum('details') && `${sum('details')} need details`, sum('photos') && `${sum('photos')} need photos`,
    sum('waiting') && `${sum('waiting')} waiting to add`, sum('size') && `${sum('size')} need a size`,
  ].filter(Boolean).join(' · ');
  const piecesOf = (kind: 'sort' | 'unpack') => sortPrompts.filter((pr) => pr.kind === kind).reduce((t, pr) => t + pr.questions.reduce((u, q) => u + q.pieces.length, 0), 0);
  const cleanupNote = [piecesOf('sort') && `${piecesOf('sort')} outgrown`, piecesOf('unpack') && `${piecesOf('unpack')} to unpack`].filter(Boolean).join(' · ');
  const todo = (orders.length ? 1 : 0) + goalKids.length + (sortPrompts.length ? 1 : 0) + (finish.length ? 1 : 0);
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const rowCls = 'border-t border-line first:border-t-0';
  /** A goal task's quick reply: Looks good (goals to look over) or Remind me later (goals to set). */
  const Quick = ({ kid, q }: { kid: string; q: NonNullable<GoalTask['quick']> }) => (
    <form action={q.has ? reviewedGoalReminder : snoozeGoalReminder} className="-mt-2 flex justify-end pb-2">
      <input type="hidden" name="ids" value={kid} />
      <input type="hidden" name="size" value={q.size} />
      <button type="submit" className="text-xs text-muted underline">{q.has ? 'Looks good' : 'Remind me later'}</button>
    </form>
  );
  /** One goal task, as a whole-row link (or the empty-sizes sheet). */
  const GoalTap = ({ t, body }: { t: GoalTask; body: ReactNode }) => (t.gap
    ? <GoalGapCard kids={t.gap.kids} gap={t.gap.gap} smallest={t.gap.smallest} back="/dashboard" trigger="custom" triggerCls={tapCls}>{body}</GoalGapCard>
    : <Link href={t.href ?? '/shopping?mode=goals'} className={tapCls}>{body}</Link>);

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

      {/* Premium (or the trial) ended with several children: ask once whose goals stay editable; Settings can change it. */}
      {!ctx.plan.premium && ctx.allChildren.length > 1 && !ctx.plan.keptChildId && (
        <KeepChildForm prompt back="/dashboard" kids={ctx.allChildren} keptId={ctx.allChildren[0].id} />
      )}

      {todo > 0 && (
        <section className={`${cardCls} px-4 pb-1 pt-3`}>
          <h2 className={headCls}>To do</h2>
          <ul className="mt-1">
            {orders.length === 1 && (() => {
              const o = orders[0];
              return (
                <li className={rowCls}>
                  <ReceiveOrder orderId={o.id} name={o.name} returnTo="/dashboard" room={room} triggerCls={tapCls}
                    lines={o.lines.filter((l) => l.ordered > l.received && ['ordered', 'partially_received'].includes(l.status)).map((l) => {
                      const z = ctx.sizeById.get(l.sizeId);
                      return { item: l.item, typeName: typeName(l.categoryId), sizeLabel: z ? sizeName(z) : '', icon: iconForType(ctx.catById.get(l.categoryId)), outstanding: l.ordered - l.received };
                    })}>
                    <TodoBody icon={box} tone="warn" title={o.name} note={<>Ordered <LocalTime iso={o.orderedAt} /> · {o.outstanding} piece{o.outstanding === 1 ? '' : 's'} on the way</>} />
                  </ReceiveOrder>
                </li>
              );
            })()}
            {orders.length > 1 && (() => {
              const oldest = [...orders].sort((x, y) => x.orderedAt.localeCompare(y.orderedAt))[0];
              const n = orders.reduce((t, o) => t + o.outstanding, 0);
              return (
                <li className={rowCls}>
                  <Link href="/shopping?tab=orders" className={tapCls}>
                    <TodoBody icon={box} tone="warn" title={`${orders.length} orders on the way`} note={<>{n} piece{n === 1 ? '' : 's'} · oldest ordered <LocalTime iso={oldest.orderedAt} /></>} />
                  </Link>
                </li>
              );
            })()}
            {goalKids.map((kid) => {
              const ts = goalTasks.get(kid.id)!;
              const first = ts[0];
              const icon = <Initials kids={[kid]} />;
              const body = <TodoBody icon={icon} tone="accent" title={`${kid.name}: ${first.title}`} note={ts.length > 1 ? `${first.note} · +${ts.length - 1} more` : first.note} />;
              return (
                <li key={`goals-${kid.id}`} className={rowCls}>
                  {ts.length === 1 && !first.drift ? <GoalTap t={first} body={body} /> : (
                    <TodoSheet label={`${kid.name}’s goals`} heading={`${kid.name}’s goals`} row={body}>
                      {ts.map((t, n) => (
                        <li key={n} className={rowCls}>
                          {t.drift ? <DriftQuestion childId={kid.id} name={kid.name} measuresLike={t.drift.like} setTo={t.drift.setTo} back="/dashboard" />
                            : <GoalTap t={t} body={<TodoBody icon={icon} tone="accent" title={cap(t.title)} note={t.note} />} />}
                          {t.quick && <Quick kid={kid.id} q={t.quick} />}
                        </li>
                      ))}
                    </TodoSheet>
                  )}
                  {first.quick && <Quick kid={kid.id} q={first.quick} />}
                </li>
              );
            })}
            {sortPrompts.length > 0 && (
              <li className={rowCls}>
                <CleanupOpener className={tapCls}><TodoBody icon={box} tone="hi" title="Closet cleanup" note={cleanupNote} /></CleanupOpener>
              </li>
            )}
            {finish.length > 0 && (
              <li className={rowCls}>
                {finish.length === 1 ? (
                  <Link href={finish[0].href} className={tapCls}><TodoBody icon={camera} tone="muted" title={`Finish ${finishN} closet piece${finishN === 1 ? '' : 's'}`} note={finish[0].key.startsWith('trip-') ? `${finish[0].n} need details (${finish[0].title})` : finishNote} /></Link>
                ) : (
                  <TodoSheet label="Finish closet pieces" heading={`Finish ${finishN} closet piece${finishN === 1 ? '' : 's'}`} intro="None of these are urgent. They help goals count right and make outfits easier."
                    row={<TodoBody icon={camera} tone="muted" title={`Finish ${finishN} closet piece${finishN === 1 ? '' : 's'}`} note={finishNote} />}>
                    {finish.map((f) => (
                      <li key={f.key} className={rowCls}>
                        <Link href={f.href} className={tapCls}><TodoBody icon={f.part === 'size' ? ruler : f.part === 'waiting' ? box : camera} tone="muted" title={f.title} note={f.note} /></Link>
                      </li>
                    ))}
                  </TodoSheet>
                )}
              </li>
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
                  <span className="shrink-0 text-right text-xs leading-tight opacity-90">Next <b className="text-sm">{sizeName(nextSize)}</b><br />{t?.next ? (t.next.soon ? 'any time now' : `around ${monthOf(t.next.date)}`) : m[nextSize.sort_order] ? `about ${m[nextSize.sort_order]}` : ''}</span>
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
                      <span className="text-sm opacity-85">{t?.next ? (t.next.soon ? 'any time now' : `around ${monthOf(t.next.date)}`) : m[nextSize.sort_order] ? `about ${m[nextSize.sort_order]}` : ''}</span>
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
