'use client';

import { useState, type ReactNode } from 'react';
import { Sheet } from '@/components/sheet';

/** A button that opens its content in a sheet over the page, such as a form that would otherwise fill the page. */
export function PopupSheet({ button, label, buttonClass, defaultOpen = false, children }: {
  button: ReactNode; label: string; buttonClass: string; defaultOpen?: boolean; children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <button type="button" className={buttonClass} onClick={() => setOpen(true)}>{button}</button>
      {open && (
        <Sheet label={label} onClose={() => setOpen(false)}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">{label}</h2>
            <button type="button" className="flex size-9 items-center justify-center rounded-full text-xl text-muted" aria-label="Close" onClick={() => setOpen(false)}>×</button>
          </div>
          {children}
        </Sheet>
      )}
    </>
  );
}
