import Link from 'next/link';
import { setActiveChild } from '@/app/(app)/actions';

/**
 * The header's child chip, "Juniper · 6–9M ▾": tap it for the other children (to switch) and a link to change sizes.
 * Plain <details>, so it works before any script loads.
 */
export function ChildChip({ active, size, others }: { active: { id: string; name: string }; size: string | null; others: { id: string; name: string }[] }) {
  return (
    <details className="relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-full border border-line bg-surface pl-1.5 pr-3 text-sm [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">{active.name.slice(0, 1).toUpperCase()}</span>
        <span className="max-w-[9rem] truncate">{active.name}{size ? ` · ${size}` : ''}</span>
        <span aria-hidden="true" className="text-muted">▾</span>
      </summary>
      <div className="absolute right-0 top-12 z-40 flex w-60 flex-col rounded-xl border border-line bg-surface p-1.5 shadow-lg">
        {others.map((c) => (
          <form key={c.id} action={setActiveChild}>
            <input type="hidden" name="id" value={c.id} />
            <button type="submit" className="flex h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm hover:bg-bg">
              <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full bg-line text-xs font-bold">{c.name.slice(0, 1).toUpperCase()}</span>Switch to {c.name}
            </button>
          </form>
        ))}
        <Link href="/settings?s=children" className="flex h-11 items-center rounded-lg px-2.5 text-sm text-accent hover:bg-bg">Change sizes or add a child</Link>
      </div>
    </details>
  );
}
