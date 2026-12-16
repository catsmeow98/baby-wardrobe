/**
 * Free plan: how many of each line go into the closet now, in list order, given the room left (null = no limit).
 * The rest of each line is received to add later.
 */
export function fitInRoom(qtys: readonly number[], room: number | null): number[] {
  let left = room ?? Number.POSITIVE_INFINITY;
  return qtys.map((q) => {
    const n = Math.max(0, Math.min(q, left));
    left -= n;
    return n;
  });
}
