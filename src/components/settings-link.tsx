'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Crown, PremiumLock } from '@/components/premium';
import { FREE_LIMITS } from '@/lib/plan';

const SETTINGS_PATHS = ['/settings', '/children', '/categories', '/brands'];

/** The header's way into Settings: the account's name and a gear, highlighted while in Settings. */
export function SettingsLink({ accountName, compact = false }: { accountName: string; compact?: boolean }) {
  const path = usePathname();
  const on = SETTINGS_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  return (
    <Link href="/settings" aria-label={`Settings for ${accountName}`} aria-current={on ? 'page' : undefined}
      className={`flex h-10 items-center gap-2 rounded-full border text-sm ${compact ? 'w-10 justify-center' : 'px-3'} ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface'}`}>
      {!compact && <span className="max-w-[10rem] truncate">{accountName}</span>}
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
      </svg>
    </Link>
  );
}

/**
 * The top of every page. Home keeps the app's name with the account button; elsewhere on a phone the name row goes (the
 * page's own title is enough) and the account button becomes a gear in the title row's corner. Larger screens keep the row.
 */
export function AppHeader({ accountName, closetFull = false }: { accountName: string; closetFull?: boolean }) {
  const path = usePathname();
  const home = path === '/dashboard';
  return (
    <>
      <header className={`${home ? 'flex' : 'hidden md:flex'} items-center justify-between gap-3 pt-3`}>
        <Link href="/dashboard" className="font-display text-xl font-bold">One Size Ahead</Link>
        <span className="flex items-center gap-2">
          {home && (closetFull
            ? <PremiumLock title="Add more items" what={`The free plan holds ${FREE_LIMITS.items} pieces. Premium has no limit, with room for packed-away bins and bags of hand-me-downs.`} className="flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-bold">+ Add items <Crown /></PremiumLock>
            : <Link href="/closet/bulk?back=%2Fdashboard" className="flex h-10 items-center rounded-full bg-accent px-4 text-sm font-bold text-accent-ink">+ Add items</Link>)}
          <SettingsLink accountName={accountName} compact={home} />
        </span>
      </header>
      {!home && <div className="absolute right-4 top-4 z-10 md:hidden"><SettingsLink accountName={accountName} compact /></div>}
    </>
  );
}
