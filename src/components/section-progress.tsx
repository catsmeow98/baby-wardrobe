/** The goal survey's sections, in order, as the progress bar shows them. */
export const SECTIONS = [
  { key: 'intro', label: 'Intro' },
  { key: 'sleep', label: 'Sleep' },
  { key: 'day', label: 'Daytime' },
  { key: 'dressy', label: 'Dressy' },
  { key: 'gear', label: 'Outerwear' },
  { key: 'review', label: 'Review' },
] as const;
export type SectionKey = (typeof SECTIONS)[number]['key'];

/**
 * The survey's progress in sections: finished sections are filled, the current one fills as its screens go by (fraction, 0 to
 * 1), later ones are empty. The labels shrink rather than wrap when space is short (large phone text).
 */
export function SectionProgress({ current, fraction = 1 }: { current: SectionKey; fraction?: number }) {
  const at = SECTIONS.findIndex((x) => x.key === current);
  const label = SECTIONS[at]?.label ?? '';
  return (
    <div role="progressbar" aria-label="Survey progress" aria-valuemin={0} aria-valuemax={SECTIONS.length} aria-valuenow={at + fraction}
      aria-valuetext={`${label}, section ${at + 1} of ${SECTIONS.length}`} className="grid grid-cols-6 gap-1">
      {SECTIONS.map((x, i) => (
        <div key={x.key} className="flex min-w-0 flex-col gap-1">
          <span className="block h-1.5 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full bg-accent transition-all" style={{ width: `${i < at ? 100 : i === at ? Math.max(8, fraction * 100) : 0}%` }} />
          </span>
          <span className={`truncate text-center text-[10px] leading-tight sm:text-xs ${i === at ? 'font-bold text-ink' : 'text-muted'}`}>{x.label}</span>
        </div>
      ))}
    </div>
  );
}
