import { displaySize, pluralName, windowLabel, type SizeSuggestion } from '@/lib/domain';
import { ItemIcon } from '@/components/item-icon';

/** Suggested quantities for every size: a grid of categories by size, then the reasoning for each size. */
/** groups: item category name by key, so the person's own types get their category's icon (built-ins have their own). */
export function SurveyResults({ results, groups = {} }: { results: SizeSuggestion[]; groups?: Record<string, string> }) {
  // Every item type that any size asks for, in the order first seen (built-ins first, then the person's own).
  const names = new Map<string, string>();
  for (const r of results) for (const x of r.rows) if (!names.has(x.key)) names.set(x.key, x.name);
  const qtyOf = (r: SizeSuggestion, k: string) => r.rows.find((x) => x.key === k)?.qty ?? 0;
  const used = [...names.keys()].filter((k) => results.some((r) => qtyOf(r, k) > 0));
  const total = (r: SizeSuggestion) => r.rows.reduce((t, x) => t + x.qty, 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <thead>
            <tr className="text-muted">
              <th className="sticky left-0 bg-surface py-1.5 pr-3 font-medium">Item type</th>
              {results.map((r) => (
                <th key={r.size} className="px-2 text-right font-medium">
                  {displaySize(r.size)}
                  <span className="block text-xs font-normal">{r.window.short}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {used.map((k) => (
              <tr key={k} className="border-t border-line">
                <th className="sticky left-0 bg-surface py-1.5 pr-3 font-medium"><span className="flex items-center gap-1.5"><ItemIcon itemKey={k} group={groups[k]} size={18} className="shrink-0 text-accent" />{names.get(k)}</span></th>
                {results.map((r) => {
                  const n = qtyOf(r, k);
                  return <td key={r.size} className={`px-2 text-right tabular-nums ${n ? 'font-bold' : 'text-muted'}`}>{n || '–'}</td>;
                })}
              </tr>
            ))}
            <tr className="border-t-2 border-line">
              <th className="sticky left-0 bg-surface py-1.5 pr-3">All pieces</th>
              {results.map((r) => <td key={r.size} className="px-2 text-right font-bold tabular-nums">{total(r)}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-2">
        {results.map((r) => (
          <details key={r.size} className="rounded-lg border border-line">
            <summary className="cursor-pointer px-3 py-2 font-bold">
              {displaySize(r.size)} <span className="text-sm font-normal text-muted">· {windowLabel(r.window)}</span>
            </summary>
            <div className="border-t border-line px-3 py-1">
              {r.notes.map((n) => <p key={n} className="my-1 text-sm text-warn">{n}</p>)}
              <ul className="divide-y divide-line">
                {r.rows.filter((x) => x.qty > 0).map((x) => (
                  <li key={x.key}>
                    {/* The count and name, a few words of why; tap for the full reasoning. */}
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-start gap-3 py-2 [&::-webkit-details-marker]:hidden">
                        <b className="w-7 shrink-0 font-display text-lg tabular-nums">{x.qty}</b>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex flex-wrap items-center gap-1.5 font-bold">
                            <ItemIcon itemKey={x.key} group={groups[x.key]} size={20} className="shrink-0 text-accent" />{pluralName(x.name, x.qty)}
                            {x.cold && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">❄ cold months</span>}
                          </span>
                          {x.short && <span className="text-sm text-muted">{x.short}</span>}
                        </span>
                        <span aria-hidden className="shrink-0 text-muted transition-transform group-open:rotate-90">›</span>
                      </summary>
                      <p className="pb-2 pl-10 text-sm text-muted">{x.why}</p>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

