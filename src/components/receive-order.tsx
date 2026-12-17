'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ItemIcon } from '@/components/item-icon';
import { Sheet } from '@/components/sheet';
import { btnCls, btnGhostCls } from '@/components/ui';
import { receiveOrder } from '@/app/(app)/shopping/actions';
import { fitInRoom } from '@/lib/receive';
import { ReceiveChoice, afterReceive, defaultMode, receiveButton, type ReceiveMode } from '@/components/receive-choice';

export interface ReceiveLine { item: string; typeName: string; sizeLabel: string; icon: string; outstanding: number }

/**
 * Receive for one order, in two steps. 1: tick what arrived and set how many (all of it to start); the rest stays on order.
 * 2: one choice for all of it: photos & details now (straight to the photo flow), into the closet without them, or not yet
 * (received, waiting under Received, not in closet). On the free plan what doesn't fit waits.
 */
export function ReceiveOrder({ orderId, name, lines, returnTo, wide = false, room = null, children, triggerCls }: { /** A custom trigger (a To do row): what the button shows. */ children?: React.ReactNode; triggerCls?: string; orderId: string; name: string; lines: ReceiveLine[]; returnTo: string; /** A full-width Mark received button, for an order card. */ wide?: boolean; /** Free plan: pieces of room left in the closet (null = no limit). */ room?: number | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<'pick' | 'choose'>('pick');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [mode, setMode] = useState<ReceiveMode>(defaultMode(room));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = (l: ReceiveLine) => qty[l.item] ?? l.outstanding;
  const total = lines.reduce((t, l) => t + q(l), 0);
  const all = lines.reduce((t, l) => t + l.outstanding, 0);
  const fits = fitInRoom(lines.map((l) => (mode === 'later' ? 0 : q(l))), room);
  const totalNow = fits.reduce((t, n) => t + n, 0);
  const step = 'flex size-9 items-center justify-center rounded-full border border-line bg-surface text-lg font-bold text-accent disabled:opacity-40';
  const tick = (on: boolean) => <span aria-hidden="true" className={`flex size-[22px] shrink-0 items-center justify-center rounded-md text-sm font-extrabold ${on ? 'bg-accent text-accent-ink' : 'border-2 border-line'}`}>{on ? '✓' : ''}</span>;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await receiveOrder(orderId, lines.map((l, n) => ({ item: l.item, qty: fits[n], park: q(l) - fits[n] })));
      if (res.error || !res.trip) setError(res.error ?? 'We could not record that delivery.');
      else {
        setOpen(false);
        router.push(afterReceive(mode, returnTo, res.trip, totalNow, total - totalNow));
      }
    } catch {
      setError('Could not reach the server. Try again.');
    }
    setSaving(false);
  }

  return (
    <>
      <button type="button" className={children ? triggerCls : wide ? `${btnCls} w-full justify-center` : btnCls} onClick={() => { setQty({}); setStage('pick'); setMode(defaultMode(room)); setError(null); setOpen(true); }}>{children ?? (wide ? 'Mark received' : 'Receive')}</button>
      {open && (
        <Sheet onClose={() => setOpen(false)} label={`Receive ${name}`}>
          <p className="text-xs text-muted">{name} · step {stage === 'pick' ? 1 : 2} of 2</p>
          {stage === 'pick' ? (
            <>
              <h2 className="-mt-2 font-display text-lg font-bold">What arrived?</h2>
              <p className="-mt-2 text-sm text-muted">Tick what came and set how many. Anything left stays on the order, still coming.</p>
              <div className="flex items-baseline justify-between text-sm">
                <b>{total} of {all} pieces</b>
                <span className="flex gap-3 font-semibold text-accent">
                  <button type="button" onClick={() => setQty({})}>All</button>
                  <button type="button" onClick={() => setQty(Object.fromEntries(lines.map((l) => [l.item, 0])))}>None</button>
                </span>
              </div>
              <ul className="flex max-h-[45vh] flex-col overflow-y-auto">
                {lines.map((l) => (
                  <li key={l.item} className="flex items-center gap-2 border-t border-line py-2 first:border-t-0">
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-pressed={q(l) > 0}
                      onClick={() => setQty((x) => ({ ...x, [l.item]: q(l) > 0 ? 0 : l.outstanding }))}>
                      {tick(q(l) > 0)}
                      <ItemIcon itemKey={l.icon} size={22} className="shrink-0 text-accent" />
                      <span className="min-w-0 flex-1"><b className={`block ${q(l) ? '' : 'text-muted'}`}>{l.typeName} {l.sizeLabel}</b><span className="text-xs text-muted">{l.outstanding} on the way</span></span>
                    </button>
                    <span className="flex shrink-0 items-center gap-1.5" role="group" aria-label={`${l.typeName} ${l.sizeLabel} arrived`}>
                      <button type="button" className={step} aria-label="One fewer arrived" disabled={q(l) <= 0} onClick={() => setQty((x) => ({ ...x, [l.item]: q(l) - 1 }))}>−</button>
                      <output className="w-6 text-center font-bold tabular-nums">{q(l)}</output>
                      <button type="button" className={step} aria-label="One more arrived" disabled={q(l) >= l.outstanding} onClick={() => setQty((x) => ({ ...x, [l.item]: q(l) + 1 }))}>+</button>
                    </span>
                  </li>
                ))}
              </ul>
              {total > 0 && total < all && <p className="text-sm text-muted">{all - total} still coming. The order stays open for them.</p>}
              <div className="flex justify-end gap-2">
                <button type="button" className={btnGhostCls} onClick={() => setOpen(false)}>Cancel</button>
                <button type="button" className={btnCls} disabled={total === 0} onClick={() => setStage('choose')}>{`Next · ${total} piece${total === 1 ? '' : 's'}`}</button>
              </div>
            </>
          ) : (
            <>
              <h2 className="-mt-2 font-display text-lg font-bold">{total} piece{total === 1 ? '' : 's'} arrived</h2>
              <p className="-mt-1 text-sm">What would you like to do with them?</p>
              <ReceiveChoice total={total} room={room} mode={mode} onMode={setMode} />
              {error && <p role="alert" className="text-sm text-bad">{error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" className={btnGhostCls} onClick={() => setStage('pick')}>Back</button>
                <button type="button" className={btnCls} disabled={saving} onClick={save}>{saving ? 'Saving…' : receiveButton(mode, total, room)}</button>
              </div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
