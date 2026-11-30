import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import type { ItemRow } from '@/lib/db';
import { sizeName } from '@/lib/db';
import { pickItems } from '@/lib/outfit-data';
import { RateFit } from '@/components/rate-fit';
import { PremiumPreview } from '@/components/premium';
import { TypeIcon } from '@/components/item-icon';

export const metadata: Metadata = { title: 'Rate fit' };

/** One brand's closet items, each with a quick fit rating: unrated first. */
export default async function BrandItemsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const ctx = await getContext();
  const { data: brand } = await ctx.supabase.from('brands').select('id, name').eq('id', id).maybeSingle();
  if (!brand) notFound();
  const { data } = await ctx.supabase.from('inventory_items').select('*').eq('brand_id', id).in('child_id', ctx.children.map((c) => c.id)).order('created_at', { ascending: false });
  const rows = ((data ?? []) as ItemRow[]).sort((a, b) => Number(a.fit_feedback !== null) - Number(b.fit_feedback !== null));
  const picks = new Map((await pickItems(ctx, rows)).map((p) => [p.id, p]));
  const sizeOf = (sid: string | null) => { const z0 = sid ? ctx.sizeById.get(sid) : undefined; return z0 ? sizeName(z0) : ''; };
  const rated = rows.filter((r) => r.fit_feedback !== null).length;
  if (!ctx.plan.premium) {
    // Fit ratings are Premium: a preview of the rating list.
    return (
      <>
        <Link href="/brands" className="text-sm text-accent underline">← Brands</Link>
        <h1 className="font-display text-2xl font-bold">{brand.name as string}</h1>
        <PremiumPreview title="Rate fit" what="Rate how each item fits, and the size forecast adjusts for brands that run small or large." note="Sample items">
          <ul className="text-sm">
            {['Bodysuit', 'Pants', 'Sleeper'].map((n) => <li key={n} className="flex justify-between border-b border-line py-2 last:border-b-0"><span>{n}</span><span>Small · True · Large</span></li>)}
          </ul>
        </PremiumPreview>
      </>
    );
  }
  return (
    <>
      <Link href="/brands" className="text-sm text-accent underline">← Brands</Link>
      <div>
        <h1 className="font-display text-2xl font-bold">{brand.name as string}</h1>
        <p className="text-sm text-muted">{rows.length} item{rows.length === 1 ? '' : 's'} · {rated} rated. How did each one fit for its size?</p>
      </div>
      <ul className="rounded-xl border border-line bg-surface px-3">
        {rows.map((r) => {
          const p = picks.get(r.id);
          return (
            <li key={r.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
              <Link href={`/closet/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                {p?.photoUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={p.photoUrl} alt="" className={`size-12 shrink-0 rounded-lg ${p.cutout ? 'bg-line object-contain' : 'object-cover'}`} />
                  : <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-line/60 text-muted"><TypeIcon type={ctx.catById.get(r.category_id)} size={24} /></span>}
                <span className="flex min-w-0 flex-col">
                  <b className="truncate text-sm">{r.name}</b>
                  <span className="text-xs text-muted">{sizeOf(r.fit_from_size_id)}{r.fit_to_size_id && r.fit_to_size_id !== r.fit_from_size_id ? `–${sizeOf(r.fit_to_size_id)}` : ''}</span>
                </span>
              </Link>
              <RateFit itemId={r.id} value={r.fit_feedback as -1 | 0 | 1 | null} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
