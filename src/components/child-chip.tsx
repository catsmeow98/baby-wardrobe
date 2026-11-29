import Link from 'next/link';
import { setActiveChild } from '@/app/(app)/actions';
import { Initial } from '@/components/initial';

export interface ChipChild { id: string; name: string; tone: number | string; size: string | null }

/**
 * The header's child picker, "Juniper · 6–9M ▾" or "Everyone ▾": tap it to switch to Everyone or one child, or to change
 * sizes. Plain <details>, so it works before any script loads.
 */
export function ChildChip({ kids, activeId, everyone, next = '' }: { kids: ChipChild[]; activeId: string; everyone: boolean; /** Where to go after switching; empty: stay on this page. */ next?: string }) {
  const active = kids.find((k) => k.id === activeId) ?? kids[0];
  const option = (id: string, label: React.ReactNode, on: boolean, mark: React.ReactNode) => (
    <form key={id} action={setActiveChild}>
      <input type="hidden" name="id" value={id} />
      {next && <input type="hidden" name="next" value={next} />}
      <button type="submit" aria-current={on ? 'true' : undefined} className={`flex h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm hover:bg-bg ${on ? 'font-bold text-accent' : ''}`}>
        {mark}{label}{on && <span className="ml-auto" aria-hidden="true">✓</span>}
      </button>
    </form>
  );
  const marks = (list: ChipChild[]) => (
    <span className="flex -space-x-1">{list.map((k) => <Initial key={k.id} letter={k.name.charAt(0).toUpperCase()} name={k.name} tone={k.tone} size="md" />)}</span>
  );
  return (
    <details className="relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-full border border-line bg-surface pl-1.5 pr-3 text-sm [&::-webkit-details-marker]:hidden">
        {everyone ? marks(kids) : marks([active])}
        <span className="max-w-[9rem] truncate">{everyone ? 'Everyone' : `${active.name}${active.size ? ` · ${active.size}` : ''}`}</span>
        <span aria-hidden="true" className="text-muted">▾</span>
      </summary>
      <div className="absolute right-0 top-12 z-40 flex w-64 flex-col rounded-xl border border-line bg-surface p-1.5 shadow-lg">
        {kids.length > 1 && option('all', 'Everyone', everyone, marks(kids))}
        {kids.map((k) => option(k.id, <span>{k.name}{k.size ? <span className="text-muted"> · {k.size}</span> : null}</span>, !everyone && k.id === activeId, marks([k])))}
        <Link href="/settings?s=children" className="flex h-11 items-center rounded-lg px-2.5 text-sm text-accent hover:bg-bg">Change sizes or add a child</Link>
      </div>
    </details>
  );
}
