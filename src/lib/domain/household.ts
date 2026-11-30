import { countsTowardSize } from './fit';
import type { Goal, GoalProgress, InventoryItem, ShoppingItem } from './types';
import { spansOverlap, type SizeSpan } from './windows';

/** Which items a child wears by gender: everything, or girl's (or boy's) and neutral ones. */
export type Wears = 'any' | 'girl' | 'boy';
export interface Wearer { id: string; wears: Wears }

/** Items with no gender, or neutral ones, suit anyone. */
export const canWear = (wears: Wears | undefined, gender: string | null | undefined): boolean =>
  !wears || wears === 'any' || !gender || gender === 'neutral' || gender === wears;

/** Each child's size spans (see sizeSpans) and current size, for telling who wears a size at the same time. */
export interface HouseholdTiming {
  spans: ReadonlyMap<string, Readonly<Record<number, SizeSpan>>>;
  from: ReadonlyMap<string, number | null>;
}

/**
 * Goal progress for a household sharing one closet. Children who wear a size at the same time (twins, close siblings) share
 * it: each keeps their own goal, so together they need the sum, and any piece counts for whichever of them can wear it (by
 * gender), but only once. Pieces that only one child can wear go to that child first; the rest go to whoever is furthest
 * from their goal. Children who wear the size at different times hand pieces down, so each of them counts the whole closet.
 * Each goal's pool names the children it is shared with. A child past a size has no need in it. With timing, pieces that
 * fit several sizes are also shared between children in different sizes at the same time (see timedAllocation). With one
 * child (or no timing) this is the same as counting everything that fits for everyone in the size at once.
 */
export function householdProgress(
  goals: readonly Goal[],
  items: readonly InventoryItem[],
  shopping: readonly ShoppingItem[],
  wearers: readonly Wearer[],
  timing?: HouseholdTiming,
): GoalProgress[] {
  const wearsOf = new Map(wearers.map((w) => [w.id, w.wears]));
  const groups = new Map<string, Goal[]>();
  for (const g of goals) {
    const k = `${g.categoryId}|${g.size}`;
    groups.set(k, [...(groups.get(k) ?? []), g]);
  }
  const out = new Map<Goal, GoalProgress>();
  const past = (g: Goal) => { const f = timing?.from.get(g.childId); return f !== undefined && f !== null && g.size < f; };
  const pools: Goal[][] = [];
  for (const all of groups.values()) {
    for (const g of all) if (past(g)) out.set(g, { ...g, owned: 0, incoming: 0, remaining: 0, pool: 'past' });
    // Children in this size at the same time, joined into pools (a chain of overlaps is one pool).
    const live = all.filter((g) => !past(g));
    const mine: Goal[][] = [];
    for (const g of live) {
      const touching = mine.filter((p) => p.some((x) => spansOverlap(timing?.spans.get(x.childId)?.[g.size], timing?.spans.get(g.childId)?.[g.size])));
      const joined = [g, ...touching.flat()];
      for (const p of touching) mine.splice(mine.indexOf(p), 1);
      mine.push(joined);
    }
    pools.push(...mine);
  }
  const poolOf = new Map<Goal, string>();
  for (const gs of pools) for (const g of gs) poolOf.set(g, gs.map((x) => x.childId).sort().join(','));
  if (timing) {
    timedAllocation(pools.flat(), items, shopping, wearsOf, timing, (g, r) => out.set(g, { ...g, ...r, pool: poolOf.get(g) }));
    return goals.map((g) => out.get(g)!);
  }
  for (const gs of pools) {
    const { categoryId, size } = gs[0];
    const pool = poolOf.get(gs[0])!;
    const owned = new Map(gs.map((g) => [g.childId, 0]));
    const incoming = new Map(gs.map((g) => [g.childId, 0]));
    const targetOf = new Map(gs.map((g) => [g.childId, g.target]));
    const left = (c: string) => (targetOf.get(c) ?? 0) - (owned.get(c) ?? 0) - (incoming.get(c) ?? 0);
    const give = (elig: string[], n: number, into: Map<string, number>) => {
      for (let k = 0; k < n; k++) {
        let best = elig[0];
        for (const c of elig) if (left(c) > left(best)) best = c;
        into.set(best, (into.get(best) ?? 0) + 1);
      }
    };
    const kids = gs.map((g) => g.childId);
    const units = items
      .filter((i) => i.categoryId === categoryId && countsTowardSize(i, size))
      .map((i) => ({ n: i.quantity, elig: kids.filter((c) => canWear(wearsOf.get(c), i.gender)) }))
      .filter((u) => u.elig.length > 0)
      .sort((a, b) => a.elig.length - b.elig.length);
    for (const u of units) give(u.elig, u.n, owned);
    const coming = shopping
      .filter((s) => s.categoryId === categoryId && s.size === size && (s.status === 'ordered' || s.status === 'partially_received'))
      .reduce((t, s) => t + Math.max(0, s.ordered - s.received), 0);
    give(kids, coming, incoming);
    for (const g of gs) {
      const o = owned.get(g.childId) ?? 0;
      const inc = incoming.get(g.childId) ?? 0;
      out.set(g, { ...g, owned: o, incoming: inc, remaining: Math.max(0, g.target - o - inc), pool });
    }
  }
  return goals.map((g) => out.get(g)!);
}

