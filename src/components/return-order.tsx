'use client';

import { useState } from 'react';
import { btnGhostCls } from '@/components/ui';
import { returnOrder } from '@/app/(app)/shopping/actions';

export interface ReturnableItem { id: string; name: string; detail: string; url?: string }

/**
 * Return or delete an order that has arrived. Return: everything on it counts as cancelled and it shows as Returned. Delete:
 * the order and its record go. Either way, the ticked closet items from it are deleted (all ticked to start for a return,
 * none for a delete), and pieces still waiting for photos go.
 */
export function ReturnOrder({ orderId, items }: { orderId: string; items: ReturnableItem[] }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'return' | 'delete'>('return');
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(items.map((i) => i.id)));
  const [busy, setBusy] = useState(false);
  const choose = (m: 'return' | 'delete') => {
    setMode(m);
    setTicked(new Set(m === 'return' ? items.map((i) => i.id) : []));
  };
  if (!open) return <button type="button" className={`${btnGhostCls} self-start`} onClick={() => setOpen(true)}>Return or delete this order</button>;
  return (
    <form action={returnOrder} onSubmit={() => setBusy(true)} className="flex flex-col gap-3">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="mode" value={mode} />
      <div className="flex flex-col gap-2" role="radiogroup" aria-label="What happened">
        {([['return', 'It was returned', 'Everything on it counts as cancelled, and History shows it as Returned.'],
          ['delete', 'Delete the order', 'Removes the order and its record, as if it never happened. For mistakes.']] as const).map(([m, label, help]) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => choose(m)}
            className={`flex flex-col items-start rounded-xl border p-3 text-left ${mode === m ? 'border-accent bg-accent-soft' : 'border-line bg-surface'}`}>
            <b>{label}</b><span className="text-sm text-muted">{help}</span>
          </button>
        ))}
      </div>
      {items.length > 0 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">Remove these from the closet?</legend>
          <div className="flex gap-3 text-sm">
            <button type="button" className="text-accent underline" onClick={() => setTicked(new Set(items.map((i) => i.id)))}>Tick all</button>
            <button type="button" className="text-accent underline" onClick={() => setTicked(new Set())}>Tick none</button>
          </div>
          <ul className="flex flex-col gap-1.5">
            {items.map((i) => (
              <li key={i.id}>
                <label className="flex items-center gap-3 rounded-lg border border-line bg-bg p-2">
                  <input type="checkbox" name="remove" value={i.id} checked={ticked.has(i.id)} className="size-5 accent-accent"
                    onChange={(e) => setTicked((s) => { const n = new Set(s); if (e.target.checked) n.add(i.id); else n.delete(i.id); return n; })} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {i.url ? <img src={i.url} alt="" className="size-12 rounded-md bg-line object-contain" /> : <span className="size-12 rounded-md bg-line/60" />}
                  <span className="flex min-w-0 flex-col"><b className="truncate">{i.name}</b><span className="text-xs text-muted">{i.detail}</span></span>
                </label>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">Unticked items stay in the closet. Pieces still waiting for photos are removed either way.</p>
        </fieldset>
      ) : (
        <p className="text-sm text-muted">No closet items are linked to this order, so nothing in the closet changes (pieces still waiting for photos are removed).</p>
      )}
      {mode === 'delete' && (
        <label className="flex items-start gap-2 rounded-lg bg-bad-soft p-3 text-sm text-bad">
          <input type="checkbox" name="confirm" value="yes" required className="mt-0.5 size-4" />
          Delete this order for good. This cannot be undone.
        </label>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className={mode === 'delete' ? 'rounded-lg bg-bad-soft px-4 py-2 font-bold text-bad' : 'rounded-lg bg-accent px-4 py-2 font-bold text-accent-ink'}>
          {busy ? 'Saving…' : mode === 'delete' ? `Delete order${ticked.size ? ` and ${ticked.size} item${ticked.size === 1 ? '' : 's'}` : ''}` : `Mark returned${ticked.size ? ` and remove ${ticked.size} item${ticked.size === 1 ? '' : 's'}` : ''}`}
        </button>
        <button type="button" className="tap text-sm text-accent underline" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
