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

export type ReceiveMode = 'photos' | 'now' | 'later';

/** Where to go after receiving: the photo flow for the trip, or back with a note. */
export function afterReceive(mode: ReceiveMode, returnTo: string, trip: string | null | undefined, now: number, waiting: number): string {
  const url = new URL(returnTo, 'https://x.invalid');
  url.searchParams.delete('ok');
  url.searchParams.delete('trip');
  if (mode === 'photos' && trip && now > 0) {
    return `/closet/bulk?trip=${trip}&back=${encodeURIComponent(url.pathname + url.search)}`;
  }
  const parts = [
    now ? `${now} piece${now === 1 ? '' : 's'} added to the closet. Add photos and details anytime from Home.` : '',
    waiting ? `${waiting} piece${waiting === 1 ? '' : 's'} wait${waiting === 1 ? 's' : ''} under Orders → Received, not in closet.` : '',
  ].filter(Boolean);
  if (parts.length) url.searchParams.set('ok', parts.join(' '));
  return url.pathname + url.search;
}

/** The default choice: photos now, unless nothing fits. */
export const defaultMode = (room: number | null): ReceiveMode => (room === 0 ? 'later' : 'photos');

/** The step-2 button's words. */
export function receiveButton(mode: ReceiveMode, total: number, room: number | null): string {
  const fits = room === null ? total : Math.min(total, room);
  if (mode === 'later' || fits === 0) return 'Mark received';
  if (fits < total) return `Add ${fits} · ${total - fits} wait`;
  return mode === 'photos' ? 'Next: photos' : `Add ${total} to the closet`;
}