/**
 * Sharing over time. A piece can be on only one child at a time, but it can be handed down: one swimsuit that fits 6-24M
 * covers a baby and then, later, a younger sibling, but not three children in that range at once, even when they are in
 * different sizes. So the closet is shared out at each moment a child starts a size (from today on): the goals being worn
 * then (each child's size at that moment) split the pieces that fit them, pieces only one of them can wear first, the rest
 * to whoever is furthest from their goal; pieces on order count for their own size after the closet. Each goal keeps its
 * worst moment: what it is short then is what it needs.
 */
function timedAllocation(
  live: readonly Goal[],
  items: readonly InventoryItem[],
  shopping: readonly ShoppingItem[],
  wearsOf: ReadonlyMap<string, Wears>,
  timing: HouseholdTiming,
  done: (g: Goal, r: { owned: number; incoming: number; remaining: number }) => void,
) {
  const byCat = new Map<string, Goal[]>();
  for (const g of live) byCat.set(g.categoryId, [...(byCat.get(g.categoryId) ?? []), g]);
  for (const [categoryId, gs] of byCat) {
    const spanOf = (g: Goal) => timing.spans.get(g.childId)?.[g.size];
    const moments = [...new Set(gs.map((g) => spanOf(g)?.start).filter((x): x is string => Boolean(x)))].sort();
    if (!moments.length) moments.push('');
    const worst = new Map<Goal, { owned: number; incoming: number; remaining: number }>();
    const pieces = items.filter((i) => i.categoryId === categoryId);
    const coming = shopping.filter((x) => x.categoryId === categoryId && (x.status === 'ordered' || x.status === 'partially_received'));
    for (const t of moments) {
      // Each child's goal being worn at this moment. A goal with no span counts at every moment, smallest size per child.
      const at = new Map<string, Goal>();
      for (const g of gs) {
        const sp = spanOf(g);
        const on = sp ? t !== '' && sp.start <= t && t < sp.end : true;
        if (!on) continue;
        const cur = at.get(g.childId);
        if (!cur || (spanOf(cur) === undefined && (sp !== undefined || g.size < cur.size))) at.set(g.childId, g);
      }
      const active = [...at.values()];
      if (!active.length) continue;
      const owned = new Map(active.map((g) => [g, 0]));
      const incoming = new Map(active.map((g) => [g, 0]));
      const left = (g: Goal) => g.target - (owned.get(g) ?? 0) - (incoming.get(g) ?? 0);
      const give = (elig: Goal[], n: number, into: Map<Goal, number>) => {
        for (let k = 0; k < n; k++) {
          let best = elig[0];
          for (const g of elig) if (left(g) > left(best)) best = g;
          into.set(best, (into.get(best) ?? 0) + 1);
        }
      };
      const units = pieces
        .map((i) => ({ n: i.quantity, elig: active.filter((g) => countsTowardSize(i, g.size) && canWear(wearsOf.get(g.childId), i.gender)) }))
        .filter((u) => u.elig.length > 0)
        .sort((x, y) => x.elig.length - y.elig.length);
      for (const u of units) give(u.elig, u.n, owned);
      for (const size of new Set(active.map((g) => g.size))) {
        const n = coming.filter((x) => x.size === size).reduce((tot, x) => tot + Math.max(0, x.ordered - x.received), 0);
        if (n) give(active.filter((g) => g.size === size), n, incoming);
      }
      for (const g of active) {
        const r = { owned: owned.get(g) ?? 0, incoming: incoming.get(g) ?? 0, remaining: Math.max(0, left(g)) };
        const w = worst.get(g);
        if (!w || r.remaining > w.remaining) worst.set(g, r);
      }
    }
    for (const g of gs) done(g, worst.get(g) ?? { owned: 0, incoming: 0, remaining: g.target });
  }
}

/** A child as the shared closet sees them: their current size range (null when not set) and what they wear. */
export interface Kid { id: string; name: string; from: number | null; to: number | null; wears: Wears }

