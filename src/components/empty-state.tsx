import Link from 'next/link';

const PATHS: Record<string, string> = {
  check: 'M5 12l5 5 9-10',
  truck: 'M2 6h12v10H2zM14 10h4l3 3v3h-7M6 19.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17 19.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
  hanger: 'M12 6a2 2 0 1 1 2 2c-1 .5-2 1-2 2M3 18l9-6 9 6z',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  outfit: 'M9 3h6l-1 5 4 13H6l4-13z',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  child: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
};

/**
 * An empty screen or list: an icon, one short line, and at most one button. "All good" or "here's how to start", read in
 * a second.
 */
export function EmptyState({ icon, title, note, href, action, primary = false }: { icon: keyof typeof PATHS; title: string; note?: string; href?: string; action?: string; primary?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-line bg-surface px-6 py-7 text-center">
      <span aria-hidden="true" className="mb-1 flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[icon]} /></svg>
      </span>
      <b>{title}</b>
      {note && <span className="text-sm text-muted">{note}</span>}
      {href && action && (
        <Link href={href} className={`mt-2 inline-flex min-h-11 items-center rounded-full px-5 text-sm font-bold ${primary ? 'bg-accent text-accent-ink' : 'border border-accent text-accent'}`}>{action}</Link>
      )}
    </div>
  );
}
