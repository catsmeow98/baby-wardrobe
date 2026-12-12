'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * A panel that slides up from the bottom, over the page and its navigation. It has no close button: changes inside save as
 * they're made, and it closes by tapping outside it, the back button or Escape, or by pulling its drag bar down.
 * layer: the stacking level, for a sheet opened over something that already sits above the page (such as the survey).
 */
export function Sheet({ children, onClose, label, layer = 'z-50' }: { children: React.ReactNode; onClose: () => void; label: string; layer?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Pulling the drag bar down moves the panel with the finger; let go past a quarter of its height (or with a quick flick)
  // and it closes, otherwise it springs back.
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number } | null>(null);
  const [dy, setDy] = useState(0);
  const onDown = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, t: Date.now() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (drag.current) setDy(Math.max(0, e.clientY - drag.current.y));
  };
  const onUp = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const moved = Math.max(0, e.clientY - drag.current.y);
    const fast = moved > 40 && moved / Math.max(1, Date.now() - drag.current.t) > 0.6;
    drag.current = null;
    if (moved > (panel.current?.offsetHeight ?? 400) / 4 || fast) onClose();
    else setDy(0);
  };

  return (
    <div className={`fixed inset-0 ${layer} flex items-end justify-center bg-black/40`} onClick={onClose}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}
        style={{ transform: dy ? `translateY(${dy}px)` : undefined, transition: drag.current ? 'none' : 'transform 0.2s ease-out' }}
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-bg shadow-xl sm:max-w-md">
        {/* The drag bar: a tall enough strip to grab easily. */}
        <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          className="flex shrink-0 touch-none cursor-grab justify-center pb-1 pt-2.5" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-line" />
        </div>
        <div className="flex flex-col gap-3 overflow-y-auto px-4 pb-[calc(2rem+var(--safe-bottom))] pt-1">{children}</div>
      </div>
    </div>
  );
}
