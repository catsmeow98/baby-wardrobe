'use client';

import { useEffect, useState } from 'react';
import { endToast, heldIds, subscribeToast, type Toast } from '@/lib/toast';

/** The one message bar, above the bottom menu (and the cart bar on Shopping). Mounted once, in the app layout. */
export function Toaster() {
  const [t, setT] = useState<Toast | null>(null);
  const [held, setHeld] = useState<string[]>([]);
  useEffect(() => subscribeToast((x) => { setT(x); setHeld(heldIds()); }), []);
  useEffect(() => {
    if (!t) return;
    const timer = window.setTimeout(() => endToast('finish', t.id), t.ms ?? 5000);
    // Leaving the app: a held-back delete goes ahead now rather than being lost.
    const away = () => { if (document.visibilityState === 'hidden') endToast('finish', t.id); };
    document.addEventListener('visibilitychange', away);
    window.addEventListener('pagehide', away);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', away); window.removeEventListener('pagehide', away); };
  }, [t]);
  const ids = [...(t?.hide ?? []), ...held];
  const hide = ids.length ? ids.map((id) => `[data-del-id="${id.replace(/[^\w-]/g, '')}"]`).join(',') + '{display:none!important}' : '';
  return (
    <>
      {hide && <style>{hide}</style>}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--nav-h,0px)+var(--bar-h,0px)+0.75rem)] z-[70] mx-auto flex max-w-md justify-center md:bottom-[calc(var(--bar-h,0px)+1.5rem)]">
        {t && (
          <div role="status" className="pointer-events-auto flex min-h-12 w-full items-center justify-between gap-3 rounded-xl bg-ink py-1.5 pl-4 pr-1.5 text-sm text-bg shadow-lg">
            <span className="min-w-0">{t.text}</span>
            {t.undo
              ? <button type="button" onClick={() => endToast('undo', t.id)} className="min-h-11 shrink-0 rounded-lg px-3 font-bold text-accent-soft underline">Undo</button>
              : <button type="button" onClick={() => endToast('finish', t.id)} aria-label="Dismiss" className="flex size-11 shrink-0 items-center justify-center text-lg opacity-70">×</button>}
          </div>
        )}
      </div>
    </>
  );
}
