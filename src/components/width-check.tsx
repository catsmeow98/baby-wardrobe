'use client';

import { useEffect, useState } from 'react';

/**
 * Temporary, Android app only: if anything on the page is wider than the screen, or the page has been zoomed out, a small
 * red note lists what and by how much, so the cause can be found from a screenshot. Shows nothing when all is well.
 * Remove once the empty strip on the right is gone for good.
 */
export function WidthCheck() {
  const [report, setReport] = useState<string[] | null>(null);
  useEffect(() => {
    if (!navigator.userAgent.includes('OneSizeAheadApp')) return;
    const run = () => {
      const vw = document.documentElement.clientWidth;
      const vv = window.visualViewport;
      const lines: string[] = [];
      if (vv && (vv.scale < 0.99 || vv.width > vw + 2)) lines.push(`zoom ${vv.scale.toFixed(2)} · screen ${Math.round(vv.width)} · page ${vw} · inner ${window.innerWidth}`);
      const wide: { el: Element; r: number }[] = [];
      // Pieces inside a sideways-scrolling strip are meant to run past the edge, so they're skipped.
      const inStrip = (el: Element) => {
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const o = getComputedStyle(p).overflowX;
          if (o === 'auto' || o === 'scroll') return true;
        }
        return false;
      };
      for (const el of Array.from(document.body.querySelectorAll('*'))) {
        const b = el.getBoundingClientRect();
        if (b.width > 0 && b.right > vw + 1 && !inStrip(el)) wide.push({ el, r: Math.round(b.right) });
      }
      // The outermost offenders only: an element whose parent is also too wide is left out.
      const outer = wide.filter(({ el }) => !wide.some((w) => w.el !== el && w.el.contains(el)));
      for (const { el, r } of outer.slice(0, 6)) {
        const cls = (el.getAttribute('class') ?? '').split(/\s+/).slice(0, 6).join(' ');
        lines.push(`${el.tagName.toLowerCase()} +${r - vw}px: ${cls || (el.textContent ?? '').slice(0, 40)}`);
      }
      setReport(lines.length ? lines : null);
    };
    const t = window.setInterval(run, 1500);
    run();
    return () => window.clearInterval(t);
  }, []);
  if (!report) return null;
  return (
    <div role="status" className="pointer-events-none fixed left-2 top-[calc(var(--safe-top)+0.25rem)] z-[100] max-w-[90vw] rounded-lg bg-[#c2432d] px-2 py-1 font-mono text-[10px] leading-tight text-white">
      {report.map((l) => <div key={l}>{l}</div>)}
    </div>
  );
}
