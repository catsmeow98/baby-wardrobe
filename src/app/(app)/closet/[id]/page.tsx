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
import { householdFit, whoCanWear } from '@/lib/domain';
import { HandDownButton } from '@/components/hand-down';
import { Initial, initialsCls } from '@/components/initial';
import { initialOf } from '@/lib/household-data';
import { deletePhoto } from '../photo-actions';
import { deleteItem } from '../actions';
import { EditField, PhotoPanel, PhotoStrip } from '@/components/item-edit';
import { ColorDot } from '@/components/color-dot';
import { BrandInput, ChoicePills, ColorField } from '@/components/pickers';
import { CategoryPicker } from '@/components/category-picker';
import { FitFields } from '@/components/fit-fields';
import { TagInput } from '@/components/tag-input';
import { inputCls, labelCls } from '@/components/ui';
import { COLORS, GENDERS, STATUSES, sizeName } from '@/lib/db';
import { safeBack } from '@/lib/back';
import { tripOfItem } from '@/lib/trips-data';
import { loadTags } from '@/lib/tags';
import { loadPickerHints } from '@/lib/picker-hints';

export const metadata: Metadata = { title: 'Item' };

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
  const type = ctx.catById.get(item.category_id);
  const sizeLabel = (sid: string | null) => { const z = sid ? ctx.sizeById.get(sid) : undefined; return z ? sizeName(z) : null; };
  const tagText = sorted.find((l) => l.id === item.label_id)?.label ?? item.custom_tag ?? null;
  const from = sizeLabel(item.fit_from_size_id);
  const to = sizeLabel(item.fit_to_size_id);
  const fitsText = from && to ? (from === to ? from : `${from} to ${to}`) : from ?? to;
  const statusText = STATUSES.find(([v]) => v === item.status)?.[1] ?? item.status;
  const color = COLORS.find(([v]) => v === item.color);
  const tags = tagInfo.byItem.get(item.id) ?? [];
  const notSet = <span className="text-muted">Not set</span>;
  const fitEditor = (
    <div className="grid grid-cols-2 gap-2.5">
      <FitFields labels={sorted} sizes={ctx.sizes} noFeedback
        defaults={{ tagId: item.label_id ?? '', customTag: item.custom_tag ?? '', fitFromId: item.fit_from_size_id ?? '', fitToId: item.fit_to_size_id ?? '', fitFeedback: item.fit_feedback === null ? '' : String(item.fit_feedback) }} />
    </div>
  );
  const fitLine = hf && w ? {
    fits: `Fits ${kidLabel(hf.kids)} now`,
    between: `${kidLabel(hf.kids)} will grow into it`,
    ahead: `Ahead: ${kidLabel(hf.kids)} next`,
    outgrown: 'Outgrown by everyone',
    style: 'No one wears this style',
    unknown: 'Size not set',
  }[hf.kind] : null;
  const menuItem = 'flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-bg';
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Link className="text-sm text-accent" href={back}>‹ Closet</Link>
        {/* The rarer actions. */}
        <details className="relative">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-surface text-xl leading-none [&::-webkit-details-marker]:hidden" aria-label="More for this item">⋯</summary>
          <div className="absolute right-0 z-20 mt-2 flex w-64 flex-col gap-1 rounded-xl border border-line bg-surface p-2 shadow-lg">
            {hf && w && item.status === 'active' && w.now.length === 0 && hf.kids.length > 0 && (
              <HandDownButton itemId={item.id} childId={hf.kids.map((k) => k.id)} mode="store" label={`Pack away for ${kidLabel(hf.kids)}`} />
            )}
            {hf && w && item.status === 'stored' && w.now.length > 0 && (
              <HandDownButton itemId={item.id} childId={w.now.map((k) => k.id)} mode="unpack" label={`Take out for ${kidLabel(w.now)}`} />
            )}
            <Link className={menuItem} href={`/closet/bulk?from=${item.id}&back=${bk}`}>Add another like this</Link>
            <details className="border-t border-line pt-1">
              <summary className={`${menuItem} cursor-pointer list-none text-bad [&::-webkit-details-marker]:hidden`}>Delete item</summary>
              <form action={deleteItem} className="flex flex-col gap-2 px-3 pb-2">
                <input type="hidden" name="id" value={item.id} />
                <input type="hidden" name="back" value={back} />
                <p className="text-xs text-muted">This cannot be undone. To keep a record, set the status to Donated or Sold instead.</p>
                <button className="rounded-lg bg-bad-soft px-3 py-1.5 text-sm font-bold text-bad" type="submit">Delete for good</button>
              </form>
            </details>
          </div>
        </details>
      </div>
      <FormMessage error={error} />
      {item.needs_details && (
        <p className="flex flex-wrap items-center gap-3 rounded-lg bg-warn-soft p-3 text-sm text-warn">
          These {item.quantity > 1 ? `${item.quantity} pieces were` : 'piece was'} received from a shopping trip and still {item.quantity > 1 ? 'need' : 'needs'} photos and details.
          {trip && <Link className="font-medium underline" href={`/closet/bulk?trip=${trip}&back=${encodeURIComponent(`/closet/${item.id}`)}`}>Add photos for the whole trip</Link>}
        </p>
      )}

      <PhotoStrip photos={photos.flatMap((p) => { const u = urls.get(p.storage_path); return u ? [u] : []; })} alt={item.name}
        action={
          <PhotoPanel count={photos.length}>
            {photos.length > 0 && (
              <ul className="grid grid-cols-2 gap-3">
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
          </PhotoPanel>
        } />

      <EditField itemId={item.id} as="title" title="Name, type and brand" fields="name,categoryId,brand"
        value={<>
          <h1 className="font-display text-2xl font-bold [overflow-wrap:anywhere]">{item.name}</h1>
          <p className="flex items-center gap-1.5 text-sm text-muted"><TypeIcon type={type} size={18} className="text-accent" />{[type?.name, brandName].filter(Boolean).join(' · ')}</p>
        </>}>
        <label className={labelCls}>Name
          <input className={inputCls} name="name" maxLength={160} defaultValue={item.name} placeholder="Optional: made from brand and item type" />
        </label>
        <CategoryPicker categories={withCurrent(ctx.categories, ctx.catById, item.category_id)} name="categoryId" defaultId={item.category_id} allowNew recentIds={hints.recentTypeIds} />
        <div className={labelCls}><BrandInput brands={brandList.map((b) => b.name)} name="brand" defaultValue={brandName} top={hints.topBrands} /></div>
      </EditField>

      {fitLine && (
        <p className="flex items-center gap-2 rounded-xl bg-accent-soft px-3 py-2.5 text-sm text-accent">
          {hf && hf.kids.length > 0 && <span className={initialsCls}>{hf.kids.map((k) => <Initial key={k.id} letter={initialOf(k.name)} name={k.name} tone={ctx.toneOf.get(k.id)} size="md" />)}</span>}
          <span><b>{fitLine}</b> · {statusText}</span>
        </p>
      )}

      <section className="rounded-xl border border-line bg-surface px-4">
        <EditField itemId={item.id} title="Tag size" fields="tagId,customTag,fitFromId,fitToId" value={tagText ?? notSet}>{fitEditor}</EditField>
        <EditField itemId={item.id} title="Fits" fields="tagId,customTag,fitFromId,fitToId" value={fitsText ?? <span className="text-muted">Same as the tag</span>}>{fitEditor}</EditField>
        <EditField itemId={item.id} title="Status" fields="status" auto value={statusText}>
          <ChoicePills name="status" label="Status" options={STATUSES} defaultValue={item.status} />
        </EditField>
        <EditField itemId={item.id} title="Quantity" fields="quantity" value={item.quantity}>
          <label className={`${labelCls} w-28`}>Quantity
            <input className={inputCls} type="number" name="quantity" min={1} max={999} defaultValue={item.quantity} required />
          </label>
          <span className="-mt-1 text-xs text-muted">Above 1 makes a group, like a 5-pack.</span>
        </EditField>
        <EditField itemId={item.id} title="Color" fields="color" auto value={color ? <><ColorDot color={color[0]} className="mr-1.5 size-4" />{color[1]}</> : notSet}>
          <ColorField name="color" defaultValue={item.color ?? ''} />
        </EditField>
        <EditField itemId={item.id} title="Gender" fields="gender" auto value={GENDERS.find(([v]) => v === item.gender)?.[1] ?? notSet}>
          <ChoicePills name="gender" label="Gender" options={[['', 'Not set'], ...GENDERS]} defaultValue={item.gender ?? ''} />
        </EditField>
        <EditField itemId={item.id} title="Tags" fields="tags"
          value={tags.length ? <span className="flex flex-wrap gap-1">{tags.map((t) => <span key={t} className="rounded-full border border-line px-2 py-0.5 text-xs">{t}</span>)}</span> : notSet}>
          <TagInput name="tags" suggestions={tagInfo.tags.map((t) => t.name)} defaultTags={tags} className={labelCls} hint="Anything you like: a season, a holiday, hand-me-down, stained." />
        </EditField>
        <EditField itemId={item.id} title="Notes" fields="notes" value={item.notes ? <span className="text-muted">{item.notes}</span> : notSet}>
          <label className={labelCls}>Notes
            <textarea className={inputCls} name="notes" rows={3} maxLength={1000} defaultValue={item.notes ?? ''} placeholder="Runs small, long torso, and so on" />
          </label>
        </EditField>
      </section>

      {outfitLinks.length > 0 && (
        <p className="text-sm text-muted">
          In {outfitLinks.length === 1 ? 'an outfit' : `${outfitLinks.length} outfits`}: {outfitLinks.map((o, i) => <span key={o.id}>{i > 0 ? ', ' : ''}<Link className="text-accent underline" href={`/outfits/${o.id}`}>{o.name}</Link></span>)}
        </p>
      )}
    </>
  );
}
