'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setGoal } from '@/app/(app)/goals/actions';

/**
 * The −/+ goal for one item type in one size. Each tap shows at once and saves a moment after the last tap, so a run of taps
 * makes one save. With no goal yet, + starts it at 1.
 */
export function GoalStepper({ categoryId, sizeId, target, label, childId, childIds }: {
  categoryId: string; sizeId: string; target: number | null; label: string;
  /** Whose goal; default the picked child. */
  childId?: string;
  /** Twins and siblings in the same size: set the same goal for each of them. */
  childIds?: string[];
}) {
  const [value, setValue] = useState<number | null>(target);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => setValue(target), [target]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (next: number | null) => {
    setValue(next);
    setError(undefined);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => start(async () => {
      let e: string | undefined;
      for (const id of childIds?.length ? childIds : [childId]) {
        e = await setGoal(categoryId, sizeId, next, id);
        if (e) break;
      }
      if (e) setError(e);
      router.refresh();
    }), 450);
  };
  const btn = 'flex size-9 items-center justify-center rounded-full border border-line bg-surface text-lg font-bold text-accent disabled:opacity-40';
  return (
    <span className="flex shrink-0 flex-col items-center">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted" aria-hidden="true">{childIds && childIds.length > 1 ? 'Goal each' : 'Goal'}</span>
      <span className="flex items-center gap-1.5" role="group" aria-label={`Goal for ${label}`}>
        <button type="button" className={btn} aria-label={`Lower the ${label} goal`} disabled={value === null || value <= 0} onClick={() => change(Math.max(0, (value ?? 0) - 1))}>−</button>
        <output className="w-7 text-center text-base font-bold tabular-nums" aria-live="polite">{value ?? '–'}</output>
        <button type="button" className={btn} aria-label={`Raise the ${label} goal`} disabled={value !== null && value >= 99} onClick={() => change(Math.min(99, (value ?? 0) + 1))}>+</button>
      </span>
      {error && <span className="text-xs text-bad" role="alert">{error}</span>}
    </span>
  );
}
