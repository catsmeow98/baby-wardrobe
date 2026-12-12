/**
 * Sizes a child will wear with no goals at all, below a size that has some: from the size they wear now up to their biggest
 * size with goals. A younger sibling given an older child's goals usually starts with such a gap (the older one's goals
 * began at a bigger size). Sizes after the last one with goals are not a gap: nobody has planned that far yet.
 */
export function goalGap(goalSizes: readonly number[], from: number, sizes: readonly number[], allowed?: readonly number[]): number[] {
  if (!goalSizes.length) return [];
  const top = Math.max(...goalSizes);
  return sizes.filter((s) => s >= from && s < top && !goalSizes.includes(s) && (!allowed || allowed.includes(s)));
}

/** The cookie that remembers "Leave empty" for a child's gap, and the value it holds: the gap's sizes. */
export const gapCookie = (childId: string) => `gapack_${childId}`;
export const gapSignature = (gap: readonly number[]) => gap.join('.');
