import type { Metadata } from 'next';
import Link from 'next/link';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { NoChild } from '@/components/no-child';
import { OutfitCollage } from '@/components/outfit-collage';
import { btnCls } from '@/components/ui';
import type { ItemRow } from '@/lib/db';
import { pickItems } from '@/lib/outfit-data';
import { Initial, initialsCls } from '@/components/initial';
import { Crown, PremiumLock, PremiumPreview } from '@/components/premium';
import type { PickItem } from '@/lib/outfit-data';
import { toInventory } from '@/lib/context';
import { canWear, fitStateFor } from '@/lib/domain';
import { initialOf } from '@/lib/household-data';

export const metadata: Metadata = { title: 'Outfits' };

const sample = (name: string, icon: string, color: string): PickItem =>
  ({ id: name, name, typeId: '', typeName: name, groupId: '', icon, color, photoUrl: null, cutout: false, warn: null });
/** Made-up outfits for the free plan's preview. */
const SAMPLE_OUTFITS = [
  { name: 'Park day', items: [sample('Tee', 'top', 'yellow'), sample('Shorts', 'shorts', 'blue')] },
  { name: 'Cozy Sunday', items: [sample('Sweater', 'sweater', 'green'), sample('Leggings', 'leggings', 'gray')] },
];

export default async function OutfitsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; who?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <NoChild />;

  // Outfits belong to the household. Shown like the closet: All outfits, Fits anyone, or what fits one child now.
  const { data: outfitData } = await ctx.supabase.from('outfits').select('id, name, notes').order('created_at', { ascending: false });
  const outfits = (outfitData ?? []) as { id: string; name: string; notes: string | null }[];
  const { data: linkData } = outfits.length
    ? await ctx.supabase.from('outfit_items').select('outfit_id, item_id, sort_order').in('outfit_id', outfits.map((o) => o.id)).order('sort_order')
    : { data: [] };
  const links = (linkData ?? []) as { outfit_id: string; item_id: string }[];
  const ids = [...new Set(links.map((l) => l.item_id))];
  const { data: itemRows } = ids.length ? await ctx.supabase.from('inventory_items').select('*').in('id', ids) : { data: [] };
  const rows = (itemRows ?? []) as ItemRow[];
  const picks = new Map((await pickItems(ctx, rows)).map((p) => [p.id, p]));
  const inv = new Map(toInventory(rows, ctx).map((i) => [i.id, i]));
  const genderOf = new Map(rows.map((r) => [r.id, r.gender]));
  // An outfit fits a child when every piece is in use, fits them now and is their style.
  const fitsKid = (itemIds: string[], k: (typeof ctx.kids)[number]) => itemIds.length > 0 && itemIds.every((id) => {
    const i = inv.get(id);
    return Boolean(i) && i!.status === 'active' && canWear(k.wears, genderOf.get(id) ?? null) && fitStateFor(i!, k.from, k.to) === 'fits';
  });
  const many = ctx.children.length > 1;
  const whoKid = ctx.kids.find((k) => k.id === sp.who);
  const who: 'all' | 'fits' | 'kid' = whoKid ? 'kid' : sp.who === 'fits' ? 'fits' : 'all';
  const all = outfits.map((o) => {
    const itemIds = links.filter((l) => l.outfit_id === o.id).map((l) => l.item_id);
    const items = itemIds.map((id) => picks.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
    return { o, items, fits: ctx.kids.filter((k) => fitsKid(itemIds, k)) };
  });
  const shown = all.filter((x) => (who === 'all' ? true : who === 'fits' ? x.fits.length > 0 : x.fits.some((k) => k.id === whoKid!.id)));
  const chip = (on: boolean) => `flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`;
  const kidOf = (id: string) => ctx.children.find((c) => c.id === id);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Outfits</h1>
        {!ctx.plan.premium
          ? <PremiumLock title="Outfits" what="Mix and match closet pieces into outfits for daycare, outings and photos, and see which ones fit each child today." className={`${btnCls} inline-flex items-center gap-1.5`}>+ New <Crown /></PremiumLock>
          : <Link className={btnCls} href="/outfits/new">+ New</Link>}
      </div>
      <FormMessage error={sp.error} message={sp.ok} />
      {!ctx.plan.premium && outfits.length > 0 && <p className="text-sm text-muted">Your outfits stay here to look at. Making and editing outfits is part of Premium.</p>}
      {!ctx.plan.premium && outfits.length === 0 && (
        <PremiumPreview title="Outfits" what="Mix and match closet pieces into outfits for daycare, outings and photos, and see which ones fit each child today." note="Sample outfits">
          <ul className="grid grid-cols-2 gap-2.5">
            {SAMPLE_OUTFITS.map((o) => (
              <li key={o.name} className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-2.5">
                <OutfitCollage items={o.items} />
                <span className="font-bold leading-tight">{o.name}</span>
                <span className="text-xs text-muted">{o.items.length} pieces · fits</span>
              </li>
            ))}
          </ul>
        </PremiumPreview>
      )}
      {outfits.length > 0 && (
        <nav aria-label="Show outfits" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Link href="/outfits" aria-current={who === 'all' ? 'true' : undefined} className={chip(who === 'all')}>All outfits</Link>
          <Link href="/outfits?who=fits" aria-current={who === 'fits' ? 'true' : undefined} className={chip(who === 'fits')}
            aria-label={many ? `Fits ${ctx.children.map((c) => c.name).join(', ')} or any of them` : 'Fits now'}>
            {many ? <>Fits <span className={initialsCls}>{ctx.children.map((c) => <Initial key={c.id} letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />)}</span></> : 'Fits now'}
          </Link>
          {many && ctx.kids.map((k) => (
            <Link key={k.id} href={`/outfits?who=${k.id}`} aria-current={whoKid?.id === k.id ? 'true' : undefined} className={chip(whoKid?.id === k.id)}>
              <Initial letter={initialOf(k.name)} name={k.name} tone={ctx.toneOf.get(k.id) ?? 0} size="md" />{k.name}
            </Link>
          ))}
        </nav>
      )}
      {outfits.length === 0 ? (!ctx.plan.premium ? null :
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-muted">No outfits yet. Mix and match closet items into your first one; outfits don&apos;t count toward goals.</div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-muted">{whoKid ? `No outfit fits ${whoKid.name} right now.` : 'No outfit fits right now.'}</div>
      ) : (
        <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
          {shown.map(({ o, items, fits }) => {
            const warned = items.filter((i) => i.warn).length;
            return (
              <li key={o.id}>
                <Link href={`/outfits/${o.id}`} className="flex h-full flex-col gap-1.5 rounded-xl border border-line bg-surface p-2.5 hover:border-accent">
                  <OutfitCollage items={items} />
                  <span className="font-bold leading-tight [overflow-wrap:anywhere]">{o.name}</span>
                  <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
                    {items.length} piece{items.length === 1 ? '' : 's'} ·
                    {fits.length > 0
                      ? <span className="inline-flex items-center gap-1">fits{many && <span className={initialsCls}>{fits.map((k) => { const c = kidOf(k.id)!; return <Initial key={k.id} letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(k.id)} />; })}</span>}</span>
                      : <b className="text-warn">{warned > 0 ? `${warned} ${warned === 1 ? 'needs' : 'need'} a swap` : 'fits nobody now'}</b>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
