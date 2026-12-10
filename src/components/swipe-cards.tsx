'use client';

import { useRef, useState, type ReactNode } from 'react';

/** Full-width cards that swipe sideways (scroll snap), with dots that follow and can be tapped. */
export function SwipeCards({ cards }: { cards: { title: string; text: string; visual: ReactNode }[] }) {
  const ref = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const onScroll = () => {
    const el = ref.current;
    if (el) setAt(Math.round(el.scrollLeft / el.clientWidth));
  };
  const go = (i: number) => ref.current?.scrollTo({ left: i * ref.current.clientWidth, behavior: 'smooth' });
  return (
    <div className="flex flex-col gap-3">
      <ul ref={ref} onScroll={onScroll} aria-label="What the app does" className="flex w-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {cards.map((c, i) => (
          <li key={c.title} aria-label={`${i + 1} of ${cards.length}`} className="flex w-full shrink-0 snap-center flex-col gap-4 px-1">
            {/* Cards in a row stretch to the tallest one, and each picture's frame fills its card, so every frame is the same size. */}
            <div className="pointer-events-none flex flex-1 items-center rounded-2xl border border-line bg-surface p-4 shadow-sm">
              <div className="w-full">{c.visual}</div>
            </div>
            <div className="min-h-[5.5rem] text-center">
              <h2 className="font-display text-xl font-bold">{c.title}</h2>
              <p className="mt-1 text-muted">{c.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex justify-center gap-2">
        {cards.map((c, i) => (
          <button key={c.title} type="button" onClick={() => go(i)} aria-label={`Show ${c.title}`} aria-current={at === i ? 'true' : undefined}
            className={`h-2 rounded-full transition-all ${at === i ? 'w-6 bg-accent' : 'w-2 bg-line'}`} />
        ))}
      </div>
    </div>
  );
}
