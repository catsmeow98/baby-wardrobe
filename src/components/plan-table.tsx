import { Crown } from '@/components/premium';
import { PLAN_FEATURES, PLAN_TAGLINE, PRICE } from '@/lib/plan';

const Check = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-label="Included" role="img" className="inline-block text-accent" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
);

/** A plan's cell: a check, a dash, or how much, with a crown on Premium where it gives more than Free. */
function Cell({ v, more }: { v: boolean | string; more: boolean }) {
  if (v === false) return <span className="text-muted" aria-label="Not included">—</span>;
  return (
    <span className="inline-flex items-center justify-center gap-1 font-semibold">
      {v === true ? (more ? <Crown className="size-[18px]" /> : <Check />) : <>{v}{more && <Crown />}</>}
    </span>
  );
}

/** Free and Premium side by side: each feature, how it helps, and what each plan gets. */
export function PlanTable({ prices = true, className = '' }: { prices?: boolean; className?: string }) {
  return (
    <table className={`w-full border-collapse text-left text-sm ${className}`}>
      <thead>
        <tr className="align-bottom">
          <th className="pb-3 pr-3 font-normal text-muted"><span className="sr-only">Feature</span></th>
          <th className="w-24 pb-3 text-center sm:w-36">
            <b className="block font-display text-lg">Free</b>
            <span className="hidden text-xs font-normal text-muted sm:block">{PLAN_TAGLINE.free}</span>
          </th>
          <th className="w-24 rounded-t-xl bg-accent-soft px-2 pb-3 pt-2 text-center sm:w-36">
            <b className="flex items-center justify-center gap-1 font-display text-lg">Premium <Crown /></b>
            {prices && <span className="block text-xs font-bold text-accent">${PRICE.month}/mo or ${PRICE.year}/yr</span>}
            <span className="hidden text-xs font-normal text-muted sm:block">{PLAN_TAGLINE.premium}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {PLAN_FEATURES.map((f, i) => (
          <tr key={f.feature} className="border-t border-line">
            <td className="py-3 pr-3"><b>{f.feature}</b><span className="mt-0.5 block text-xs text-muted">{f.why}</span></td>
            <td className="py-3 text-center"><Cell v={f.free} more={false} /></td>
            <td className={`bg-accent-soft px-2 py-3 text-center ${i === PLAN_FEATURES.length - 1 ? 'rounded-b-xl' : ''}`}><Cell v={f.premium} more={f.premium !== f.free} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
