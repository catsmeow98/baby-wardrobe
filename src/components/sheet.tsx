'use client';

import { useEffect } from 'react';

/** A panel that slides up from the bottom, over the page and its navigation. Tapping outside closes it. */
/** layer: the stacking level, for a sheet opened over something that already sits above the page (such as the survey). */
export function Sheet({ children, onClose, label, layer = 'z-50' }: { children: React.ReactNode; onClose: () => void; label: string; layer?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className={`fixed inset-0 ${layer} flex items-end justify-center bg-black/40`} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full flex-col gap-3 overflow-y-auto rounded-t-2xl bg-bg p-4 pb-[calc(2rem+var(--safe-bottom))] shadow-xl sm:max-w-md">
        {children}
      </div>
    </div>
  );
}
