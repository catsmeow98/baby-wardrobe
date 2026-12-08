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
      <div className="flex items-baseline justify-between gap-2">
        <b className={`font-display ${compact ? 'text-base' : 'text-lg'}`}>Next size: 12-18M</b>
        <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent">in 6 weeks</span>
      </div>
      <ul className={`mt-3 flex flex-col ${compact ? 'gap-2' : 'gap-3'}`}>
        {rows.map((r) => {
          const done = r.have >= r.goal;
          return (
            <li key={r.key} className="flex items-center gap-3">
              <span className={`${iconBox} ${compact ? 'size-8' : 'size-9'}`}><ItemIcon itemKey={r.key} size={compact ? 18 : 22} /></span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex justify-between text-sm"><span>{r.name}</span><span className={done ? 'font-bold text-accent' : 'text-muted'}>{done ? 'Covered' : `Need ${r.goal - r.have}`}</span></span>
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

/** A strip of sizes with their months. `full` shows all five with a "now" marker. */
export function TimelineSample({ full = false }: { full?: boolean }) {
  const rows = full ? SIZES : SIZES.slice(0, 4);
  return (
    <div role="img" aria-label="Example size timeline: each size with the months it's worn" className={full ? `${shell} p-4` : ''}>
      {full && <p className="mb-3 text-sm text-muted">Example for a baby due in March</p>}
      <ol className="flex gap-1.5">
        {rows.map((r, i) => (
          <li key={r.size} className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-center ${i === 1 && full ? 'bg-accent text-accent-ink' : 'bg-accent-soft text-accent'}`}>
            <b className="text-xs sm:text-sm">{r.size}</b>
            <span className={`truncate text-[11px] ${i === 1 && full ? 'opacity-90' : 'text-muted'}`}>{r.months}</span>
          </li>
        ))}
      </ol>
      {full && <p className="mt-2 text-xs text-muted">Highlighted: the size worn now.</p>}
    </div>
  );
}

/** A few counts from the calculator, as chips. */
export function CountsSample() {
  return (
    <ul role="img" aria-label="Example counts: 7 bodysuits, 5 sleepers, 4 pants" className="flex flex-wrap gap-1.5">
      {[['sbs', 7, 'bodysuits'], ['footy', 5, 'sleepers'], ['pants', 4, 'pants']].map(([k, n, name]) => (
        <li key={k as string} className="flex items-center gap-1.5 rounded-full bg-accent-soft py-1 pl-1.5 pr-2.5 text-xs text-accent">
          <ItemIcon itemKey={k as string} size={16} /><b>{n}</b> {name}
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

/** "See size-ups coming": a growth curve crossing into the next size. */
export function GrowthSample() {
  return (
    <svg role="img" aria-label="Example growth curve: moves into 12-18M around March" viewBox="0 0 200 84" className="w-full">
      <rect x="0" y="0" width="200" height="40" rx="6" className="fill-accent-soft" />
      <text x="8" y="14" fontSize="9" className="fill-muted">12-18M</text>
      <text x="8" y="76" fontSize="9" className="fill-muted">9-12M</text>
      <line x1="0" y1="40" x2="200" y2="40" strokeDasharray="3 3" strokeWidth="1" className="stroke-line" />
      <path d="M6 70 C 60 62, 100 50, 128 40 S 180 24, 196 20" fill="none" strokeWidth="2.5" strokeLinecap="round" className="stroke-accent" />
      <circle cx="128" cy="40" r="4.5" className="fill-accent" />
      <text x="128" y="58" fontSize="9" textAnchor="middle" fontWeight="700" className="fill-accent">March</text>
    </svg>
  );
}

/** "Twins and siblings": who shares a size, and a hand-down. */
export function SiblingsSample() {
  return (
    <ul role="img" aria-label="Example: Ava and Mia share 12-18M; Leo gets hand-downs in July" className="flex w-full flex-col gap-1.5 text-left text-xs">
      <li className="flex items-center gap-2 rounded-xl bg-bg p-2">
        <span className="flex -space-x-1"><Initial letter="A" name="Ava" tone="lilac" /><Initial letter="M" name="Mia" tone="rose" /></span>
        <span><b>Ava and Mia</b> · 12-18M together</span>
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

/** How it works, step 1: adding a child. */
export function AddChildSample() {
  return (
    <div role="img" aria-label="Example: adding a child with a name and birth date" className="flex flex-col gap-2 text-xs">
      {[['Name', 'Ava'], ['Birth date', 'Mar 4, 2026'], ['Height', '27 in']].map(([l, v]) => (
        <span key={l} className="flex flex-col gap-0.5"><span className="text-muted">{l}</span><span className="rounded-lg border border-line bg-bg px-2.5 py-1.5">{v}</span></span>
      ))}
    </div>
  );
}

/** How it works, step 2: adding an item. */
export function AddItemSample() {
  return (
    <div role="img" aria-label="Example: adding a sleeper in size 9-12M" className="flex items-center gap-3 text-xs">
      <span className={`${iconBox} size-16 rounded-xl`}><ItemIcon itemKey="footy" size={38} /></span>
      <span className="flex flex-col gap-1.5">
        <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-bold text-accent">Sleeper</span>
        <span className="rounded-full border border-line px-2.5 py-0.5">9-12M</span>
        <span className="text-muted">Photo optional</span>
      </span>
    </div>
  );
}
