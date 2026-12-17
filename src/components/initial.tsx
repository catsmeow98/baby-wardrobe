/** The colors a child can have, for the initials that mark whose a piece or need is. */
export const CHILD_COLORS: [string, string][] = [
  ['sage', 'Sage'], ['peach', 'Peach'], ['sky', 'Sky'], ['lilac', 'Lilac'], ['butter', 'Butter'], ['rose', 'Rose'],
  ['mint', 'Mint'], ['coral', 'Coral'], ['teal', 'Teal'], ['plum', 'Plum'], ['sand', 'Sand'], ['slate', 'Slate'],
];
// Solid fills with a white letter (each at least 4.9:1), ringed in the surface color so a dot stays distinct on white
// chips, the cream page, a selected (sage) chip and in dark mode.
const TONES: Record<string, string> = {
  sage: 'bg-[#527a55]',
  peach: 'bg-[#b3552a]',
  sky: 'bg-[#2f6fa8]',
  lilac: 'bg-[#7a5aab]',
  butter: 'bg-[#876609]',
  rose: 'bg-[#b8435f]',
  mint: 'bg-[#1f7f5c]',
  coral: 'bg-[#c2432d]',
  teal: 'bg-[#1d727c]',
  plum: 'bg-[#8e3d80]',
  sand: 'bg-[#836644]',
  slate: 'bg-[#4d5d72]',
};
const ORDER = CHILD_COLORS.map(([k]) => k);

/** A child's color: the one picked, or one from the order they were added. */
export const toneKey = (tone: number | string | null | undefined): string =>
  typeof tone === 'string' && TONES[tone] ? tone : ORDER[(typeof tone === 'number' ? tone : 0) % ORDER.length];

/** A child's initial in a small circle: whose a piece or a need is. */
export function Initial({ letter, name, tone = 0, size = 'sm' }: { letter: string; name: string; tone?: number | string; size?: 'sm' | 'md' }) {
  return (
    <span title={name} aria-label={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white ring-2 ring-surface ${TONES[toneKey(tone)]} ${size === 'sm' ? 'size-4 text-[9px]' : 'size-5 text-[11px]'}`}>
      {letter}
    </span>
  );
}

/** Several children's initials together, just touching: each overlaps the next slightly at the edge. */
export const initialsCls = 'inline-flex shrink-0 -space-x-0.5';

/** A color swatch, for picking a child's color. */
export function Swatch({ tone }: { tone: string }) {
  return <span aria-hidden="true" className={`inline-block size-5 rounded-full ring-2 ring-surface ${TONES[toneKey(tone)]}`} />;
}

/** A child's color as a solid background (white text reads on every one), e.g. for their card on Home. */
export const toneBg = (tone: number | string | null | undefined): string => TONES[toneKey(tone)];

/** A child's color as a hex value, for drawings (the forecast chart). */
export const toneHex = (tone: number | string | null | undefined): string => TONES[toneKey(tone)].match(/#[0-9a-f]{6}/i)?.[0] ?? '#527a55';

/** A child pill: selected in that child's own color, else the plain chip. */
export const kidChipOn = (on: boolean, tone: number | string | null | undefined): string =>
  on ? `border-transparent text-white ${toneBg(tone)}` : 'border-line bg-surface';
