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
import { KEPT_STATUSES, handDowns, sizeProgress, transition, type GoalProgress } from '@/lib/domain';
import { forecastFor, loadMeasurements } from '@/lib/forecast-data';
import { TypeIcon } from '@/components/item-icon';
import { TripCard } from '@/components/trip-card';
import { loadTrips } from '@/lib/trips-data';
import { ReceiveOrder } from '@/components/receive-order';
import { LocalTime } from '@/components/local-time';
import { loadOpenOrders } from '@/lib/orders-data';
import { iconForType } from '@/lib/item-icons';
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
  const kidTone = new Map(ctx.children.map((c, n) => [c.id, n]));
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
  const cur = ctx.currentSize;
  // Biggest gaps and progress by size: the picked child's, or everyone's added up (each child from their own size).
  const fromOf = (id: string) => ctx.sizesOf.get(id)?.from ?? 0;
  const source: GoalProgress[] = ctx.everyone ? h.progress : progress;
  const live = source.filter((p) => p.size >= fromOf(p.childId));
  const pooled = new Map<string, { categoryId: string; size: number; target: number; owned: number; incoming: number; remaining: number; split: { id: string; n: number }[] }>();
  for (const p of live) {
    const k = `${p.categoryId}|${p.size}`;
    const x = pooled.get(k) ?? { categoryId: p.categoryId, size: p.size, target: 0, owned: 0, incoming: 0, remaining: 0, split: [] as { id: string; n: number }[] };
    x.target += p.target; x.owned += p.owned; x.incoming += p.incoming; x.remaining += p.remaining;
    if (p.remaining > 0) x.split.push({ id: p.childId, n: p.remaining });
    pooled.set(k, x);
  }
  const gaps = [...pooled.values()].filter((p) => p.remaining > 0).sort((a, b) => a.size - b.size || b.remaining - a.remaining).slice(0, 5);
  const goalSizes = [...new Set<number>([...pooled.values()].filter((p) => p.target > 0).map((p) => p.size))].sort((a, b) => a - b);
  const sizePct = (order: number) => {
    const xs = live.filter((p) => p.size === order && p.target > 0);
    const total = xs.reduce((t, p) => t + p.target, 0);
    return total ? Math.round((xs.reduce((t, p) => t + Math.min(p.owned, p.target), 0) / total) * 100) : 0;
  };
  // Children with no goals yet: a To do each.
  const noGoals = (ctx.everyone ? ctx.children : [child]).filter((c) => !h.goals.some((g) => g.childId === c.id && g.target > 0));
  const kidName = (id: string) => ctx.children.find((c) => c.id === id)?.name ?? '';
  const todo = orders.length + trips.filter((x) => x.id !== justReceived?.id).length + (noPhoto.length ? 1 : 0) + (noFit ? 1 : 0) + noGoals.length;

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

      {handDownGroups.length > 0 && <HandDowns groups={handDownGroups} />}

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
            {noGoals.map((c) => (
              <TodoRow key={`goals-${c.id}`} icon={<Initial letter={initialOf(c.name)} name={c.name} tone={kidTone.get(c.id) ?? 0} size="md" />} tone="accent" title={`Set ${c.name}’s goals`}
                note="A few questions about laundry and seasons suggest how many of each to have"
                action={<Link className="text-sm font-semibold text-accent" href={`/survey/start?child=${c.id}`}>Start</Link>} />
            ))}
            {noFit > 0 && (
              <TodoRow icon={ruler} tone="muted" title={`${noFit} item${noFit === 1 ? '' : 's'} with no size`}
                note="They don't count toward goals yet"
                action={<Link className="text-sm font-semibold text-accent" href="/closet?fit=unknown">Review</Link>} />
            )}
          </ul>
        </section>
      )}

      <div className={ctx.everyone ? 'grid gap-3 sm:grid-cols-2' : 'contents'}>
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
                  <Link className="text-sm underline" href="/shopping?mode=goals">Set goals for {sizeName(curSize)}</Link>
                )}
                {!f && kid.birth_date && <Link className="text-xs underline opacity-90" href="/forecast">Add a measurement to see when the next size comes</Link>}
              </>
            ) : (
              <p>No current size yet. <Link className="underline" href="/settings?s=children">Set {kid.name}&apos;s size</Link> to see fit and goals.</p>
            )}
          </section>
        ))}
      </div>

      <section className={`${cardCls} px-4 pb-1 pt-3`}>
        <div className="flex items-baseline justify-between">
          <h2 className={headCls}>Biggest gaps</h2>
          <Link className="text-sm text-accent underline" href="/shopping?mode=goals">All goals</Link>
        </div>
        {gaps.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">{live.length ? 'Every goal is covered.' : 'No goals yet. Set some on Goals, or take the goal survey there.'}</p>
        ) : (
          <ul className="mt-1">
            {gaps.map((g) => {
              const z = ctx.sizeByOrder.get(g.size);
              return (
                <li key={`${g.categoryId}-${g.size}`} className="flex min-h-14 items-center gap-3 border-t border-line py-2 first:border-t-0">
                  <TypeIcon type={ctx.catById.get(g.categoryId)} size={24} className="shrink-0 text-accent" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm">{typeName(g.categoryId)} <span className="text-muted">{z ? sizeName(z) : ''}</span></span>
                    <span className="text-xs text-muted">
                      {g.owned}{g.incoming ? ` + ${g.incoming} coming` : ''} of {g.target} · need {g.remaining}
                      {ctx.children.length > 1 && g.split.map((x) => (
                        <span key={x.id} className="ml-1.5 inline-flex items-center gap-0.5"><Initial letter={initialOf(kidName(x.id))} name={kidName(x.id)} tone={kidTone.get(x.id) ?? 0} />{x.n}</span>
                      ))}
                    </span>
                  </span>
                  {z && <AddToCart childId={ctx.user.id} categoryId={g.categoryId} sizeId={z.id} qty={g.remaining} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {goalSizes.length > 0 && (
        <section className={`${cardCls} flex flex-col gap-2.5 p-4`}>
          <h2 className={headCls}>Progress by size</h2>
          <ul className="grid grid-cols-[6rem_1fr_2.5rem] items-center gap-x-3 gap-y-2.5 text-sm">
            {goalSizes.map((order) => {
              const z = ctx.sizeByOrder.get(order);
              const pct = sizePct(order);
              return (
                <li key={order} className="contents">
                  <Link href={`/shopping?mode=goals&size=${order}`} className="flex flex-col leading-tight">
                    <b>{z ? sizeName(z) : ''}</b>
                    {!ctx.everyone && months[order] && <span className="text-xs text-muted">{months[order]}</span>}
                  </Link>
                  <span className="h-2 rounded-full bg-line"><span className="block h-2 rounded-full bg-accent" style={{ width: `${Math.min(100, pct)}%` }} /></span>
                  <span className="text-right tabular-nums">{pct}%</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
