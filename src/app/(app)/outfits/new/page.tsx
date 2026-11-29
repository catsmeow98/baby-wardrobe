import type { Metadata } from 'next';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { NoChild } from '@/components/no-child';
import { OutfitBuilder } from '@/components/outfit-builder';
import type { ItemRow } from '@/lib/db';
import { pickItems } from '@/lib/outfit-data';
import { saveOutfit } from '../actions';
import { Initial } from '@/components/initial';
import { initialOf } from '@/lib/household-data';

export const metadata: Metadata = { title: 'New outfit' };

export default async function NewOutfitPage({ searchParams }: { searchParams: Promise<{ error?: string; child?: string }> }) {
  const { error, child: childParam } = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <NoChild />;
  const { data } = await ctx.supabase.from('inventory_items').select('*').in('child_id', ctx.children.map((c) => c.id)).order('created_at', { ascending: false });
  const items = await pickItems(ctx, (data ?? []) as ItemRow[]);
  return (
    <>
      <h1 className="font-display text-2xl font-bold">{ctx.children.length > 1 ? 'New outfit' : `New outfit for ${ctx.active.name}`}</h1>
      <FormMessage error={error} />
      <OutfitBuilder action={saveOutfit} items={items} groups={ctx.groups.map((g) => ({ id: g.id, name: g.name }))}
        types={ctx.categories.map((c) => ({ id: c.id, name: c.name, groupId: c.group_id }))}
        extra={ctx.children.length > 1 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">For</legend>
            <div className="flex flex-wrap gap-2">
              {ctx.children.map((c) => (
                <label key={c.id} className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line pl-1.5 pr-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
                  <input type="radio" name="childId" value={c.id} defaultChecked={c.id === (ctx.children.find((k) => k.id === childParam) ?? ctx.active)!.id} className="sr-only" />
                  <Initial letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />{c.name}
                </label>
              ))}
            </div>
          </fieldset>
        )} />
    </>
  );
}
