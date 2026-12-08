/**
 * Small example screens for the public pages, drawn in HTML with made-up sample data so they stay sharp and match the
 * app's colors. Each is one image to a screen reader (role="img" + label); none of it is real data.
 */
import { ItemIcon } from '@/components/item-icon';
import { Initial } from '@/components/initial';

const shell = 'rounded-2xl border border-line bg-surface';
const iconBox = 'flex shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent';

const Bar = ({ have, goal }: { have: number; goal: number }) => (
  <span className="block h-1.5 rounded-full bg-line">
    <span className="block h-1.5 rounded-full bg-accent" style={{ width: `${(Math.min(have, goal) / goal) * 100}%` }} />
  </span>
);

const LIST = [
  { key: 'sbs', name: 'Bodysuits', have: 5, goal: 7 },
  { key: 'footy', name: 'Sleepers', have: 2, goal: 5 },
  { key: 'pants', name: 'Pants', have: 4, goal: 4 },
  { key: 'coat', name: 'Jacket', have: 0, goal: 1 },
];

/** The shopping list for the next size: what's needed and what's covered. */
export function ShoppingListSample({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const rows = compact ? LIST.slice(0, 3) : LIST;
  return (
    <div role="img" aria-label="Example shopping list for the next size" className={`${shell} w-full p-4 shadow-sm ${className}`}>
      {compact ? (
        <div className="flex flex-col">
          <b className="whitespace-nowrap font-display text-base">Next size: 12-18M</b>
          <span className="text-xs font-bold text-accent">in 6 weeks</span>
        </div>
      ) : (
        <div className="flex items-baseline justify-between gap-2">
          <b className="whitespace-nowrap font-display text-lg">Next size: 12-18M</b>
          <span className="whitespace-nowrap rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent">in 6 weeks</span>
        </div>
      )}
      <ul className={`mt-3 flex flex-col ${compact ? 'gap-2' : 'gap-3'}`}>
        {rows.map((r) => {
          const done = r.have >= r.goal;
          return (
            <li key={r.key} className="flex items-center gap-3">
              <span className={`${iconBox} ${compact ? 'size-8' : 'size-9'}`}><ItemIcon itemKey={r.key} size={compact ? 18 : 22} /></span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex justify-between gap-2 whitespace-nowrap text-sm"><span>{r.name}</span><span className={done ? 'font-bold text-accent' : 'text-muted'}>{done ? 'Covered' : `Need ${r.goal - r.have}`}</span></span>
                <Bar have={r.have} goal={r.goal} />
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const SIZES = [
  { size: 'NB', months: 'Mar' },
  { size: '0-3M', months: 'Apr–Jun' },
  { size: '3-6M', months: 'Jul–Sep' },
  { size: '6-9M', months: 'Oct–Dec' },
  { size: '9-12M', months: 'Jan–Mar' },
];

/** A timeline of sizes: dots on a line, the size above and its months below. `full` adds a "now" marker. */
export function TimelineSample({ full = false }: { full?: boolean }) {
  const rows = full ? SIZES : SIZES.slice(0, 4);
  const now = full ? 1 : -1;
  return (
    <div role="img" aria-label="Example size timeline: each size with the months it's worn" className={full ? `${shell} p-4` : ''}>
      {full && <p className="mb-2 text-sm text-muted">Example for a baby due in March</p>}
      <ol className="relative flex">
        <span className="absolute left-0 right-0 top-[1.56rem] h-0.5 rounded-full bg-accent/30" aria-hidden="true" />
        {rows.map((r, i) => (
          <li key={r.size} className="relative flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
            <b className={`text-xs ${i === now ? 'text-accent' : ''}`}>{r.size}</b>
            <span className={`z-10 rounded-full border-2 border-surface ${i === now ? 'size-4 bg-accent ring-4 ring-accent/20' : i < now ? 'size-3 bg-accent/40' : 'size-3 bg-accent'}`} />
            <span className="truncate text-[11px] text-muted">{i === now ? 'Now' : r.months}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A shopping list with checkboxes, a couple already ticked. */
export function ChecklistSample() {
  const rows: [string, string, boolean][] = [['sbs', '7 bodysuits', true], ['footy', '5 sleepers', false], ['pants', '4 pants', true], ['socks', '6 pairs of socks', false]];
  return (
    <ul role="img" aria-label="Example shopping list: 7 bodysuits and 4 pants checked off; 5 sleepers and 6 pairs of socks to go" className="flex flex-col gap-1.5 text-sm">
      {rows.map(([k, label, done]) => (
        <li key={k} className="flex items-center gap-2.5">
          <span className={`flex size-4.5 shrink-0 items-center justify-center rounded border-2 ${done ? 'border-accent bg-accent text-accent-ink' : 'border-muted/50'}`}>
            {done && <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4 4 10-10" /></svg>}
          </span>
          <span className="text-accent"><ItemIcon itemKey={k} size={16} /></span>
          <span className={done ? 'text-muted line-through' : ''}>{label}</span>
        </li>
      ))}
    </ul>
  );
}

/** "Know what to buy": one need, as on the Shop list. */
export function NeedSample() {
  return (
    <div role="img" aria-label="Example: need 2 bodysuits in 12-18M" className="flex w-full items-center gap-2.5 rounded-xl bg-bg p-2.5">
      <span className={`${iconBox} size-8`}><ItemIcon itemKey="sbs" size={18} /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 text-left">
        <span className="flex justify-between text-xs"><b>Bodysuits</b><span className="text-muted">5 of 7</span></span>
        <Bar have={5} goal={7} />
      </span>
      <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-ink">Need 2</span>
    </div>
  );
}

/** "See size-ups coming": this size, the next, and when. */
export function GrowthSample() {
  return (
    <div role="img" aria-label="Example: Nora moves from 9-12M to 12-18M around March" className="flex w-full items-center gap-2 rounded-xl bg-bg p-2.5 text-xs">
      <Initial letter="N" name="Nora" tone="lilac" />
      <span className="rounded-full border border-line px-2 py-0.5">9-12M</span>
      <span className="flex flex-1 items-center" aria-hidden="true"><span className="h-0.5 flex-1 bg-accent/40" /><span className="text-accent">›</span></span>
      <span className="rounded-full bg-accent px-2 py-0.5 font-bold text-accent-ink">12-18M</span>
      <span className="whitespace-nowrap text-muted">in March</span>
    </div>
  );
}

/** "Twins and siblings": who shares a size, and a hand-down. */
export function SiblingsSample() {
  return (
    <ul role="img" aria-label="Example: Nora and Mia share 12-18M; Leo gets hand-downs in July" className="flex w-full flex-col gap-1.5 text-left text-xs">
      <li className="flex items-center gap-2 rounded-xl bg-bg p-2">
        <span className="flex -space-x-1"><Initial letter="N" name="Nora" tone="lilac" /><Initial letter="M" name="Mia" tone="rose" /></span>
        <span><b>Nora and Mia</b> · 12-18M together</span>
      </li>
      <li className="flex items-center gap-2 rounded-xl bg-bg p-2">
        <Initial letter="L" name="Leo" tone="sage" />
        <span><b>Leo</b> · hand-downs in July</span>
      </li>
    </ul>
  );
}

/** "Pack away on time": a pack-away reminder. */
export function PackAwaySample() {
  return (
    <div role="img" aria-label="Example reminder: pack away 6-9M, 14 items" className="flex w-full items-center gap-2.5 rounded-xl bg-bg p-2.5 text-left">
      <span className={`${iconBox} size-8`}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8l8-4 8 4-8 4z" /><path d="M4 8v8l8 4 8-4V8" /><path d="M12 12v8" /></svg>
      </span>
      <span className="flex flex-col text-xs"><b>Pack away 6-9M</b><span className="text-muted">14 items · outgrown</span></span>
    </div>
  );
}

/** How it works, step 1: a child's profile, as the app shows it once added. */
export function AddChildSample() {
  return (
    <div role="img" aria-label="Example child: Nora, born March 4, 2026, 27 inches, wearing 9-12M" className="flex items-center gap-3 rounded-xl bg-bg p-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#7a5aab] font-display text-lg font-bold text-white">N</span>
      <span className="flex min-w-0 flex-col gap-1 text-xs">
        <b className="text-sm">Nora</b>
        <span className="text-muted">Born Mar 4, 2026 · 27 in</span>
        <span><span className="rounded-full bg-accent-soft px-2 py-0.5 font-bold text-accent">Wearing 9-12M</span></span>
      </span>
    </div>
  );
}

/** How it works, step 2: one survey question with a few answers picked, and the goals it sets. */
export function GoalsSample() {
  const opts: [string, string, boolean][] = [
    ['sbs', 'Bodysuits', true], ['footy', 'Sleepers', true], ['pants', 'Pants', true],
    ['romper', 'Rompers', false], ['dress', 'Dresses', true], ['set', 'Sets', false],
  ];
  return (
    <div role="img" aria-label="Example survey question: what does Nora usually wear? Bodysuits, sleepers, pants and dresses picked; rompers and sets not" className="flex flex-col gap-2.5 rounded-xl bg-bg p-3 text-xs">
      <b className="text-sm">What does Nora usually wear?</b>
      <span className="grid grid-cols-3 gap-1.5">
        {opts.map(([k, l, on]) => (
          <span key={k} className={`flex items-center justify-center gap-1 rounded-full py-1 ${on ? 'bg-accent font-bold text-accent-ink' : 'border border-line text-muted'}`}>
            <ItemIcon itemKey={k} size={14} />{l}
          </span>
        ))}
      </span>
      <span className="font-bold text-accent">Goals set for every size</span>
    </div>
  );
}

/** How it works, step 3: clothes added, a photo or just the type and size. */
export function AddItemSample() {
  return (
    <div role="img" aria-label="Example items added: bodysuit, sleeper and pants in 12-18M" className="flex flex-col gap-2 text-xs">
      <span className="grid grid-cols-3 gap-2">
        {([['sbs', 'Bodysuit'], ['footy', 'Sleeper'], ['pants', 'Pants']] as const).map(([k, l]) => (
          <span key={k} className="flex flex-col items-center gap-1 rounded-xl bg-bg p-2">
            <span className="text-accent"><ItemIcon itemKey={k} size={28} /></span>
            <b>{l}</b>
            <span className="text-muted">12-18M</span>
          </span>
        ))}
      </span>
      <span className="text-muted">Add a photo, or just pick the type and size.</span>
    </div>
  );
}

/** How it works, step 4: the cart, ready to order. */
export function CartSample() {
  const rows: [string, number, string, string][] = [['sbs', 2, 'Bodysuits', '12-18M'], ['footy', 3, 'Sleepers', '12-18M']];
  return (
    <div role="img" aria-label="Example cart: 2 bodysuits and 3 sleepers in 12-18M, only what\u2019s missing" className="flex flex-col gap-2 text-sm">
      {rows.map(([k, n, name, size]) => (
        <span key={k} className="flex items-center gap-2.5">
          <span className={`${iconBox} size-8`}><ItemIcon itemKey={k} size={18} /></span>
          <span className="flex-1 whitespace-nowrap">{name} <span className="text-xs text-muted">{size}</span></span>
          <b className="tabular-nums">×{n}</b>
        </span>
      ))}
      <span className="mt-1 flex items-center justify-between rounded-full bg-accent px-3 py-1.5 text-xs font-bold text-accent-ink"><span>Cart · 5 items</span><span>Ready to order</span></span>
    </div>
  );
}
