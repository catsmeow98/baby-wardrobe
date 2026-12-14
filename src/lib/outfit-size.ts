/**
 * An outfit's size, from where its pieces' fit ranges overlap (size orders): every piece fits "6-9M", or "6-9M to 9-12M".
 * With no size they all share, it is mixed: the size most pieces share, and the pieces that don't. Pieces with no size set
 * are left out and counted.
 */
export type OutfitSize =
  | { kind: 'range'; from: number; to: number; unknown: number }
  | { kind: 'mixed'; best: number; odd: number[]; unknown: number }
  | { kind: 'none'; unknown: number };

export function outfitSize(pieces: readonly (readonly number[])[]): OutfitSize {
  const sized = pieces.map((p, i) => ({ i, p })).filter((x) => x.p.length > 0);
  const unknown = pieces.length - sized.length;
  if (!sized.length) return { kind: 'none', unknown };
  const shared = sized[0].p.filter((o) => sized.every((x) => x.p.includes(o)));
  if (shared.length) return { kind: 'range', from: Math.min(...shared), to: Math.max(...shared), unknown };
  // The size most pieces fit (the smaller on a tie), and the pieces that don't.
  const count = new Map<number, number>();
  for (const x of sized) for (const o of new Set(x.p)) count.set(o, (count.get(o) ?? 0) + 1);
  const best = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  return { kind: 'mixed', best, odd: sized.filter((x) => !x.p.includes(best)).map((x) => x.i), unknown };
}

/** "6-9M", "6-9M to 9-12M", "Mixed sizes", or null with no sizes; name = a size order's name. */
export function outfitSizeText(s: OutfitSize, name: (order: number) => string): string | null {
  if (s.kind === 'range') return s.from === s.to ? name(s.from) : `${name(s.from)} to ${name(s.to)}`;
  if (s.kind === 'mixed') return 'Mixed sizes';
  return null;
}
