'use client';

import { useState } from 'react';

/**
 * One bar per size across the coming months, in the child's color (the size worn now solid, the next lighter, later
 * ones faint). Tapping a bar shows that size's months under the chart.
 */
export function SizesAhead({ runs, color, ticks }: {
  runs: { label: string; from: number; to: number; months: string }[];
  color: string;
  ticks: string[];
}) {
  const [pick, setPick] = useState(runs.length > 1 ? 1 : 0);
  const shown = runs[pick];
  return (
    <div className="flex flex-col gap-1.5">
      <ul className="flex flex-col gap-1">
        {runs.map((r, i) => (
          <li key={r.label}>
            <button type="button" onClick={() => setPick(i)} aria-pressed={i === pick} aria-label={`${r.label}: ${r.months}`}
              className="grid min-h-11 w-full grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-2 py-1 text-left">
              <b className="whitespace-nowrap text-sm" style={i === pick ? { color } : undefined}>{r.label}</b>
              <span className="relative h-6 rounded-md bg-line/60">
                <span className="absolute inset-y-0 rounded-md" style={{
                  left: `${r.from * 100}%`, width: `${Math.max(2, (r.to - r.from) * 100)}%`, background: color,
                  opacity: i === 0 ? 1 : i === 1 ? 0.45 : 0.18,
                  outline: i === pick ? `2px solid ${color}` : undefined, outlineOffset: 2,
                }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-2 text-xs text-muted">
        <span />
        <span className="flex justify-between">{ticks.map((t, i) => <span key={i}>{t}</span>)}</span>
      </div>
      {shown && <p className="text-sm" aria-live="polite"><b>{shown.label}</b> <span className="text-muted">· {shown.months}</span></p>}
    </div>
  );
}
