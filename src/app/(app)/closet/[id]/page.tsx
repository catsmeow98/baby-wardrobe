import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import Link from 'next/link';
import { getContext, toInventory } from '@/lib/context';
import { withCurrent } from '@/lib/categories';
import { FormMessage } from '@/components/form-message';
import type { ItemRow, SizeLabelRow } from '@/lib/db';
import { PhotoUploader } from '@/components/photo-uploader';
import { ItemPhoto } from '@/components/item-photo';
import { TypeIcon } from '@/components/item-icon';
import { MAX_PHOTOS_PER_ITEM, signedUrls } from '@/lib/photos';
import { ItemForm } from '../item-form';
import { householdFit, whoCanWear } from '@/lib/domain';
import { HandDownButton } from '@/components/hand-down';
import { Initial, initialsCls } from '@/components/initial';
import { initialOf } from '@/lib/household-data';
import { deletePhoto } from '../photo-actions';
import { deleteItem, saveItem } from '../actions';
import { safeBack } from '@/lib/back';
import { tripOfItem } from '@/lib/trips-data';
import { loadTags } from '@/lib/tags';
import { loadPickerHints } from '@/lib/picker-hints';

export const metadata: Metadata = { title: 'Edit item' };

export default async function EditItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; back?: string }>;
}) {
  const { id } = await params;
  const { error, back: rawBack } = await searchParams;
  const back = safeBack(rawBack, '/closet');
  const bk = encodeURIComponent(back);
  if (!z.string().uuid().safeParse(id).success) notFound();
  const ctx = await getContext();
  // Row-level security means another account's item comes back empty, exactly like a missing one.
  const { data } = await ctx.supabase.from('inventory_items').select('*').eq('id', id).maybeSingle();
  if (!data) notFound();
  const item = data as ItemRow;
  const [{ data: labels }, { data: brands }, tagInfo, hints] = await Promise.all([
    ctx.supabase.from('size_labels').select('id, size_id, label, sort_order'),
    ctx.supabase.from('brands').select('id, name').order('name'),
    loadTags(ctx, [id]),
    loadPickerHints(ctx),
  ]);
  const sorted = ((labels ?? []) as SizeLabelRow[]).sort(
    (a, b) => (ctx.orderOf.get(a.size_id) ?? 0) - (ctx.orderOf.get(b.size_id) ?? 0) || a.sort_order - b.sort_order,
  );
  const brandList = (brands ?? []) as { id: string; name: string }[];
  const { data: photoRows } = await ctx.supabase
    .from('inventory_photos').select('id, storage_path, original_path').eq('inventory_item_id', item.id).order('sort_order');
  const photos = (photoRows ?? []) as { id: string; storage_path: string; original_path: string | null }[];
  const urls = await signedUrls(ctx.supabase, photos.map((p) => p.storage_path));
  const { data: inOutfits } = await ctx.supabase.from('outfit_items').select('outfits(id, name)').eq('item_id', item.id);
  const outfitLinks = ((inOutfits ?? []) as unknown as { outfits: { id: string; name: string } | null }[]).flatMap((r) => (r.outfits ? [r.outfits] : []));
  const trip = item.needs_details ? await tripOfItem(ctx, item.id) : null;
  const brandName = brandList.find((b) => b.id === item.brand_id)?.name ?? '';
  // Several children: who wears it now or next, and hand it down from here.
  const inv = ctx.children.length > 1 ? toInventory([item], ctx)[0] : null;
  const hf = inv ? householdFit(inv, ctx.kids) : null;
  const w = inv ? whoCanWear(inv, ctx.kids) : null;
  const kidLabel = (ids: { id: string; name: string }[]) => ids.map((k) => k.name).join(' and ');
  return (
    <>
      <p className="text-sm"><Link className="text-accent underline" href={back}>← Back to closet</Link></p>
      <div>
        <h1 className="font-display text-2xl font-bold">Edit item</h1>
        <p className="flex items-center gap-1.5 text-muted">
          <TypeIcon type={ctx.catById.get(item.category_id)} size={24} className="text-accent" />
          {item.name}{ctx.catById.get(item.category_id) ? ` · ${ctx.catById.get(item.category_id)!.name}` : ''}
        </p>
      </div>
      <FormMessage error={error} />
      {item.needs_details && (
        <p className="flex flex-wrap items-center gap-3 rounded-lg bg-warn-soft p-3 text-sm text-warn">
          These {item.quantity > 1 ? `${item.quantity} pieces were` : 'piece was'} received from a shopping trip and still {item.quantity > 1 ? 'need' : 'needs'} photos and details.
          {trip && <Link className="font-medium underline" href={`/closet/bulk?trip=${trip}&back=${encodeURIComponent(`/closet/${item.id}`)}`}>Add photos for the whole trip</Link>}
        </p>
      )}
      {hf && w && (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Who wears it</h2>
          <p className="flex flex-wrap items-center gap-1.5">
            <span className={initialsCls}>{[...hf.kids].map((k) => <Initial key={k.id} letter={initialOf(k.name)} name={k.name} tone={ctx.toneOf.get(k.id)} size="md" />)}</span>
            <span>{{
              fits: `Fits ${kidLabel(hf.kids)} now.`,
              between: `Between kids: ${kidLabel(w.past)} ${w.past.length === 1 ? 'has' : 'have'} outgrown it; ${kidLabel(hf.kids)} will grow into it.`,
              ahead: `Ahead: ${kidLabel(hf.kids)} will grow into it next.`,
              outgrown: 'Everyone who could wear it has outgrown it.',
              style: 'None of the children wear this style.',
              unknown: 'Its size is not set, so it is not counted for anyone.',
            }[hf.kind]}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {/* One button for everyone it is next for (twins), packed away for them together. */}
            {item.status === 'active' && w.now.length === 0 && hf.kids.length > 0 && (
              <HandDownButton itemId={item.id} childId={hf.kids.map((k) => k.id)} mode="store" label={`Pack away for ${kidLabel(hf.kids)}`} />
            )}
            {item.status === 'stored' && w.now.length > 0 && (
              <HandDownButton itemId={item.id} childId={w.now.map((k) => k.id)} mode="unpack" label={`Take out for ${kidLabel(w.now)}`} />
            )}
          </div>
        </section>
      )}
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="mb-2 font-display text-lg font-bold">Photos</h2>
        {photos.length > 0 && (
          <ul className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.map((p) => (
              <li key={p.id} className="flex flex-col gap-1.5">
                {urls.get(p.storage_path) ? (
                  <ItemPhoto photoId={p.id} url={urls.get(p.storage_path)!} path={p.storage_path} originalPath={p.original_path ?? undefined} alt={item.name} userId={ctx.user.id} childId={item.child_id ?? 'shared'}>
                    <form action={deletePhoto}>
                      <input type="hidden" name="photoId" value={p.id} />
                      <button type="submit" className="text-sm text-bad underline">Delete photo</button>
                    </form>
                  </ItemPhoto>
                ) : (
                  <>
                    <div className="flex aspect-square items-center justify-center rounded-lg bg-line text-sm text-muted">Unavailable</div>
                    <form action={deletePhoto}>
                      <input type="hidden" name="photoId" value={p.id} />
                      <button type="submit" className="text-sm text-bad underline">Delete photo</button>
                    </form>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        <PhotoUploader itemId={item.id} userId={ctx.user.id} childId={item.child_id ?? 'shared'} remaining={MAX_PHOTOS_PER_ITEM - photos.length} removeBg={ctx.settings.removeBackground} />
      </section>
      <ItemForm
        action={saveItem}
        categories={withCurrent(ctx.categories, ctx.catById, item.category_id)}
        sizes={ctx.sizes}
        labels={sorted}
        brands={brandList.map((b) => b.name)}
        submitLabel="Save changes"
        back={back}
        tagNames={tagInfo.tags.map((t) => t.name)}
        hints={hints}
        defaults={{
          id: item.id, name: item.name, categoryId: item.category_id, brand: brandName, quantity: item.quantity,
          tagId: item.label_id, customTag: item.custom_tag, fitFromId: item.fit_from_size_id, fitToId: item.fit_to_size_id, gender: item.gender, color: item.color,
          status: item.status, tags: tagInfo.byItem.get(item.id) ?? [], fitFeedback: item.fit_feedback, notes: item.notes,
        }}
      />
      <p className="text-sm"><Link className="text-accent underline" href={`/closet/bulk?from=${item.id}&back=${bk}`}>Add another like this</Link></p>
      {outfitLinks.length > 0 && (
        <p className="text-sm text-muted">
          In outfits: {outfitLinks.map((o, i) => <span key={o.id}>{i > 0 ? ', ' : ''}<Link className="text-accent underline" href={`/outfits/${o.id}`}>{o.name}</Link></span>)}
        </p>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">Delete this item</summary>
        <form action={deleteItem} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="back" value={back} />
          <p className="text-muted">This cannot be undone. To keep a record, set the status to Donated or Sold instead.</p>
          <div><button className="rounded-lg bg-bad-soft px-3 py-1.5 font-bold text-bad" type="submit">Delete item</button></div>
        </form>
      </details>
    </>
  );
}
