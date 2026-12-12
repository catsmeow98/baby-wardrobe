'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * A panel that slides up from the bottom, over the page and its navigation. It has no close button: changes inside save as
 * they're made, and it closes by tapping outside it, the back button or Escape, or by pulling it down.
 * layer: the stacking level, for a sheet opened over something that already sits above the page (such as the survey).
 */
export function Sheet({ children, onClose, label, layer = 'z-50' }: { children: React.ReactNode; onClose: () => void; label: string; layer?: string }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);

  /*
   * Pulling down closes it: from the drag bar, or from anywhere in the panel while its content is scrolled to the top (the
   * way phone panels work), as long as the pull is mostly downward. Past a quarter of its height, or a quick flick, and it
   * closes; otherwise it springs back. A pull never counts as a tap on what it started on.
   */
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    let start: { x: number; y: number; t: number; top: boolean } | null = null;
    let pulling = false;
    let moved = 0;
    let suppressClick = false;
    const down = (x: number, y: number, target: EventTarget | null) => {
      const onBar = target instanceof Element && Boolean(target.closest('[data-sheet-bar]'));
      start = { x, y, t: Date.now(), top: onBar || (body.current?.scrollTop ?? 0) <= 0 };
      pulling = false;
      moved = 0;
    };
    const move = (x: number, y: number, e: Event) => {
      if (!start) return;
      const ddy = y - start.y;
      const ddx = Math.abs(x - start.x);
      if (!pulling) {
        // Content not at the top, a sideways swipe (the pieces strip) or an upward scroll: leave it to the page.
        if (!start.top || ddx > 10 && ddx > ddy || ddy < -8) { start = null; return; }
        if (ddy < 8) return;
        pulling = true;
        setDragging(true);
      }
      if (e.cancelable) e.preventDefault();
      moved = Math.max(0, ddy);
      setDy(moved);
    };
    const up = () => {
      if (!start) return;
      const fast = moved > 40 && moved / Math.max(1, Date.now() - start.t) > 0.6;
      const wasPulling = pulling;
      start = null;
      pulling = false;
      setDragging(false);
      if (!wasPulling) return;
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 350);
      if (moved > el.offsetHeight / 4 || fast) close.current();
      else setDy(0);
    };
    const ts = (e: TouchEvent) => down(e.touches[0].clientX, e.touches[0].clientY, e.target);
    const tm = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY, e);
    const md = (e: MouseEvent) => { if (e.target instanceof Element && e.target.closest('[data-sheet-bar]')) down(e.clientX, e.clientY, e.target); };
    const mm = (e: MouseEvent) => move(e.clientX, e.clientY, e);
    const click = (e: MouseEvent) => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } };
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: false });
    el.addEventListener('touchend', up);
    el.addEventListener('touchcancel', up);
    el.addEventListener('mousedown', md);
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', up);
    el.addEventListener('click', click, true);
    return () => {
      el.removeEventListener('touchstart', ts);
      el.removeEventListener('touchmove', tm);
      el.removeEventListener('touchend', up);
      el.removeEventListener('touchcancel', up);
      el.removeEventListener('mousedown', md);
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', up);
      el.removeEventListener('click', click, true);
    };
  }, []);

  return (
    <div className={`fixed inset-0 ${layer} flex items-end justify-center bg-black/40`} onClick={onClose}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}
        style={{ transform: dy ? `translateY(${dy}px)` : undefined, transition: dragging ? 'none' : 'transform 0.2s ease-out' }}
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-bg shadow-xl sm:max-w-md">
        {/* The drag bar: a tall strip, easy to grab. */}
        <div data-sheet-bar className="flex shrink-0 cursor-grab touch-none justify-center pb-2 pt-3" aria-hidden>
          <span className="h-1.5 w-12 rounded-full bg-line" />
        </div>
        <div ref={body} className="flex flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-[calc(2rem+var(--safe-bottom))] pt-1">{children}</div>
      </div>
    </div>
  );
}
