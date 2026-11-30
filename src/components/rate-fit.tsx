'use client';

import { useState } from 'react';
import { rateFit } from '@/app/(app)/brands/actions';

const OPTIONS: [-1 | 0 | 1, string, string][] = [[-1, 'Small', 'Ran small'], [0, 'True', 'True to size'], [1, 'Large', 'Ran large']];

/** Three taps for how an item fit: ran small, true to size, ran large. Tapping the picked one clears it. */
export function RateFit({ itemId, value }: { itemId: string; value: -1 | 0 | 1 | null }) {
  const [v, setV] = useState(value);
  const [error, setError] = useState<string>();
  const pick = async (next: -1 | 0 | 1) => {
    const to = v === next ? null : next;
    const before = v;
    setV(to);
    setError(undefined);
    try {
      const e = await rateFit(itemId, to);
      if (e) { setV(before); setError(e); }
    } catch {
      setV(before);
      setError('Could not reach the server.');
    }
  };
  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <span role="group" aria-label="How it fit" className="inline-grid grid-cols-3 gap-1 rounded-xl bg-line/70 p-1 text-xs font-bold">
        {OPTIONS.map(([k, l, full]) => (
          <button key={k} type="button" aria-pressed={v === k} aria-label={full} onClick={() => pick(k)}
            className={`h-8 rounded-lg px-2 ${v === k ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>{l}</button>
        ))}
      </span>
      {error && <span role="alert" className="text-xs text-bad">{error}</span>}
    </span>
  );
}
