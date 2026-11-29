/** The colors a child can have, for the initials that mark whose a piece or need is. */
export const CHILD_COLORS: [string, string][] = [
  ['sage', 'Sage'], ['peach', 'Peach'], ['sky', 'Sky'], ['lilac', 'Lilac'], ['butter', 'Butter'], ['rose', 'Rose'],
  ['mint', 'Mint'], ['coral', 'Coral'], ['teal', 'Teal'], ['plum', 'Plum'], ['sand', 'Sand'], ['slate', 'Slate'],
];
const TONES: Record<string, string> = {
  sage: 'bg-[#dfe9dc] text-[#3f6343]',
  peach: 'bg-[#f6d3bd] text-[#7a3f1d]',
  sky: 'bg-[#d8e6f3] text-[#2c5a82]',
  lilac: 'bg-[#e6dcf1] text-[#5a3f7d]',
  butter: 'bg-[#f5e6b4] text-[#6b5210]',
  rose: 'bg-[#f3d6dc] text-[#86354a]',
  mint: 'bg-[#d3efe4] text-[#23664c]',
  coral: 'bg-[#f8cfc6] text-[#8f3424]',
  teal: 'bg-[#cfe6e8] text-[#1f5d63]',
  plum: 'bg-[#e8d0e3] text-[#6d2c5f]',
  sand: 'bg-[#ece1cf] text-[#6b5435]',
  slate: 'bg-[#dde2e8] text-[#3d4a5a]',
};
const ORDER = CHILD_COLORS.map(([k]) => k);

/** A child's color: the one picked, or one from the order they were added. */
export const toneKey = (tone: number | string | null | undefined): string =>
  typeof tone === 'string' && TONES[tone] ? tone : ORDER[(typeof tone === 'number' ? tone : 0) % ORDER.length];

/** A child's initial in a small circle: whose a piece or a need is. */
export function Initial({ letter, name, tone = 0, size = 'sm' }: { letter: string; name: string; tone?: number | string; size?: 'sm' | 'md' }) {
  return (
    <span title={name} aria-label={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-extrabold ${TONES[toneKey(tone)]} ${size === 'sm' ? 'size-4 text-[9px]' : 'size-5 text-[11px]'}`}>
      {letter}
    </span>
  );
}

/** A color swatch, for picking a child's color. */
export function Swatch({ tone }: { tone: string }) {
  return <span aria-hidden="true" className={`inline-block size-5 rounded-full ${TONES[toneKey(tone)]}`} />;
}
