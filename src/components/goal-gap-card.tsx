'use client';

import Link from 'next/link';
import { useState } from 'react';
import { displaySize } from '@/lib/domain';
import { btnCls, btnGhostCls } from './ui';
import { Sheet } from './sheet';
import { copyIntoGap, dismissGap } from '@/app/(app)/goals/actions';
import { gapSignature } from '@/lib/goal-gap';

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * Sizes one or more children will wear with no goals (a younger sibling given an older child's goals, say; twins share one
 * line): a one-line notice that opens a panel with four ways to fill them: the survey for just those sizes, typical goals,
 * a copy of their smallest size with goals, or leave them empty. The survey is one child at a time.
 */
export function GoalGapCard({ kids, gap, smallest, back, trigger = 'notice', children, triggerCls }: { kids: { id: string; name: string }[]; gap: number[]; smallest: number; back: string; trigger?: 'notice' | 'link' | 'custom'; /** trigger 'custom': what the button shows. */ children?: React.ReactNode; triggerCls?: string }) {
  const [open, setOpen] = useState(false);
  const sizes = gap.join(',');
  const names = list(kids.map((k) => k.name));
  const sizeNames = list(gap.map(displaySize));
  const q = (id: string) => `child=${id}&only=${sizes}&back=${encodeURIComponent(back)}`;
  const many = kids.length > 1;
  const hidden = (
    <>
      {kids.map((k) => <input key={k.id} type="hidden" name="childId" value={k.id} />)}
      <input type="hidden" name="back" value={back} />
    </>
  );
  return (
    <>
      {trigger === 'custom'
        ? <button type="button" onClick={() => setOpen(true)} className={triggerCls}>{children}</button>
        : trigger === 'link'
        ? <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold text-accent">Fill</button>
        : <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-hi bg-hi/25 px-4 py-2 text-left text-sm">
        <span><span aria-hidden="true">⚠ </span><b>{sizeNames}:</b> no goals for {names}</span>
        <span className="font-extrabold text-accent" aria-hidden="true">›</span>
      </button>}
      {open && (
        <Sheet label={`${sizeNames} has no goals`} onClose={() => setOpen(false)}>
          <h2 className="text-lg font-extrabold">{sizeNames} {gap.length === 1 ? 'has' : 'have'} no goals</h2>
          <p className="mb-3 text-sm text-muted">For {names}. How should we fill {gap.length === 1 ? 'it' : 'them'}?</p>
          <div className="flex flex-col gap-2">
            {kids.map((k) => <Link key={k.id} className={btnCls} href={`/survey/start?${q(k.id)}`}>Take the survey for {sizeNames}{many ? ` · ${k.name}` : ''}</Link>)}
            {kids.map((k) => <Link key={k.id} className={btnGhostCls} href={`/survey/start?${q(k.id)}&typical=1`}>Use typical goals{many ? ` · ${k.name}` : ''}</Link>)}
            <form action={copyIntoGap} className="flex">
              {hidden}
              <input type="hidden" name="from" value={smallest} />
              <input type="hidden" name="sizes" value={sizes} />
              <button className={`${btnGhostCls} w-full`} type="submit">Copy {displaySize(smallest)} goals</button>
            </form>
            <form action={dismissGap} className="flex justify-center">
              {hidden}
              <input type="hidden" name="sig" value={gapSignature(gap)} />
              <button className="tap p-1 text-sm text-accent underline" type="submit">Leave empty</button>
            </form>
          </div>
        </Sheet>
      )}
    </>
  );
}
