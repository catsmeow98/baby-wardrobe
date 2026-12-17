'use client';

import { useState, type ReactNode } from 'react';
import { Sheet } from '@/components/sheet';

/**
 * Home's To do rows. Every row looks the same: icon, title, a short note, and one chevron; the whole row is the tap
 * target. Only goal rows add a small quick reply under it (passed as `quick`).
 */
export const tapCls = 'flex min-h-14 w-full items-center gap-3 py-2 text-left';

export function TodoBody({ icon, tone, title, note }: { icon: ReactNode; tone: 'warn' | 'accent' | 'muted' | 'hi'; title: ReactNode; note: ReactNode }) {
  const toneCls = tone === 'warn' ? 'bg-warn-soft text-warn' : tone === 'accent' ? 'bg-accent-soft text-accent' : tone === 'hi' ? 'bg-hi/40 text-hi-ink' : 'bg-line text-muted';
  return (
    <>
      <span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${toneCls}`}>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col"><b className="text-sm [overflow-wrap:anywhere]">{title}</b><span className="text-xs text-muted">{note}</span></span>
      <span aria-hidden="true" className="shrink-0 text-2xl font-light leading-none text-muted">›</span>
    </>
  );
}

/** A row that opens a sheet listing several tasks (one child's goals, or the pieces to finish). */
export function TodoSheet({ label, heading, intro, row, children }: { label: string; heading: ReactNode; intro?: ReactNode; row: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={tapCls} aria-label={label} onClick={() => setOpen(true)}>{row}</button>
      {open && (
        <Sheet label={label} onClose={() => setOpen(false)}>
          <h2 className="font-display text-lg font-bold">{heading}</h2>
          {intro && <p className="-mt-2 text-sm text-muted">{intro}</p>}
          <ul className="flex flex-col">{children}</ul>
        </Sheet>
      )}
    </>
  );
}
