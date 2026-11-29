/** A child's initial in a small circle: whose a piece or a need is. Colors follow the order children were added. */
const TONES = ['bg-accent-soft text-accent', 'bg-hi text-hi-ink', 'bg-good-soft text-good', 'bg-warn-soft text-warn'];

export function Initial({ letter, name, tone = 0, size = 'sm' }: { letter: string; name: string; tone?: number; size?: 'sm' | 'md' }) {
  return (
    <span title={name} aria-label={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-extrabold ${TONES[tone % TONES.length]} ${size === 'sm' ? 'size-4 text-[9px]' : 'size-5 text-[11px]'}`}>
      {letter}
    </span>
  );
}
