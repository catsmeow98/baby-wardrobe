import { displaySize, pluralName, windowLabel, type SizeSuggestion } from '@/lib/domain';

/** The shopping list laid out for one printed page: a column per size, a box to tick for each item. Hidden on screen. */
export function PrintSheet({ results, detail }: { results: SizeSuggestion[]; detail: string }) {
  return (
    <div id="print-sheet" className="hidden text-[11pt] leading-snug text-black print:block">
      <header className="mb-4 flex items-baseline justify-between border-b-2 border-black pb-2">
        <h1 className="font-display text-[20pt] font-bold">Baby clothes shopping list</h1>
        <span className="text-[9pt]">{detail}</span>
      </header>
      <div className="grid grid-cols-2 gap-6">
        {results.map((r) => {
          const rows = r.rows.filter((x) => x.qty > 0);
          return (
            <section key={r.size}>
              <h2 className="font-display text-[15pt] font-bold">{displaySize(r.size)}</h2>
              <p className="mb-2 text-[9pt]">{windowLabel(r.window)} · {rows.reduce((t, x) => t + x.qty, 0)} pieces</p>
              <ul>
                {rows.map((x) => (
                  <li key={x.key} className="flex items-center gap-2 border-b border-black/20 py-1.5">
                    <span className="inline-block size-[11pt] shrink-0 border border-black" />
                    <b className="w-6 text-right tabular-nums">{x.qty}</b>
                    <span>{pluralName(x.name, x.qty)}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      <footer className="mt-6 border-t border-black/30 pt-2 text-[8pt]">
        Made with One Size Ahead&apos;s free shopping list. Adjust seasonal clothes for your weather.
      </footer>
    </div>
  );
}
