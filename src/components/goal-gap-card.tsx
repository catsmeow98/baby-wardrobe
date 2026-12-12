import Link from 'next/link';
import { displaySize } from '@/lib/domain';
import { btnCls, btnGhostCls } from './ui';
import { copyIntoGap, dismissGap } from '@/app/(app)/goals/actions';
import { gapSignature } from '@/lib/goal-gap';

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * Sizes a child will wear with no goals (a younger sibling given an older child's goals, say), and four ways to fill them:
 * typical goals, the survey for just those sizes, a copy of their smallest size with goals, or leave them empty.
 */
export function GoalGapCard({ child, gap, smallest, back }: { child: { id: string; name: string }; gap: number[]; smallest: number; back: string }) {
  const sizes = gap.join(',');
  const q = `child=${child.id}&only=${sizes}&back=${encodeURIComponent(back)}`;
  const hidden = (
    <>
      <input type="hidden" name="childId" value={child.id} />
      <input type="hidden" name="back" value={back} />
    </>
  );
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-hi bg-hi/25 p-4">
      <h2 className="font-bold">{child.name} has no goals for {list(gap.map(displaySize))}. How should we fill {gap.length === 1 ? 'it' : 'them'}?</h2>
      <div className="flex flex-col gap-2">
        <Link className={btnCls} href={`/survey/start?${q}&typical=1`}>Use typical goals</Link>
        <Link className={btnGhostCls} href={`/survey/start?${q}`}>Take the survey for {gap.length === 1 ? 'this size' : 'these sizes'}</Link>
        <form action={copyIntoGap} className="flex">
          {hidden}
          <input type="hidden" name="from" value={smallest} />
          <input type="hidden" name="sizes" value={sizes} />
          <button className={`${btnGhostCls} w-full`} type="submit">Copy {child.name}&apos;s {displaySize(smallest)} goals</button>
        </form>
        <form action={dismissGap} className="flex justify-center">
          {hidden}
          <input type="hidden" name="sig" value={gapSignature(gap)} />
          <button className="text-sm text-accent underline" type="submit">Leave empty</button>
        </form>
      </div>
    </section>
  );
}
