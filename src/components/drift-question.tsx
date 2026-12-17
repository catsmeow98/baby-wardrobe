import { answerDrift } from '@/app/(app)/children/actions';
import { btnCls, btnGhostCls } from '@/components/ui';

/** "Ophelia measures like 9-12M. Has she moved up?" with Moved up / Still 6-9M (see answerDrift). */
export function DriftQuestion({ childId, name, measuresLike, setTo, back }: { childId: string; name: string; measuresLike: string; setTo: string; back: string }) {
  return (
    <div className="flex flex-col gap-2 py-2">
      <p className="text-sm"><b>{name} measures like {measuresLike}.</b> Has {name} moved up from {setTo}? <span className="text-muted">Not every child matches the size chart; your answer keeps the forecast in step.</span></p>
      <form action={answerDrift} className="flex gap-2">
        <input type="hidden" name="child" value={childId} />
        <input type="hidden" name="back" value={back} />
        <button name="answer" value="up" className={`${btnCls} flex-1 justify-center`}>Moved up</button>
        <button name="answer" value="stay" className={`${btnGhostCls} flex-1 justify-center`}>Still {setTo}</button>
      </form>
    </div>
  );
}
