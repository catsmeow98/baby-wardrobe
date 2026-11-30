import type { Metadata } from 'next';
import Link from 'next/link';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { NoChild } from '@/components/no-child';
import { OutfitCollage } from '@/components/outfit-collage';
import { btnCls } from '@/components/ui';
import type { ItemRow } from '@/lib/db';
import { pickItems } from '@/lib/outfit-data';
import { Initial } from '@/components/initial';
import { initialOf } from '@/lib/household-data';

export const metadata: Metadata = { title: 'Outfits' };

export default async function OutfitsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; show?: string; kid?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <NoChild />;

  // Every child's outfits (marked with their initial), or one child's by pill.
  const kidF = ctx.children.length > 1 ? ctx.children.find((c) => c.id === sp.kid) : undefined;
  const q = ctx.supabase.from('outfits').select('id, name, notes, child_id');
  const { data: outfitData } = await (kidF ? q.eq('child_id', kidF.id) : q.in('child_id', ctx.children.map((c) => c.id))).order('created_at', { ascending: false });
  const outfits = (outfitData ?? []) as { id: string; name: string; notes: string | null; child_id: string }[];
  const kidOf = (id: string) => { const n = ctx.children.findIndex((c) => c.id === id); return n < 0 ? null : { name: ctx.children[n].name, tone: ctx.toneOf.get(id) }; };
  const { data: linkData } = outfits.length
    ? await ctx.supabase.from('outfit_items').select('outfit_id, item_id, sort_order').in('outfit_id', outfits.map((o) => o.id)).order('sort_order')
    : { data: [] };
  const links = (linkData ?? []) as { outfit_id: string; item_id: string }[];
  const ids = [...new Set(links.map((l) => l.item_id))];
  const { data: itemRows } = ids.length ? await ctx.supabase.from('inventory_items').select('*').in('id', ids) : { data: [] };
  const picks = new Map((await pickItems(ctx, (itemRows ?? []) as ItemRow[])).map((p) => [p.id, p]));
  // Fits now: nothing in it is outgrown or out of use. Needs a swap: something is.
  const show = sp.show === 'fits' || sp.show === 'swap' ? sp.show : '';
  const all = outfits.map((o) => {
    const items = links.filter((l) => l.outfit_id === o.id).map((l) => picks.get(l.item_id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
    return { o, items, warned: items.filter((i) => i.warn).length };
  });
  const showHref = (v: string, kid: string | null) => {
    const p = new URLSearchParams();
    if (v) p.set('show', v);
    if (kid) p.set('kid', kid);
    const qs = p.toString();
    return qs ? `/outfits?${qs}` : '/outfits';
  };
  const shown = all.filter((x) => !show || (show === 'swap' ? x.warned > 0 : x.warned === 0));

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Outfits</h1>
        <Link className={btnCls} href={kidF ? `/outfits/new?child=${kidF.id}` : '/outfits/new'}>+ New</Link>
      </div>
      <FormMessage error={sp.error} message={sp.ok} />
      {/* One row: whose outfits (several children), then whether they still fit. */}
      {(ctx.children.length > 1 || outfits.length > 0) && (
        <nav aria-label="Show outfits" className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1">
          {ctx.children.length > 1 && (
            <>
              <Link href={showHref(show, null)} aria-current={!kidF ? 'true' : undefined}
                className={`flex h-9 shrink-0 items-center rounded-full border px-3 text-sm ${!kidF ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>Everyone</Link>
              {ctx.children.map((c) => (
                <Link key={c.id} href={showHref(show, c.id)} aria-current={kidF?.id === c.id ? 'true' : undefined} aria-label={c.name}
                  className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-1.5 text-sm ${kidF?.id === c.id ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>
                  <Initial letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />
                </Link>
              ))}
              {outfits.length > 0 && <span aria-hidden="true" className="h-6 w-px shrink-0 bg-line" />}
            </>
          )}
          {outfits.length > 0 && ([['', 'All'], ['fits', 'Fits now'], ['swap', 'Needs a swap']] as const).map(([v, l]) => (
            <Link key={v} href={showHref(v, kidF?.id ?? null)} aria-current={show === v ? 'true' : undefined}
              className={`flex h-9 shrink-0 items-center rounded-full border px-3 text-sm ${show === v ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`}>{l}</Link>
          ))}
        </nav>
      )}
      {outfits.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-muted">No outfits yet. Mix and match closet items into your first one; outfits don&apos;t count toward goals.</div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-muted">{show === 'swap' ? 'Every outfit still fits.' : 'No outfit fits right now.'}</div>
      ) : (
        <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
          {shown.map(({ o, items, warned }) => {
            return (
              <li key={o.id}>
                <Link href={`/outfits/${o.id}`} className="flex h-full flex-col gap-1.5 rounded-xl border border-line bg-surface p-2.5 hover:border-accent">
                  <OutfitCollage items={items} />
                  <span className="flex items-start justify-between gap-1.5">
                    <span className="font-bold leading-tight [overflow-wrap:anywhere]">{o.name}</span>
                    {ctx.children.length > 1 && !kidF && kidOf(o.child_id) && <Initial letter={initialOf(kidOf(o.child_id)!.name)} name={kidOf(o.child_id)!.name} tone={kidOf(o.child_id)!.tone} size="md" />}
                  </span>
                  <span className="text-xs text-muted">
                    {items.length} piece{items.length === 1 ? '' : 's'}
                    {warned > 0 && <b className="text-warn"> · {warned} {warned === 1 ? 'needs' : 'need'} a swap</b>}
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