/**
 * Who can wear a piece: children it fits now, children who will grow into it (it is above their size), and children who
 * have outgrown it. Gender rules apply; a child with no size set is left out.
 */
export function whoCanWear(i: InventoryItem, kids: readonly Kid[]): { now: Kid[]; later: Kid[]; past: Kid[] } {
  const now: Kid[] = [];
  const later: Kid[] = [];
  const past: Kid[] = [];
  if (i.fitFrom === null || i.fitTo === null) return { now, later, past };
  for (const k of kids) {
    if (k.from === null || !canWear(k.wears, i.gender)) continue;
    const top = Math.max(k.from, k.to ?? k.from);
    if (i.fitTo < k.from) {
      past.push(k);
      continue;
    }
    if (i.fitFrom > top) later.push(k);
    else now.push(k);
  }
  return { now, later, past };
}

/**
 * Hand-downs: pieces in use that no child fits now but a younger one will grow into (pack them away for that child), and
 * stored pieces that now fit a child (take them out). Grouped by the child they are for.
 */
export function handDowns(items: readonly InventoryItem[], kids: readonly Kid[]): { store: Map<string, InventoryItem[]>; unpack: Map<string, InventoryItem[]> } {
  const store = new Map<string, InventoryItem[]>();
  const unpack = new Map<string, InventoryItem[]>();
  const add = (m: Map<string, InventoryItem[]>, k: string, i: InventoryItem) => m.set(k, [...(m.get(k) ?? []), i]);
  for (const i of items) {
    const w = whoCanWear(i, kids);
    // Keyed by the children it is for (comma-separated ids): twins in the same size share one key.
    if (i.status === 'active' && w.now.length === 0 && w.later.length > 0) {
      // For whoever gets there first: the largest current size below it (everyone in that size).
      const top = Math.max(...w.later.map((k) => k.from ?? 0));
      add(store, w.later.filter((k) => (k.from ?? 0) === top).map((k) => k.id).sort().join(','), i);
    } else if (i.status === 'stored' && w.now.length > 0) {
      add(unpack, w.now.map((k) => k.id).sort().join(','), i);
    }
  }
  return { store, unpack };
}

/**
 * How a piece stands for the household, for the closet's All items view: it fits someone now; it is between children (one
 * has outgrown it, a younger one will grow into it); it is ahead for someone; everyone who could wear it has outgrown it;
 * nobody here wears its style; or its size is unknown.
 */
export type HouseholdFit =
  | { kind: 'fits'; kids: Kid[] }
  | { kind: 'between' | 'ahead'; kids: Kid[] }
  | { kind: 'outgrown' | 'style' | 'unknown'; kids: [] };

export function householdFit(i: InventoryItem, kids: readonly Kid[]): HouseholdFit {
  if (i.fitFrom === null || i.fitTo === null) return { kind: 'unknown', kids: [] };
  const w = whoCanWear(i, kids);
  if (w.now.length) return { kind: 'fits', kids: w.now };
  if (w.later.length) {
    // Whoever gets there first: the largest current size still below it. Children in that same size (twins, or siblings
    // in one size) are all next.
    const top = Math.max(...w.later.map((k) => k.from ?? 0));
    return { kind: w.past.length ? 'between' : 'ahead', kids: w.later.filter((k) => (k.from ?? 0) === top) };
  }
  if (w.past.length) return { kind: 'outgrown', kids: [] };
  return { kind: kids.some((k) => k.from !== null) ? 'style' : 'unknown', kids: [] };
}

/**
 * One item type and size for the whole household: the pool that needs the most (pools wear the size at different times, so
 * the closet only has to cover the biggest). Within a pool the children's goals add up.
 */
export function poolTotals(rows: readonly GoalProgress[]): { target: number; owned: number; incoming: number; remaining: number; shared: boolean } {
  const by = new Map<string, { target: number; owned: number; incoming: number; remaining: number }>();
  for (const r of rows) {
    if (r.pool === 'past') continue;
    const k = r.pool ?? 'all';
    const x = by.get(k) ?? { target: 0, owned: 0, incoming: 0, remaining: 0 };
    x.target += r.target; x.owned += r.owned; x.incoming += r.incoming; x.remaining += r.remaining;
    by.set(k, x);
  }
  // The line's numbers all come from one pool, the one that needs the most (then has the biggest goal), so goal, covered and
  // need add up: goal = covered + coming + need.
  const list = [...by.values()].sort((x, y) => y.remaining - x.remaining || y.target - x.target);
  const top = list[0] ?? { target: 0, owned: 0, incoming: 0, remaining: 0 };
  return { target: top.target, owned: Math.min(top.owned, top.target), incoming: top.incoming, remaining: top.remaining, shared: list.length > 1 };
}
