import type { Metadata } from 'next';
import Link from 'next/link';
import { getContext, toGoals, toInventory, toShopping } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { NoChild } from '@/components/no-child';
import { btnGhostCls, inputCls } from '@/components/ui';
import { TypeIcon } from '@/components/item-icon';
import { groupCategories } from '@/lib/categories';
import { sizeName } from '@/lib/db';
import { loadSizeMonths } from '@/lib/size-months';
import type { GoalRow, ItemRow, ShoppingRow } from '@/lib/db';
import { goalProgress, incomingFor, ownedFor, sizeProgress } from '@/lib/domain';
import { copyGoals } from './actions';
import { GoalStepper } from '@/components/goal-stepper';

export const metadata: Metadata = { title: 'Goals' };

type SP = { size?: string; error?: string; saved?: string; show?: string; grp?: string; all?: string };

export default async function GoalsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <NoChild />;
  const child = ctx.active;

  const [{ data: itemRows }, { data: goalRows }, { data: shopRows }, months] = await Promise.all([
    ctx.supabase.from('inventory_items').select('*').eq('child_id', child.id),
    ctx.supabase.from('wardrobe_goals').select('*').eq('child_id', child.id),
    ctx.supabase.from('shopping_items').select('*').eq('child_id', child.id),
    loadSizeMonths(ctx),
  ]);
  const items = toInventory((itemRows ?? []) as ItemRow[], ctx);
  const goals = toGoals((goalRows ?? []) as GoalRow[], ctx);
  const shopping = toShopping((shopRows ?? []) as ShoppingRow[], ctx);
  const progress = goalProgress(goals, items, shopping);

  const sizeOrder = sp.size !== undefined && ctx.sizeByOrder.has(Number(sp.size)) ? Number(sp.size) : (ctx.currentSize ?? 0);
  const size = ctx.sizeByOrder.get(sizeOrder);
  if (!size) return <p className="text-muted">Sizes are missing. Run the seed migration in Supabase.</p>;
  const completion = sizeProgress(progress, child.id, sizeOrder);
  const showAll = sp.all === '1';
  const shortOnly = sp.show === 'short';
  const grp = sp.grp && ctx.categories.some((c) => c.grp === sp.grp) ? sp.grp : undefined;
  const goalOf = (id: string) => goals.find((x) => x.categoryId === id && x.size === sizeOrder);
  // Builds a link to this page, keeping the size and the other choices unless changed.
  const qs = (o: Partial<Record<'size' | 'show' | 'grp' | 'all', string | undefined>>) => {
    const v = { size: String(sizeOrder), show: shortOnly ? 'short' : undefined, grp, all: showAll ? '1' : undefined, ...o };
    const p = new URLSearchParams();
    for (const [k, x] of Object.entries(v)) if (x) p.set(k, x);
    return `/goals?${p}`;
  };
  const here = qs({});
  const copyFrom = ctx.sizes.filter((s) => s.sort_order !== sizeOrder && goals.some((g) => g.size === s.sort_order && g.target > 0));
  const groupLabels = groupCategories(ctx.categories).map((g) => g.label);

  const rows = ctx.categories
    .filter((c) => !grp || c.grp === grp)
    .map((c) => {
      const goal = goalOf(c.id);
      const owned = ownedFor(items, child.id, c.id, sizeOrder);
      const incoming = incomingFor(shopping, child.id, c.id, sizeOrder);
      return { c, goal, owned, incoming, need: goal ? Math.max(0, goal.target - owned - incoming) : 0 };
    })
    .filter((r) => (showAll || r.goal) && (!shortOnly || r.need > 0));
  const byId = new Map(rows.map((r) => [r.c.id, r]));
  const grouped = groupCategories(rows.map((r) => r.c));
  const untracked = ctx.categories.filter((c) => !goalOf(c.id)).length;

  const chip = (on: boolean) => `shrink-0 rounded-full border px-3 py-1.5 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`;

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">{child.name}&apos;s goals</h1>
        <details className="relative">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-surface text-xl leading-none [&::-webkit-details-marker]:hidden" aria-label="More goal options">⋯</summary>
          <div className="absolute right-0 z-20 mt-2 flex w-72 flex-col gap-1 rounded-xl border border-line bg-surface p-2 shadow-lg">
            <Link className="rounded-lg px-3 py-2 hover:bg-accent-soft" href={`/survey?back=${encodeURIComponent(here)}`}>{goals.length > 0 ? 'Retake goal survey' : 'Take goal survey'}</Link>
            <Link className="rounded-lg px-3 py-2 hover:bg-accent-soft" href={qs({ all: showAll ? undefined : '1' })}>{showAll ? 'Show only tracked item types' : 'Show all item types'}</Link>
            {copyFrom.length > 0 && (
              <form action={copyGoals} className="flex flex-col gap-2 border-t border-line px-3 pb-1 pt-3">
                <input type="hidden" name="sizeId" value={size.id} />
                <input type="hidden" name="back" value={here} />
                <label className="text-sm font-semibold">Copy goals from another size
                  <select className={`${inputCls} mt-1 w-full`} name="fromSizeId" defaultValue={copyFrom[0].id}>{copyFrom.map((s) => <option key={s.id} value={s.id}>{sizeName(s)}</option>)}</select>
                </label>
                <button className={btnGhostCls} type="submit">Copy into {sizeName(size)}</button>
                <span className="text-xs text-muted">Only fills item types {sizeName(size)} has no goal for.</span>
              </form>
            )}
          </div>
        </details>
      </div>
      <FormMessage error={sp.error} message={sp.saved ? 'Goals saved.' : undefined} />

      <nav className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1" aria-label="Size">
        {ctx.sizes.map((s) => {
          const on = s.sort_order === sizeOrder;
          return (
            <Link key={s.id} href={qs({ size: String(s.sort_order) })} aria-current={on ? 'true' : undefined}
              className={`flex shrink-0 snap-start flex-col items-center rounded-xl border px-3 py-1.5 leading-tight ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>
              <b className="text-sm">{s.label}{s.sort_order === ctx.currentSize ? ' · now' : ''}</b>
              {months[s.sort_order] && <span className={`text-xs ${on ? 'opacity-85' : 'text-muted'}`}>{months[s.sort_order]}</span>}
            </Link>
          );
        })}
      </nav>

      <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold">{sizeName(size)}</h2>
          <span className="text-sm text-muted">{completion.goalTotal ? `${completion.ownedTowardGoal} of ${completion.goalTotal} pieces · ${completion.percent ?? 0}%` : 'No goals set yet'}</span>
        </div>
        <div className="h-2 rounded-full bg-line"><div className="h-2 rounded-full bg-accent" style={{ width: `${Math.min(100, completion.percent ?? 0)}%` }} /></div>
      </section>

      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Filter">
        <Link className={chip(!shortOnly && !grp)} href={qs({ show: undefined, grp: undefined })}>All</Link>
        <Link className={chip(shortOnly)} href={qs({ show: shortOnly ? undefined : 'short' })}>Short only</Link>
        {groupLabels.map((g) => <Link key={g} className={chip(grp === g)} href={qs({ grp: grp === g ? undefined : g })}>{g}</Link>)}
      </nav>

      {grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-6 text-center text-muted">
          {shortOnly ? <>Nothing short in {sizeName(size)}.</> : <>No goals for {sizeName(size)} yet. <Link className="text-accent underline" href={qs({ all: '1' })}>Show all item types</Link> to set some, or take the <Link className="text-accent underline" href={`/survey?back=${encodeURIComponent(here)}`}>goal survey</Link>.</>}
        </div>
      ) : grouped.map((g) => (
        <section key={g.label} className="rounded-xl border border-line bg-surface px-4 pb-1 pt-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{g.label}</h2>
          <ul className="mt-1">
            {g.items.map((c) => {
              const r = byId.get(c.id)!;
              const tracked = r.goal && r.goal.target > 0;
              return (
                <li key={c.id} className={`flex min-h-16 items-center gap-3 border-t border-line py-2 first:border-t-0 ${tracked ? '' : 'opacity-70 focus-within:opacity-100'}`}>
                  <TypeIcon type={c} size={26} className="shrink-0 text-accent" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate text-sm">{c.name}</b>
                    <span className="text-xs text-muted">
                      {r.owned} owned{r.incoming ? ` · ${r.incoming} coming` : ''}
                      {tracked && (r.need > 0 ? <> · <b className="text-warn">need {r.need}</b></> : <> · <span className="text-good">covered</span></>)}
                    </span>
                  </span>
                  <GoalStepper key={`${sizeOrder}:${c.id}`} categoryId={c.id} sizeId={size.id} target={r.goal?.target ?? null} label={c.name} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {!showAll && untracked > 0 && (
        <Link className="self-center text-sm text-accent underline" href={qs({ all: '1' })}>Show all item types ({untracked} more)</Link>
      )}
      <p className="text-xs text-muted">
        A piece counts toward every size in its fit range. Stored items count; outgrown, donated, sold and unusable ones don&apos;t, and neither do items with no size.
        Goals save as you tap.
      </p>
    </>
  );
}
