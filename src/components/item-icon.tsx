import { ITEM_ICONS, iconForType, iconKeyFor } from '@/lib/item-icons';
import { DRAWN_FULL, DRAWN_SMALL } from '@/lib/drawn-icons';

/** Under this size an icon shows its small version (fewer details, a bolder line). */
const SMALL_UNDER = 40;

/**
 * A line icon for an item type. Decorative: always put the item's name next to it.
 *
 * Hand-drawn icons (drawn-icons.ts) come in a full version, shown at 40 px and up with a fine line, and a small version
 * with the tiny details left out, shown below that with a bolder line so it reads at a glance. Until a small version is
 * drawn, the full one stands in. The older built-in icons keep their own thicker line.
 */
export function ItemIcon({ itemKey, group, size = 28, className }: { itemKey: string; group?: string; size?: number; className?: string }) {
  const key = iconKeyFor(itemKey, group);
  const small = size < SMALL_UNDER;
  const drawn = (small && DRAWN_SMALL[key]) || DRAWN_FULL[key];
  const paths = drawn ?? ITEM_ICONS[key];
  const width = drawn ? (small ? 0.75 : 0.5) : 1.25;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {paths.map((d, i) => d.startsWith('~') ? <path key={i} d={d.slice(1)} strokeWidth="1.2" strokeDasharray="0.1 2.1" />
        : d.startsWith('*') ? <path key={i} d={d.slice(1)} fill="currentColor" />
        : <path key={i} d={d} />)}
    </svg>
  );
}

/** The icon for an item type row (from ctx.catById and the like). Decorative, like ItemIcon. */
export function TypeIcon({ type, size = 20, className }: { type: Parameters<typeof iconForType>[0]; size?: number; className?: string }) {
  return <ItemIcon itemKey={iconForType(type)} size={size} className={className} />;
}
