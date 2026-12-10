import { displaySize, pluralName, windowLabel, type SizeSuggestion } from '@/lib/domain';
import { ItemIcon } from '@/components/item-icon';

const SEASON_LABEL = { spring: 'spring', summer: 'summer', fall: 'fall', winter: 'winter' } as const;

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
              {displaySize(r.size)} <span className="text-sm font-normal text-muted">· {windowLabel(r.window)} {r.temp ? ` · planned for ${SEASON_LABEL[r.season]} (${r.temp} weather)` : ''}</span>
            </summary>
            <div className="border-t border-line px-3 py-2">
              {r.notes.map((n) => <p key={n} className="mb-1 text-sm text-warn">{n}</p>)}
              <ul>
                {r.rows.filter((x) => x.qty > 0).map((x) => (
                  <li key={x.key} className="grid grid-cols-[2.5rem_1fr] gap-x-3 border-t border-line py-2 first:border-t-0 sm:grid-cols-[2.5rem_minmax(140px,1fr)_2fr]">
                    <b className="font-display text-lg tabular-nums">{x.qty}</b>
                    <span className="flex items-center gap-1.5 font-bold"><ItemIcon itemKey={x.key} group={groups[x.key]} size={20} className="shrink-0 text-accent" />{pluralName(x.name, x.qty)}</span>
                    <span className="col-span-2 text-sm text-muted sm:col-span-1">{x.why}</span>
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

