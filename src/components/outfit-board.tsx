import { ItemIcon } from '@/components/item-icon';
import type { Placed } from '@/lib/outfit-layout';
import type { PickItem } from '@/lib/outfit-data';

/** One piece on a board: its photo, or its item icon on a white tile when it has none. */
export function BoardPiece({ item, className = '' }: { item: Pick<PickItem, 'name' | 'photoUrl' | 'cutout' | 'icon'>; className?: string }) {
  return item.photoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={item.photoUrl} alt={item.name} draggable={false} className={`size-full select-none ${item.cutout ? 'object-contain' : 'rounded-[12%] object-cover'} ${className}`} />
  ) : (
    <span role="img" aria-label={item.name} className={`flex size-full items-center justify-center rounded-[18%] bg-surface text-accent shadow-sm ${className}`}>
      <ItemIcon itemKey={item.icon} size={64} className="size-3/5" />
    </span>
  );
}

/** An outfit laid out as arranged in the builder (pieces as square tiles on a square board). */
export function OutfitBoard({ pieces }: { pieces: { item: PickItem; at: Placed }[] }) {
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-line/60">
      {pieces.map(({ item, at }) => (
        <span key={item.id} className="absolute aspect-square" style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%`, width: `${at.w * 100}%` }}>
          <BoardPiece item={item} />
        </span>
      ))}
    </div>
  );
}
