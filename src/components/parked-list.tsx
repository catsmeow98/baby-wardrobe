'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ItemIcon } from '@/components/item-icon';
import { Crown, PremiumLock } from '@/components/premium';
import { btnCls, btnGhostCls } from '@/components/ui';
import { addParked } from '@/app/(app)/shopping/actions';
import { FREE_LIMITS } from '@/lib/plan';
import { ReceiveChoice, afterReceive, receiveButton, type ReceiveMode } from '@/components/receive-choice';

export interface ParkedRow { item: string; typeName: string; sizeLabel: string; icon: string; parked: number }

/**
 * Received, not in closet: pieces marked received but added later (no room on the free plan, or no time for photos then).
 * Choose how many of each go in now, then photos & details now or later; they go in as one trip.
 */
export function ParkedList({ rows, room, returnTo, inCard = false }: { rows: ParkedRow[]; room: number | null; returnTo: string; /** Inside an order's card: no frame of its own. */ inCard?: boolean }) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [mode, setMode] = useState<ReceiveMode>('photos');
  // What fits goes in first, in list order.
  const fit: Record<string, number> = {};
  let left = room ?? Number.POSITIVE_INFINITY;
  for (const r of rows) { const n = Math.min(r.parked, left); fit[r.item] = n; left -= n; }
  const q = (r: ParkedRow) => qty[r.item] ?? fit[r.item];
  const total = rows.reduce((t, r) => t + q(r), 0);
  const all = rows.reduce((t, r) => t + r.parked, 0);
  const over = room !== null && total > room;
  const step = 'flex size-9 items-center justify-center rounded-full border border-line bg-surface text-lg font-bold text-accent disabled:opacity-40';

  async function add() {
    setSaving(true);
    setError(null);
    try {
      const res = await addParked(rows.filter((r) => q(r) > 0).map((r) => ({ item: r.item, qty: q(r) })));
      if (res.error) setError(res.error);
      if (res.trip) router.push(afterReceive(mode, returnTo, res.trip, total, 0));
      else router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    }
    setSaving(false);
  }

  return (
    <section className={inCard ? 'flex flex-col gap-2 rounded-lg bg-bg p-3' : 'flex flex-col gap-2 rounded-xl border border-line bg-surface p-4'}>
      <div className="flex flex-col">
        <b className="text-sm">Received, not in closet · {all}</b>
        <span className="text-xs text-muted">These arrived but aren&apos;t in the closet yet, so they don&apos;t count toward goals. Add them when you&apos;re ready.</span>
      </div>
      <ul className="flex flex-col">
        {rows.map((r) => (
          <li key={r.item} className="flex items-center gap-2 border-t border-line py-2 first:border-t-0">
            <ItemIcon itemKey={r.icon} size={22} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1"><b className="block">{r.typeName} {r.sizeLabel}</b><span className="text-xs text-muted">{r.parked} waiting</span></span>
            {room !== 0 && (
              <span className="flex shrink-0 items-center gap-1.5" role="group" aria-label={`${r.typeName} ${r.sizeLabel} to add`}>
                <button type="button" className={step} aria-label="One fewer" disabled={q(r) <= 0} onClick={() => setQty((x) => ({ ...x, [r.item]: q(r) - 1 }))}>−</button>
                <output className="w-6 text-center font-bold tabular-nums">{q(r)}</output>
                <button type="button" className={step} aria-label="One more" disabled={q(r) >= r.parked} onClick={() => setQty((x) => ({ ...x, [r.item]: q(r) + 1 }))}>+</button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {room === 0 ? (
        <PremiumLock title="Add received pieces" what={`The free plan holds ${FREE_LIMITS.items} pieces and the closet is full. Premium has no limit, so everything that arrives can go in.`}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-surface text-sm font-bold">Add to closet <Crown /></PremiumLock>
      ) : (
        <>
          {room !== null && room < all && <p className="text-xs text-muted">Room for {room} more on the free plan. Premium has no limit.</p>}
          {over && <p role="alert" className="text-sm text-bad">Only {room} fit in the closet on the free plan.</p>}
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          {choosing ? (
            <>
              <ReceiveChoice total={total} room={null} mode={mode} onMode={setMode} allowLater={false} />
              <div className="flex gap-2">
                <button type="button" className={btnGhostCls} onClick={() => setChoosing(false)}>Back</button>
                <button type="button" className={`${btnCls} flex-1 justify-center`} disabled={saving || total === 0 || over} onClick={add}>
                  {saving ? 'Adding…' : receiveButton(mode, total, null)}
                </button>
              </div>
            </>
          ) : (
            <button type="button" className={`${btnCls} w-full justify-center`} disabled={total === 0 || over} onClick={() => setChoosing(true)}>
              {`Add ${total} to the closet`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
