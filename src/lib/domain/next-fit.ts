import type { Kid } from './household';

/**
 * Who a size is for by default: a child it fits now; else the child who will grow into it next (the largest size still
 * below it); else, for a size everyone is past, the youngest. Null with no sizes set.
 */
export function nextFitFor(order: number, kids: readonly Kid[]): Kid | null {
  const sized = kids.filter((k) => k.from !== null);
  const now = sized.find((k) => k.from! <= order && order <= (k.to ?? k.from!));
  if (now) return now;
  const below = sized.filter((k) => (k.to ?? k.from!) < order).sort((a, b) => (b.to ?? b.from!) - (a.to ?? a.from!));
  if (below.length) return below[0];
  return [...sized].sort((a, b) => a.from! - b.from!)[0] ?? null;
}

/** Everyone a size fits now (twins get both), else the one child who will grow into it next (see nextFitFor). */
export function nextFitKids(order: number, kids: readonly Kid[]): Kid[] {
  const now = kids.filter((k) => k.from !== null && k.from <= order && order <= (k.to ?? k.from));
  if (now.length) return now;
  const next = nextFitFor(order, kids);
  return next ? [next] : [];
}
