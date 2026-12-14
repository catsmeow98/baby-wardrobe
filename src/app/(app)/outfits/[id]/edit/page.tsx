import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { OutfitBuilder } from '@/components/outfit-builder';
import { sizeName } from '@/lib/db';
import { loadOutfit } from '@/lib/outfit-data';
import { initialOf } from '@/lib/household-data';
import { saveOutfit } from '../../actions';

export const metadata: Metadata = { title: 'Edit outfit' };

export default async function EditOutfitPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const ctx = await getContext();
  if (!ctx.plan.premium) redirect(`/outfits/${id}`);
  const o = await loadOutfit(ctx, id);
  if (!o) notFound();
  return (
    <>
      <h1 className="font-display text-2xl font-bold">Edit items</h1>
      <FormMessage error={error} />
      <OutfitBuilder action={saveOutfit} items={o.items} groups={ctx.groups.map((g) => ({ id: g.id, name: g.name }))}
        occasions={o.occasions.map((x) => ({ id: x.id, name: x.name }))}
        kids={ctx.children.map((c) => ({ id: c.id, name: c.name, initial: initialOf(c.name), tone: ctx.toneOf.get(c.id) ?? 0 }))}
        sizes={ctx.sizes.map((z) => ({ order: z.sort_order, name: sizeName(z) }))}
        initial={{ ...o.outfit, pieces: o.placed }} cancelHref={`/outfits/${id}`} error={error} />
    </>
  );
}
