'use client';

import { Crown } from '@/components/premium';
import { FREE_LIMITS } from '@/lib/plan';
import type { ReceiveMode } from '@/lib/receive';

export { afterReceive, defaultMode, receiveButton, type ReceiveMode } from '@/lib/receive';

/**
 * Step 2 of receiving: one choice for everything picked. Photos & details now, into the closet without them, or not yet
 * (received, waiting under Received, not in closet). On the free plan, what doesn't fit waits; with no room at all only
 * "not yet" is left. allowLater: false for pieces that are already waiting.
 */
export function ReceiveChoice({ total, room, mode, onMode, allowLater = true }: { total: number; room: number | null; mode: ReceiveMode; onMode: (m: ReceiveMode) => void; allowLater?: boolean }) {
  const fits = room === null ? total : Math.min(total, room);
  const full = room === 0;
  const tight = !full && fits < total;
  const note = tight ? `${fits} fit in your closet. The other ${total - fits} wait under Received, not in closet.` : null;
  const opts: { m: ReceiveMode; title: string; sub: string; off?: boolean }[] = [
    { m: 'photos', title: 'Add photos & details now', sub: full ? 'Needs room in the closet.' : 'Go through each piece: photo, brand, tags.', off: full },
    { m: 'now', title: 'Add to closet now', sub: full ? 'Needs room in the closet.' : 'Without photos and details; you can add them later. They count toward goals right away.', off: full },
    ...(allowLater ? [{ m: 'later' as const, title: 'Don’t add to closet yet', sub: full ? 'They wait under Orders → Received, not in closet. Donate or sell a few pieces to make room, or upgrade.' : 'They wait under Orders → Received, not in closet.' }] : []),
  ];
  return (
    <div className="flex flex-col gap-2" role="radiogroup" aria-label="What to do with them">
      {full && <p className="text-sm">Your closet is full ({FREE_LIMITS.items} pieces), so they can’t go in yet.</p>}
      {opts.map((o) => {
        const on = mode === o.m;
        return (
          <button key={o.m} type="button" role="radio" aria-checked={on} disabled={o.off} onClick={() => onMode(o.m)}
            className={`flex items-start gap-3 rounded-xl px-3.5 py-3 text-left ${on ? 'border-2 border-accent bg-accent-soft' : 'border border-line bg-surface'} disabled:opacity-60`}>
            <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-accent' : 'border-line'}`}>{on && <span className="size-2.5 rounded-full bg-accent" />}</span>
            <span className="flex flex-1 flex-col gap-0.5">
              <b className="flex items-center gap-1.5">{o.title}{o.off && <Crown />}</b>
              <span className="text-xs text-muted">{o.sub}</span>
              {note && o.m !== 'later' && <span className="mt-1 rounded-lg bg-hi/30 px-2 py-1 text-xs">{note}</span>}
            </span>
          </button>
        );
      })}
      {room !== null && (full || tight) && <p className="flex items-center gap-1.5 text-xs text-muted"><Crown /> Free closets hold {FREE_LIMITS.items} pieces. Premium has no limit.</p>}
    </div>
  );
}
