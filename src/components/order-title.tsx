'use client';

import { useState, type ReactNode } from 'react';
import { pencil } from '@/components/item-edit';
import { btnCls, btnGhostCls, inputCls } from '@/components/ui';
import { renameOrder } from '@/app/(app)/shopping/actions';

/**
 * An order's name with a pencil: tap to rename it in place (for orders that have arrived, which have no Edit order).
 * children is the name as it shows (a heading or bold text).
 */
export function OrderTitle({ orderId, name, back, children }: { orderId: string; name: string; back: string; children: ReactNode }) {
  const [editing, setEditing] = useState(false);
  if (!editing) {
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="min-w-0">{children}</span>
        <button type="button" onClick={() => setEditing(true)} aria-label={`Rename ${name}`}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-accent hover:bg-accent-soft">{pencil}</button>
      </span>
    );
  }
  return (
    <form action={renameOrder} className="flex w-full flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={orderId} />
      <input type="hidden" name="back" value={back} />
      <input className={`${inputCls} min-w-0 flex-1`} name="name" defaultValue={name} maxLength={80} required autoFocus aria-label="Order name" />
      <button type="submit" className={btnCls}>Save</button>
      <button type="button" className={btnGhostCls} onClick={() => setEditing(false)}>Cancel</button>
    </form>
  );
}
