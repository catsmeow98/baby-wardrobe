import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { getContext } from '@/lib/context';
import { NoChild } from '@/components/no-child';
import { SetupBanner } from '@/components/setup-banner';
import { btnCls, btnGhostCls } from '@/components/ui';
import { FormMessage } from '@/components/form-message';
import { sizeName } from '@/lib/db';
import { loadSizeMonths } from '@/lib/size-months';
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
import { AddToCart } from '@/components/add-to-cart';
import { HandDowns, type HandDownGroup } from '@/components/hand-down';
import { initialOf, loadHousehold } from '@/lib/household-data';
import { Initial } from '@/components/initial';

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
      <span className="flex min-w-0 flex-1 flex-col"><b className="truncate text-sm">{title}</b><span className="text-xs text-muted">{note}</span></span>
      <span className="shrink-0">{action}</span>
    </li>
  );
}

const box = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10" /></svg>;
const camera = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>;
const ruler = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2" /></svg>;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ trip?: string; ok?: string; error?: string }> }) {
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
  const handDownGroups: HandDownGroup[] = [
    ...[...hd.store.entries()].map(([kid, list]) => ({
      key: `store:${kid}`, childId: kid, mode: 'store' as const, ids: list.map((i) => i.id),
      title: `${list.reduce((t, i) => t + i.quantity, 0)} piece${list.reduce((t, i) => t + i.quantity, 0) === 1 ? '' : 's'} nobody fits now are ahead for ${nameOfKid(kid)}`,
      note: `${sizesText(list)}. Pack them away for ${nameOfKid(kid)}? They stay in the closet as Stored, tagged “For ${nameOfKid(kid)}”, and still count toward goals.`,
    })),
    ...[...hd.unpack.entries()].map(([kid, list]) => ({
      key: `unpack:${kid}`, childId: kid, mode: 'unpack' as const, ids: list.map((i) => i.id),
      title: `${list.reduce((t, i) => t + i.quantity, 0)} stored piece${list.reduce((t, i) => t + i.quantity, 0) === 1 ? '' : 's'} fit ${nameOfKid(kid)} now`,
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
  const nowGaps = bucket((p) => { const r = range(p.childId); return r.from !== null && p.size >= r.from && p.size <= (r.to ?? r.from); });
  const nextGaps = bucket((p) => { const r = range(p.childId); return r.from !== null && p.size === (r.to ?? r.from) + 1; });
  const anyGoals = source.some((p) => p.target > 0);
  const allNeeds = [...nowGaps.all, ...nextGaps.all.filter((x) => !nowGaps.all.some((y) => y.categoryId === x.categoryId && y.size === x.size))];
  const topNeeds = allNeeds.slice(0, 5);
  // Unpack soon: stored pieces that fit a child's next size, so they come out before buying more.
  const unpackSoon = nowCards.flatMap(({ kid, t }) => {
    const r = range(kid.id);
    if (r.from === null) return [];
    const next = (r.to ?? r.from) + 1;
    const wears = ctx.kids.find((k) => k.id === kid.id)?.wears ?? 'any';
    const list = items.filter((i) => i.status === 'stored' && i.fitFrom !== null && i.fitTo !== null && i.fitFrom <= next && next <= i.fitTo && canWear(wears, i.gender));
    const n = list.reduce((s, i) => s + i.quantity, 0);
    return n ? [{ kid, n, next, when: t?.next ? monthOf(t.next.date) : null }] : [];
  });
  // Pieces on the way across open orders.
  const onTheWay = orders.reduce((s, o) => s + o.outstanding, 0);
  // A new size coming up (within about two months, by the forecast): set its goals, or look over the ones already set.
  const soon = nowCards.flatMap(({ kid, t }) => {
    if (!t?.next || !SURVEY_SIZES.includes(t.next.size)) return [];
    const days = (new Date(`${t.next.date}T00:00:00Z`).getTime() - Date.now()) / 86400000;
    if (days > 62) return [];
    const has = h.goals.some((g) => g.childId === kid.id && g.size === t.next!.size && g.target > 0);
    return [{ kid, size: t.next.size, date: t.next.date, has }];
  });
  // Children with no goals yet: a To do each.
  const noGoals = (ctx.everyone ? ctx.children : [child]).filter((c) => !h.goals.some((g) => g.childId === c.id && g.target > 0));
  const kidName = (id: string) => ctx.children.find((c) => c.id === id)?.name ?? '';
  // Children moving up to the same size in the same month (twins) share one To do.
  const soonGroups: { kids: (typeof ctx.children)[number][]; size: number; month: string; has: boolean }[] = [];
  for (const x of soon) {
    const month = monthOf(x.date);
    const g = soonGroups.find((y) => y.size === x.size && y.month === month && y.has === x.has);
    if (g) g.kids.push(x.kid); else soonGroups.push({ kids: [x.kid], size: x.size, month, has: x.has });
  }
  const names = (ks: readonly { name: string }[]) => (ks.length <= 2 ? ks.map((k) => k.name).join(' and ') : `${ks.slice(0, -1).map((k) => k.name).join(', ')} and ${ks[ks.length - 1].name}`);
  const Initials = ({ kids: ks }: { kids: readonly { id: string; name: string }[] }) => (
    <span className="flex gap-0.5">{ks.map((k) => <Initial key={k.id} letter={initialOf(k.name)} name={k.name} tone={ctx.toneOf.get(k.id) ?? 0} size={ks.length > 1 ? undefined : 'md'} />)}</span>
  );
  const todo = orders.length + trips.filter((x) => x.id !== justReceived?.id).length + (noPhoto.length ? 1 : 0) + (noFit ? 1 : 0) + (noGoals.length ? 1 : 0) + soon.length;

  return (
    <>
      <SetupBanner ctx={ctx} />
      <div className="flex items-end justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">{ctx.everyone ? 'Everyone’s wardrobe' : `${child.name}’s wardrobe`}</h1>
        <Link className={btnCls} href="/closet/bulk?back=%2Fdashboard">+ Add items</Link>
      </div>
      <FormMessage error={sp.error} message={sp.ok} />

      {items.length === 0 && (
        <div className="rounded-xl border border-dashed border-line p-6 text-center">
          <p className="mb-3 text-muted">The closet is empty. Add what {ctx.everyone ? 'the children already have' : `${child.name} already has`}, then set goals.</p>
          <Link className={btnGhostCls} href="/shopping?mode=goals">Set goals</Link>
        </div>
      )}

      {/* Moving things around the closet: what is arriving, what to unpack soon, and hand-downs to pack away or take out. */}
      {(handDownGroups.length > 0 || unpackSoon.length > 0 || onTheWay > 0) && (
        <HandDowns groups={handDownGroups} extra={(unpackSoon.length > 0 || onTheWay > 0) ? (
          <>
            {onTheWay > 0 && (
              <Link href="/shopping?tab=orders" className="flex items-center justify-between gap-3 text-sm">
                <span><b>{onTheWay} piece{onTheWay === 1 ? '' : 's'} on the way</b> <span className="text-muted">· {orders.length} order{orders.length === 1 ? '' : 's'}</span></span>
                <span className="text-accent" aria-hidden="true">›</span>
              </Link>
            )}
            {unpackSoon.map(({ kid, n, next, when }) => (
              <Link key={kid.id} href="/closet?status=stored&f=1" className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2">
                  {ctx.children.length > 1 && <Initial letter={initialOf(kid.name)} name={kid.name} tone={ctx.toneOf.get(kid.id)} size="md" />}
                  <span><b>Unpack soon: {n} stored piece{n === 1 ? '' : 's'}</b> <span className="text-muted">fit {kid.name}&apos;s next size, {ctx.sizeByOrder.get(next)?.label}{when ? `, around ${when}` : ''}</span></span>
                </span>
                <span className="text-accent" aria-hidden="true">›</span>
              </Link>
            ))}
          </>
        ) : undefined} />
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
                note={`${x.pieces} piece${x.pieces === 1 ? '' : 's'} need${x.pieces === 1 ? 's' : ''} photos`}
                action={<Link className="text-sm font-semibold text-accent" href={`/closet/bulk?trip=${x.id}&back=%2Fdashboard`}>Add photos</Link>} />
            ))}
            {noPhoto.length > 0 && (
              <TodoRow icon={camera} tone="muted" title={`${noPhoto.length} item${noPhoto.length === 1 ? '' : 's'} without a photo`}
                note={noPhoto.slice(0, 3).map((r) => typeName(r.category_id)).join(', ') + (noPhoto.length > 3 ? ', and more' : '')}
                action={<Link className="text-sm font-semibold text-accent" href="/closet/add-photos?back=%2Fdashboard">Add photos</Link>} />
            )}
            {soonGroups.map(({ kids: ks, size, month, has }) => (
              <TodoRow key={`soon-${size}-${has}-${month}`} icon={<Initials kids={ks} />} tone="accent"
                title={`${has ? 'Look over' : 'Set'} ${names(ks)}’s ${ctx.sizeByOrder.get(size)?.label} goals`}
                note={`${ks.length > 1 ? 'They move' : `${ks[0].name} moves`} up around ${month}`}
                action={<Link className="text-sm font-semibold text-accent" href={has ? `/shopping?mode=goals${ks.length === 1 && ctx.children.length > 1 ? `&kid=${ks[0].id}` : ''}` : ks.length === 1 ? `/survey/start?child=${ks[0].id}&only=${size}` : '/survey?pick=1'}>{has ? 'Review' : 'Start'}</Link>} />
            ))}
            {noGoals.length > 0 && (
              <TodoRow icon={<Initials kids={noGoals} />} tone="accent" title={`Set ${names(noGoals)}’s goals`}
                note="A few questions about laundry and seasons suggest how many of each to have"
                action={<Link className="text-sm font-semibold text-accent" href={noGoals.length === 1 ? `/survey/start?child=${noGoals[0].id}` : '/survey?pick=1'}>Start</Link>} />
            )}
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
          {topNeeds.length > 0 && <span className="text-xs text-muted">{allNeeds.reduce((t, x) => t + x.remaining, 0)} to buy</span>}
        </div>
        {topNeeds.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">{!anyGoals ? 'No goals yet. Set some under Shopping → Goals, or take the goal survey there.' : 'The current and next sizes are covered.'}</p>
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
                      <span>{x.owned} of {x.target} covered{x.incoming ? ` · ${x.incoming} coming` : ''}</span>
                    </span>
                  </span>
                  {z && <AddToCart childId={ctx.user.id} categoryId={x.categoryId} sizeId={z.id} qty={x.remaining} />}
                </li>
              );
            })}
            <li className="border-t border-line py-3 text-center"><Link className="text-sm text-accent underline" href="/shopping">See all in Shopping</Link></li>
          </ul>
        )}
      </section>
    </>
  );
}
