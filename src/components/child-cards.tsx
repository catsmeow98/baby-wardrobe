import Link from 'next/link';
import { toneBg } from '@/components/initial';

export interface ChildCard {
  id: string;
  name: string;
  tone: number | string;
  /** The size they wear now, or null if none is set. */
  size: string | null;
  /** Goal pieces they have for it, and the goal (0 = no goals yet). */
  have: number;
  goal: number;
  next: string | null;
  /** "Feb", "any time now", "about Mar–May". */
  when: string | null;
  due?: string | null;
}

/** A pie ring of how ready a child is for the size they wear now. */
function Ring({ pct, bg, big = false }: { pct: number; bg: string; big?: boolean }) {
  const s = big ? 'size-16' : 'size-[3.25rem]';
  return (
    <span className={`relative flex ${s} shrink-0 items-center justify-center rounded-full`}
      style={{ background: `conic-gradient(#fff 0 ${pct}%, rgba(255,255,255,.25) ${pct}% 100%)` }}
      role="img" aria-label={`${pct}% of goal pieces`}>
      <span className={`absolute inset-[5px] rounded-full ${bg}`} />
      <b className={`relative tabular-nums leading-none ${big ? 'text-sm' : 'text-[11px]'}`}>{pct}%</b>
    </span>
  );
}

/**
 * Home's child cards, one per child in their own color, side by side (three fit; more scroll sideways). Not tappable:
 * a glance at each child's size, how ready they are for it, and what's next.
 */
export function ChildCards({ cards }: { cards: ChildCard[] }) {
  const one = cards.length === 1;
  return (
    <section aria-label="Your children’s sizes" className={`-mx-4 flex snap-x gap-2 overflow-x-auto px-4 ${one ? '' : 'pb-1'}`}>
      {cards.map((c) => {
        const pct = c.goal > 0 ? Math.min(100, Math.round((c.have / c.goal) * 100)) : 0;
        const bg = toneBg(c.tone);
        const ring = c.size && c.goal > 0 ? <Ring pct={pct} bg={bg} big={one} /> : null;
        const next = c.next && (one
          ? <span className="text-xs opacity-90">Next <b>{c.next}</b>{c.when ? ` · ${c.when}` : ''}</span>
          : <span className="flex flex-col text-[11px] leading-snug"><span className="opacity-75">Next</span><b className="whitespace-nowrap">{c.next}{c.when ? <span className="font-normal opacity-90"> · {c.when}</span> : null}</b></span>);
        const facts = !c.size ? (
          <Link href="/settings?s=children" className="text-xs underline">Set {c.name}’s size</Link>
        ) : (
          <>
            <b className={`font-display leading-none ${one ? 'text-3xl' : 'text-base'}`}>{c.size}</b>
            {c.due && <span className="text-[11px] opacity-90">Due {c.due}</span>}
            {c.goal > 0 ? <span className="text-[11px] leading-tight opacity-85">{c.have}/{c.goal} pieces</span>
              : <Link href={`/shopping?mode=goals&kid=${c.id}`} className="text-[11px] underline">Set goals</Link>}
          </>
        );
        return one ? (
          <div key={c.id} className={`flex w-full items-center gap-4 rounded-2xl p-4 text-white ${bg}`}>
            {ring}
            <span className="flex min-w-0 flex-1 flex-col gap-1"><b className="text-sm">{c.name}</b>{facts}{next}</span>
          </div>
        ) : (
          <div key={c.id} className={`flex min-w-[calc((100%-1rem)/3)] flex-1 snap-start flex-col items-center gap-1 rounded-2xl px-1.5 py-2.5 text-center text-white ${bg}`}>
            <b className="w-full truncate text-[13px]">{c.name}</b>
            {ring}
            {facts}
            {next && <span className="mt-auto w-full border-t border-white/25 pt-1">{next}</span>}
          </div>
        );
      })}
    </section>
  );
}
