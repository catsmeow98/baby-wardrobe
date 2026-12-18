'use client';

import Link from 'next/link';
import { useState, type KeyboardEvent, type ReactNode } from 'react';

export interface ChildCard {
  id: string;
  name: string;
  /** The child's color as a hex value (see toneHex). */
  color: string;
  /** The size they wear now, or null if none is set. */
  size: string | null;
  /** Goal pieces they have for it, and the goal (0 = no goals yet). */
  have: number;
  goal: number;
  next: string | null;
  /** "Feb", "any time now", "about Mar–May". */
  when: string | null;
  /** The same for the next size, shown on the back of the card. */
  nextHave: number;
  nextGoal: number;
  /** When the next size is expected to be worn: "Jan–May ’27". */
  nextSpan?: string | null;
  due?: string | null;
}

/** A pie ring: how many goal pieces a child has for a size. */
function Ring({ pct, fill, track, center, big = false }: { pct: number; fill: string; track: string; center: string; big?: boolean }) {
  return (
    <span className={`relative flex shrink-0 items-center justify-center rounded-full ${big ? 'size-16' : 'size-[3.25rem]'}`}
      style={{ background: `conic-gradient(${fill} 0 ${pct}%, ${track} ${pct}% 100%)` }}
      role="img" aria-label={`${pct}% of goal pieces`}>
      <span className="absolute inset-[5px] rounded-full" style={{ background: center }} />
      <b className={`relative tabular-nums leading-none ${big ? 'text-sm' : 'text-[11px]'}`}>{pct}%</b>
    </span>
  );
}

const pctOf = (have: number, goal: number) => (goal > 0 ? Math.min(100, Math.round((have / goal) * 100)) : 0);
const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

/**
 * Home's child cards, one per child in their own color, side by side (three fit; more scroll sideways). Tapping a card
 * flips it: the front is the size they wear now, the back (a light shade of their color) the next size.
 */
export function ChildCards({ cards }: { cards: ChildCard[] }) {
  const [flipped, setFlipped] = useState<Set<string>>(new Set());
  const one = cards.length === 1;
  const flip = (id: string) => setFlipped((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <section aria-label="Your children’s sizes" className="flex flex-col gap-1">
      <div className={`-mx-4 flex snap-x gap-2 overflow-x-auto px-4 ${one ? '' : 'pb-1'}`}>
        {cards.map((c) => {
          const back = flipped.has(c.id);
          const tint = `${c.color}26`;
          const face = 'flex h-full flex-col rounded-2xl [backface-visibility:hidden]';
          const narrow = !one;
          const line = (label: string, body: ReactNode, rule: string) => narrow
            ? <span className="mt-auto flex w-full flex-col border-t pt-1 text-[11px] leading-snug" style={{ borderColor: rule }}><span className="opacity-75">{label}</span><b className="[text-wrap:balance]">{body}</b></span>
            : <span className="text-xs">{label} <b>{body}</b></span>;
          const front = (
            <div className={`${face} ${narrow ? 'items-center gap-1 px-1.5 py-2.5 text-center' : 'flex-row items-center gap-4 p-4'} text-white`} style={{ background: c.color }}>
              <b className={narrow ? 'w-full truncate text-[13px]' : 'sr-only'}>{c.name}</b>
              {c.size && c.goal > 0 && <Ring pct={pctOf(c.have, c.goal)} fill="#fff" track="rgba(255,255,255,.25)" center={c.color} big={one} />}
              <span className={`flex min-w-0 flex-col ${narrow ? 'items-center gap-1' : 'flex-1 gap-1'}`}>
                {!narrow && <b className="text-sm">{c.name}</b>}
                {!c.size ? <Link href="/settings?s=children" onClick={stop} className="text-xs underline">Set {c.name}’s size</Link> : (
                  <>
                    <b className={`font-display leading-none ${one ? 'text-3xl' : 'text-base'}`}>{c.size}</b>
                    {c.due && <span className="text-[11px] opacity-90">Due {c.due}</span>}
                    {c.goal > 0 ? <span className="text-[11px] leading-tight opacity-85">{c.have}/{c.goal} pieces</span>
                      : <Link href={`/shopping?mode=goals&kid=${c.id}`} onClick={stop} className="text-[11px] underline">Set goals</Link>}
                  </>
                )}
              </span>
              {c.next && line('Next', <>{c.next}{c.when ? <span className="font-normal opacity-90"> · {c.when}</span> : null}</>, 'rgba(255,255,255,.25)')}
            </div>
          );
          const backFace = (
            <div className={`${face} absolute inset-0 [transform:rotateY(180deg)] ${narrow ? 'items-center gap-1 px-1.5 py-2.5 text-center' : 'flex-row items-center gap-4 p-4'} border-2`}
              style={{ background: `linear-gradient(${tint}, ${tint}), var(--color-bg)`, borderColor: `${c.color}55`, color: c.color }}>
              <b className={narrow ? 'w-full truncate text-[13px]' : 'sr-only'}>{c.name} · next</b>
              {c.next && c.nextGoal > 0 && <Ring pct={pctOf(c.nextHave, c.nextGoal)} fill={c.color} track={`${c.color}40`} center={`linear-gradient(${tint}, ${tint}), var(--color-bg)`} big={one} />}
              <span className={`flex min-w-0 flex-col ${narrow ? 'items-center gap-1' : 'flex-1 gap-1'}`}>
                {!narrow && <b className="text-sm">{c.name} · next</b>}
                {!c.next ? <span className="text-[11px] text-ink">No next size yet</span> : (
                  <>
                    <b className={`font-display leading-none ${one ? 'text-3xl' : 'text-base'}`}>{c.next}</b>
                    {c.nextGoal > 0 ? <span className="text-[11px] leading-tight text-ink/75">{c.nextHave}/{c.nextGoal} pieces</span>
                      : <Link href={`/shopping?mode=goals&kid=${c.id}`} onClick={stop} className="text-[11px] text-ink underline">No goals yet · Set goals</Link>}
                  </>
                )}
              </span>
              {c.next && (c.nextSpan || c.when) && line('Expected', c.nextSpan ?? c.when, `${c.color}40`)}
            </div>
          );
          const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(c.id); } };
          return (
            <div key={c.id} role="button" tabIndex={0} aria-pressed={back} aria-label={`${c.name}: show ${back ? 'the size worn now' : 'the next size'}`}
              onClick={() => flip(c.id)} onKeyDown={onKey}
              className={`snap-start cursor-pointer select-none rounded-2xl [perspective:800px] focus-visible:outline-2 focus-visible:outline-offset-2 ${one ? 'w-full' : 'min-w-[calc((100%-1rem)/3)] flex-1'}`}>
              <div className={`relative h-full transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none ${back ? '[transform:rotateY(180deg)]' : ''}`}>
                {front}
                {backFace}
              </div>
            </div>
          );
        })}
      </div>
      {cards.some((c) => c.next) && <p className="text-center text-[11px] text-muted">Tap a card to flip between now and next</p>}
    </section>
  );
}
