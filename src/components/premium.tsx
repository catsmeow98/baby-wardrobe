'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Sheet } from '@/components/sheet';
import { PRICE } from '@/lib/plan';

/** The Premium mark: a small gold crown beside anything Premium, shown on free accounts only. */
export function Crown({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-label="Premium" role="img" className={`inline-block shrink-0 text-[#BA7517] ${className}`}
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z" />
    </svg>
  );
}

const UPGRADE_HREF = '/settings?s=plan';

/** The one upgrade line under a preview or in a sheet. */
export function UpgradeLine({ what }: { what: string }) {
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <p>{what}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={UPGRADE_HREF} className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-sm font-bold text-accent-ink">Upgrade to Premium</Link>
        <span className="text-xs text-muted">${PRICE.month} a month or ${PRICE.year} a year</span>
      </div>
    </div>
  );
}

/**
 * A Premium control on a free account: looks like the real one with a crown, and tapping it explains the feature and how
 * to get it instead of doing nothing.
 */
export function PremiumLock({ children, title, what, className = '' }: { children: ReactNode; title: string; what: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-label={`${title} (Premium)`}>{children}</button>
      {open && (
        <Sheet label={`${title}: Premium`} onClose={() => setOpen(false)}>
          <p className="flex items-center gap-2 font-display text-lg font-bold"><Crown className="size-5" />{title}</p>
          <UpgradeLine what={what} />
          <div className="flex justify-end"><button type="button" className="tap text-sm text-muted underline" onClick={() => setOpen(false)}>Not now</button></div>
        </Sheet>
      )}
    </>
  );
}

/** A Premium section on a free account: labeled "Preview", its content faded and blurred, and what it does with the upgrade. */
export function PremiumPreview({ title, what, note = 'Sample data', children }: { title: string; what: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 font-bold">{title}<Crown /></h2>
        <span className="rounded-full bg-[#FAEEDA] px-2.5 py-0.5 text-xs font-bold text-[#633806]">Preview</span>
      </div>
      <div aria-hidden="true" className="pointer-events-none select-none opacity-50 blur-[2px]">{children}</div>
      <p className="text-xs text-muted">{note}</p>
      <div className="border-t border-line pt-3"><UpgradeLine what={what} /></div>
    </section>
  );
}
