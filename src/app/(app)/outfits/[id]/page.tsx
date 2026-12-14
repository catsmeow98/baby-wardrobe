import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { OutfitBoard, BoardPiece } from '@/components/outfit-board';
import { SizeLine } from '@/components/outfit-builder';
import { EditField, pencil } from '@/components/item-edit';
import { ChoicePills } from '@/components/pickers';
import { Initial } from '@/components/initial';
import { UpgradeLine } from '@/components/premium';
import { inputCls, labelCls } from '@/components/ui';
import { sizeName } from '@/lib/db';
import { loadOutfit } from '@/lib/outfit-data';
import { initialOf } from '@/lib/household-data';
import { deleteOutfit, duplicateOutfit, editOutfitField } from '../actions';

export const metadata: Metadata = { title: 'Outfit' };

const WEATHER: [string, string][] = [['', 'Not set'], ['warm', '☀ Warm'], ['cold', '❄ Cold'], ['any', 'Any']];

/** An outfit: its board as arranged, size and fit, details with pencils (Premium), and its pieces. */
export default async function OutfitPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  const { error, ok } = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const ctx = await getContext();
  const o = await loadOutfit(ctx, id);
  if (!o) notFound();
  const { outfit, byId, placed, occasions } = o;
  const premium = ctx.plan.premium;
  const pieces = placed.map((at) => byId.get(at.id)!);
  const sizes = ctx.sizes.map((z) => ({ order: z.sort_order, name: sizeName(z) }));
  const kid = (cid: string) => ctx.children.find((c) => c.id === cid)!;
  // Who it is for (none picked = anyone), and which of them it fits now: every piece fits them.
  const forIds = outfit.childIds.length ? outfit.childIds : ctx.children.map((c) => c.id);
  const fits = forIds.filter((cid) => pieces.length > 0 && pieces.every((p) => p.now.includes(cid)));
  const names = (ids: string[]) => ids.map((c) => kid(c).name).join(ids.length === 2 ? ' and ' : ', ');
  const occasionName = occasions.find((x) => x.id === outfit.occasionId)?.name;
  const weatherName = WEATHER.find(([v]) => v === outfit.weather)?.[1];
  const notSet = <span className="text-muted">Not set</span>;
  const whoValue = outfit.childIds.length
    ? <span className="flex flex-wrap items-center gap-1.5">{outfit.childIds.map((c) => <span key={c} className="inline-flex items-center gap-1"><Initial letter={initialOf(kid(c).name)} name={kid(c).name} tone={ctx.toneOf.get(c) ?? 0} />{kid(c).name}</span>)}</span>
    : 'Anyone';
  const row = (label: string, value: React.ReactNode, editor: React.ReactNode) => (premium ? editor : (
    <div className="flex min-h-12 items-center gap-3 border-t border-line py-2 text-sm first:border-t-0">
      <span className="w-24 shrink-0 text-muted">{label}</span><span className="min-w-0 flex-1">{value}</span>
    </div>
  ));
  const menuItem = 'flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-bg';

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Link className="text-sm text-accent" href="/outfits">‹ Outfits</Link>
        <details className="relative">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-surface text-xl leading-none [&::-webkit-details-marker]:hidden" aria-label="More for this outfit">⋯</summary>
          <div className="absolute right-0 z-20 mt-2 flex w-60 flex-col gap-1 rounded-xl border border-line bg-surface p-2 shadow-lg">
            {premium && (
              <form action={duplicateOutfit}>
                <input type="hidden" name="id" value={id} />
                <button className={menuItem} type="submit">Duplicate</button>
              </form>
            )}
            <details className={premium ? 'border-t border-line pt-1' : ''}>
              <summary className={`${menuItem} cursor-pointer list-none text-bad [&::-webkit-details-marker]:hidden`}>Delete outfit</summary>
              <form action={deleteOutfit} className="flex flex-col gap-2 px-3 pb-2">
                <input type="hidden" name="id" value={id} />
                <p className="text-xs text-muted">This deletes the outfit only. The pieces stay in the closet.</p>
                <button className="rounded-lg bg-bad-soft px-3 py-1.5 text-sm font-bold text-bad" type="submit">Delete for good</button>
              </form>
            </details>
          </div>
        </details>
      </div>
      <FormMessage error={error} message={ok} />

      <div className="relative">
        <OutfitBoard pieces={placed.map((at) => ({ item: byId.get(at.id)!, at }))} />
        {premium && (
          <Link href={`/outfits/${id}/edit`} className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs font-bold text-accent shadow">
            {pencil}Edit items
          </Link>
        )}
      </div>

      {premium ? (
        <EditField itemId={id} save={editOutfitField} as="title" title="Name" fields="name"
          value={<h1 className="font-display text-2xl font-bold [overflow-wrap:anywhere]">{outfit.name}</h1>}>
          <label className={labelCls}>Name
            <input className={inputCls} name="name" maxLength={80} required defaultValue={outfit.name} />
          </label>
        </EditField>
      ) : <h1 className="font-display text-2xl font-bold [overflow-wrap:anywhere]">{outfit.name}</h1>}

      {pieces.length > 0 && <SizeLine pieces={pieces} sizes={sizes} />}
      {pieces.length > 0 && (
        <p className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${fits.length ? 'bg-accent-soft text-accent' : 'bg-warn-soft text-warn'}`}>
          {fits.map((c) => <Initial key={c} letter={initialOf(kid(c).name)} name={kid(c).name} tone={ctx.toneOf.get(c) ?? 0} />)}
          <b>{fits.length ? `Fits ${outfit.childIds.length || ctx.children.length === 1 ? names(fits) : fits.length === ctx.children.length ? 'everyone' : names(fits)} now` : `Doesn't fit ${outfit.childIds.length ? names(outfit.childIds) : 'anyone'} now`}</b>
        </p>
      )}

      <section className="rounded-xl border border-line bg-surface px-4">
        {row('Occasion', occasionName ?? notSet,
          <EditField itemId={id} save={editOutfitField} title="Occasion" fields="occasionId" auto value={occasionName ?? notSet}>
            <ChoicePills name="occasionId" label="Occasion" options={[['', 'None'], ...occasions.map((x) => [x.id, x.name] as [string, string])]} defaultValue={outfit.occasionId} />
            <p className="text-xs text-muted">Add, rename or reorder occasions from Occasions on the Outfits page.</p>
          </EditField>)}
        {row('Weather', outfit.weather ? weatherName : notSet,
          <EditField itemId={id} save={editOutfitField} title="Weather" fields="weather" auto value={outfit.weather ? weatherName : notSet}>
            <ChoicePills name="weather" label="Weather" options={WEATHER} defaultValue={outfit.weather} />
          </EditField>)}
        {ctx.children.length > 1 && row('Who', whoValue,
          <EditField itemId={id} save={editOutfitField} title="Who" fields="child" value={whoValue}>
            <fieldset className="flex flex-col">
              <legend className="mb-1 text-sm text-muted">Tick who it&apos;s for. None ticked means anyone.</legend>
              {ctx.children.map((c) => (
                <label key={c.id} className="flex min-h-12 items-center gap-3 border-b border-line/60 text-sm">
                  <input type="checkbox" name="child" value={c.id} defaultChecked={outfit.childIds.includes(c.id)} className="size-5 accent-accent" />
                  <Initial letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(c.id) ?? 0} />{c.name}
                </label>
              ))}
            </fieldset>
          </EditField>)}
        {row('Notes', outfit.notes ? <span className="text-muted">{outfit.notes}</span> : notSet,
          <EditField itemId={id} save={editOutfitField} title="Notes" fields="notes" value={outfit.notes ? <span className="text-muted">{outfit.notes}</span> : notSet}>
            <label className={labelCls}>Notes
              <textarea className={inputCls} name="notes" rows={3} maxLength={500} defaultValue={outfit.notes} />
            </label>
          </EditField>)}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wide text-muted">Pieces · {pieces.length}</h2>
        <ul className="flex flex-col gap-2">
          {pieces.map((p) => {
            const fitText = p.warn ?? (p.now.length ? `Fits ${names(p.now)}` : p.later.length ? `Next for ${names(p.later)}` : p.past.length ? 'Outgrown' : 'Size unknown');
            const good = !p.warn && p.now.length > 0;
            return (
              <li key={p.id}>
                <Link href={`/closet/${p.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2 hover:border-accent">
                  <span className="size-14 shrink-0 rounded-lg bg-bg p-1"><BoardPiece item={p} plain /></span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate">{p.name}</b>
                    <span className="text-xs text-muted">{[p.typeName, p.sizeText].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${good ? 'bg-accent-soft text-accent' : 'bg-warn-soft text-warn'}`}>{fitText}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {!premium && <UpgradeLine what="Premium lets you edit outfits and make new ones, and shows which fit each child today." />}
    </>
  );
}
