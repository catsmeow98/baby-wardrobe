import { keepChild } from '@/app/(app)/settings/actions';
import { btnCls, btnGhostCls } from '@/components/ui';

/**
 * Free plan with several children (after Premium or the trial ends): pick the one child whose goals stay editable. The
 * others stay and can be seen. Shown in Settings → Plan and → Children, and on Home until a child is picked.
 */
export function KeepChildForm({ kids, keptId, back, prompt = false }: { kids: { id: string; name: string }[]; keptId: string; back: string; prompt?: boolean }) {
  return (
    <form action={keepChild} className={`flex flex-col gap-2 rounded-xl border p-4 ${prompt ? 'border-accent bg-accent-soft' : 'border-line bg-surface'}`}>
      <input type="hidden" name="back" value={back} />
      <b>{prompt ? 'Your Premium trial has ended. Whose goals will you keep editing?' : 'Child you can keep editing'}</b>
      <span className="text-sm text-muted">The free plan edits one child&apos;s goals. The others stay, and you can still see them.</span>
      <div className="flex flex-wrap gap-2">
        {kids.map((c) => (
          <label key={c.id} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
            <input type="radio" name="childId" value={c.id} defaultChecked={c.id === keptId} className="accent-accent" />{c.name}
          </label>
        ))}
      </div>
      <div><button className={prompt ? btnCls : btnGhostCls} type="submit">{prompt ? 'Keep this child' : 'Save'}</button></div>
    </form>
  );
}
