'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/** [path, label, other paths that keep this tab highlighted]. Goals and the survey live under Shopping; item types and brands under Settings. */
type Entry = readonly [string, string, readonly string[]];
const MAIN: readonly Entry[] = [
  ['/dashboard', 'Home', []],
  ['/closet', 'Closet', []],
  ['/shopping', 'Shopping', ['/goals', '/survey']],
  ['/outfits', 'Outfits', []],
];
const MORE: readonly Entry[] = [
  ['/forecast', 'Forecast', []],
  ['/settings', 'Settings', ['/children', '/categories', '/brands']],
];

const isOn = (path: string, [href, , also]: Entry) => [href, ...also].some((p) => path === p || path.startsWith(`${p}/`));

const ICONS: Record<string, string> = {
  Home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  Closet: 'M8 3l4 3 4-3 5 4-3 3v11H6V10L3 7z',
  Shopping: 'M5 8h14l-1 12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zM9 8V6a3 3 0 0 1 6 0v2',
  Outfits: 'M9 3h6l1 4-2 1v2l4 11H6l4-11V8L8 7z',
  More: 'M5 12h.01M12 12h.01M19 12h.01',
};

function Icon({ name }: { name: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

/**
 * Wide screens: tabs across the top. Phones: a bar of four main places and "More" along the bottom, where "More" opens a
 * sheet with the rest plus whatever the layout passes in (child switch, sign out).
 */
export function Nav({ children }: { children?: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const moreOn = MORE.some((e) => isOn(path, e));

  // Publish the bottom menu's height (0 when it is hidden on wide screens) for bars that sit just above it.
  const bottomNav = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = bottomNav.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty('--nav-h', `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty('--nav-h');
    };
  }, []);

  const tab = 'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px]';
  return (
    <>
      <nav aria-label="Main" className="mt-3 hidden gap-1 overflow-x-auto border-b border-line md:flex">
        {[...MAIN, ...MORE].map((e) => (
          <Link
            key={e[0]}
            href={e[0]}
            aria-current={isOn(path, e) ? 'page' : undefined}
            className={`whitespace-nowrap border-b-[3px] px-3.5 py-2.5 text-sm ${isOn(path, e) ? 'border-accent font-bold' : 'border-transparent text-muted'}`}
          >
            {e[1]}
          </Link>
        ))}
      </nav>

      <nav ref={bottomNav} aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[var(--safe-bottom)] md:hidden">
        {MAIN.map((e) => (
          <Link key={e[0]} href={e[0]} aria-current={isOn(path, e) ? 'page' : undefined} className={`${tab} ${isOn(path, e) ? 'font-bold text-accent' : 'text-muted'}`}>
            <Icon name={e[1]} />
            {e[1]}
          </Link>
        ))}
        <button type="button" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)} className={`${tab} ${open || moreOn ? 'font-bold text-accent' : 'text-muted'}`}>
          <Icon name="More" />
          More
        </button>
      </nav>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[80vh] flex-col gap-4 overflow-y-auto rounded-t-2xl border-t border-line bg-surface p-4 pb-[calc(6rem+var(--safe-bottom))]">
            <ul className="grid grid-cols-2 gap-2">
              {MORE.map((e) => (
                <li key={e[0]}>
                  <Link href={e[0]} aria-current={isOn(path, e) ? 'page' : undefined} className={`block rounded-xl border px-4 py-3 text-center ${isOn(path, e) ? 'border-accent font-bold' : 'border-line'}`}>
                    {e[1]}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-3 border-t border-line pt-3 text-sm">{children}</div>
          </div>
        </div>
      )}
    </>
  );
}
