import { countsTowardSize } from './fit';
import type { Goal, GoalProgress, InventoryItem, ShoppingItem } from './types';

/** Which items a child wears by gender: everything, or girl's (or boy's) and neutral ones. */
export type Wears = 'any' | 'girl' | 'boy';
export interface Wearer { id: string; wears: Wears }

/** Items with no gender, or neutral ones, suit anyone. */
export const canWear = (wears: Wears | undefined, gender: string | null | undefined): boolean =>
  !wears || wears === 'any' || !gender || gender === 'neutral' || gender === wears;

/**
 * Goal progress for a household sharing one closet. Each child keeps their own goals, so two children in the same size need
 * twice as many pieces; any piece counts for whichever of them can wear it (by gender), but only once. Pieces that only one
 * child can wear go to that child first; the rest go to whoever is furthest from their goal. Pieces on order count the same
 * way, after the closet. With one child this is the same as counting everything that fits.
 */
export function householdProgress(
  goals: readonly Goal[],
  items: readonly InventoryItem[],
  shopping: readonly ShoppingItem[],
  wearers: readonly Wearer[],
): GoalProgress[] {
  const wearsOf = new Map(wearers.map((w) => [w.id, w.wears]));
  const groups = new Map<string, Goal[]>();
  for (const g of goals) {
    const k = `${g.categoryId}|${g.size}`;
    groups.set(k, [...(groups.get(k) ?? []), g]);
  }
  const out = new Map<Goal, GoalProgress>();
  for (const gs of groups.values()) {
    const { categoryId, size } = gs[0];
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
      out.set(g, { ...g, owned: o, incoming: inc, remaining: Math.max(0, g.target - o - inc) });
    }
  }
  return goals.map((g) => out.get(g)!);
}

/** A child as the shared closet sees them: their current size range (null when not set) and what they wear. */
export interface Kid { id: string; name: string; from: number | null; to: number | null; wears: Wears }

/**
 * Who can wear a piece: children it fits now, and children who will grow into it (it is above their size). Gender rules
 * apply; a child with no size set is left out.
 */
export function whoCanWear(i: InventoryItem, kids: readonly Kid[]): { now: Kid[]; later: Kid[] } {
  const now: Kid[] = [];
  const later: Kid[] = [];
  if (i.fitFrom === null || i.fitTo === null) return { now, later };
  for (const k of kids) {
    if (k.from === null || !canWear(k.wears, i.gender)) continue;
    const top = Math.max(k.from, k.to ?? k.from);
    if (i.fitTo < k.from) continue;
    if (i.fitFrom > top) later.push(k);
    else now.push(k);
  }
  return { now, later };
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
    if (i.status === 'active' && w.now.length === 0 && w.later.length > 0) {
      // For the child who gets there first: the one with the largest current size below it.
      const next = [...w.later].sort((a, b) => (b.from ?? 0) - (a.from ?? 0))[0];
      add(store, next.id, i);
    } else if (i.status === 'stored' && w.now.length > 0) {
      add(unpack, w.now[0].id, i);
    }
  }
  return { store, unpack };
}
