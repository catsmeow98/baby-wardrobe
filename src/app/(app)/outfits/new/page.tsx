import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { NoChild } from '@/components/no-child';
import { OutfitBuilder } from '@/components/outfit-builder';
import { sizeName, type ItemRow } from '@/lib/db';
import { pickItems } from '@/lib/outfit-data';
import { loadOccasions } from '@/lib/occasions';
import { initialOf } from '@/lib/household-data';
import { saveOutfit } from '../actions';

export const metadata: Metadata = { title: 'New outfit' };

export default async function NewOutfitPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <NoChild />;
  if (!ctx.plan.premium) redirect('/outfits');
  const [{ data }, occasions] = await Promise.all([
    ctx.supabase.from('inventory_items').select('*').eq('owner_id', ctx.user.id).order('created_at', { ascending: false }),
    loadOccasions(ctx),
  ]);
  const items = await pickItems(ctx, (data ?? []) as ItemRow[]);
  return (
    <>
      <h1 className="font-display text-2xl font-bold">New outfit</h1>
      <FormMessage error={error} />
      <OutfitBuilder error={error} action={saveOutfit} items={items} groups={ctx.groups.map((g) => ({ id: g.id, name: g.name }))}
        occasions={occasions.map((o) => ({ id: o.id, name: o.name }))}
        kids={ctx.children.map((c) => ({ id: c.id, name: c.name, initial: initialOf(c.name), tone: ctx.toneOf.get(c.id) ?? 0 }))}
        sizes={ctx.sizes.map((z) => ({ order: z.sort_order, name: sizeName(z) }))} />
    </>
  );
}
