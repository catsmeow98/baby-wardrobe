'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { handDown } from '@/app/(app)/closet/actions';
import { btnCls, btnGhostCls } from '@/components/ui';

export interface HandDownGroup { key: string; childId: string; mode: 'store' | 'unpack'; ids: string[]; title: string; note: string }

const SEEN_KEY = 'bw-handdown-later';

/**
 * Home's hand-down prompts: pieces an older child is done with that a younger one will wear (pack them away for that child),
 * and stored pieces that now fit someone (take them out). Not now hides a prompt on this device until its pieces change.
 */
export function HandDowns({ groups, extra }: { groups: HandDownGroup[]; extra?: ReactNode }) {
  const router = useRouter();
  const [later, setLater] = useState<string[]>([]);
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    try {
      setLater(JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '[]'));
    } catch {
      // No storage: every prompt shows.
    }
  }, []);
  const sig = (g: HandDownGroup) => `${g.key}:${g.ids.length}`;
  const shown = groups.filter((g) => !later.includes(sig(g)));
  if (!shown.length && !extra) return null;
  const notNow = (g: HandDownGroup) => {
    const next = [...later, sig(g)].slice(-50);
    setLater(next);
    try {
      window.localStorage.setItem(SEEN_KEY, JSON.stringify(next));
    } catch {
      // Hidden until the page reloads.
    }
  };
  async function go(g: HandDownGroup) {
    setBusy(g.key);
    setError(undefined);
    try {
      const e = await handDown(g.ids, g.mode, g.childId);
      if (e) setError(e);
      else router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    }
    setBusy(undefined);
  }
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-hi bg-hi/25 p-4">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-hi-ink">{shown.length ? 'Hand-downs and arrivals' : 'Arriving and unpacking'}</h2>
      {extra && <div className="flex flex-col gap-2">{extra}</div>}
      {shown.map((g) => (
        <div key={g.key} className="flex flex-col gap-2 border-t border-hi/60 pt-3 first:border-t-0 first:pt-0">
          <p className="text-sm"><b>{g.title}</b><span className="block text-muted">{g.note}</span></p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnCls} disabled={busy === g.key} onClick={() => go(g)}>{busy === g.key ? 'Saving…' : g.mode === 'store' ? 'Pack them away' : 'Take them out'}</button>
            <button type="button" className={btnGhostCls} onClick={() => notNow(g)}>Not now</button>
          </div>
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
    </section>
  );
}

/** One piece, on its own page: pack it away for a child who will grow into it, or take it out for a child it fits now. */
export function HandDownButton({ itemId, childId, mode, label }: { itemId: string; childId: string | string[]; mode: 'store' | 'unpack'; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <span className="flex flex-col gap-1">
      <button type="button" className={btnGhostCls} disabled={busy} onClick={async () => {
        setBusy(true);
        setError(undefined);
        try {
          const e = await handDown([itemId], mode, childId);
          if (e) setError(e);
          else router.refresh();
        } catch {
          setError('Could not reach the server. Try again.');
        }
        setBusy(false);
      }}>{busy ? 'Saving…' : label}</button>
      {error && <span role="alert" className="text-xs text-bad">{error}</span>}
    </span>
  );
}
