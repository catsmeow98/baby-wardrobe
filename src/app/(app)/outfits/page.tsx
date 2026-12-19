import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { NoChild } from '@/components/no-child';
import { OutfitBoard } from '@/components/outfit-board';
import { PopupSheet } from '@/components/popup-sheet';
import { btnGhostCls, inputCls } from '@/components/ui';
import { loadOccasions } from '@/lib/occasions';
import { autoLayout, placeAll } from '@/lib/outfit-layout';
import { editOccasion } from './actions';
import { btnCls } from '@/components/ui';
import { sizeName, type ItemRow } from '@/lib/db';
import { pickItems } from '@/lib/outfit-data';
import { outfitSize, outfitSizeText } from '@/lib/outfit-size';
import { Initial, initialsCls, kidChipOn } from '@/components/initial';
import { Crown, PremiumLock, PremiumPreview } from '@/components/premium';
import type { PickItem } from '@/lib/outfit-data';
import { toInventory } from '@/lib/context';
import { canWear, fitStateFor } from '@/lib/domain';
import { initialOf } from '@/lib/household-data';

export const metadata: Metadata = { title: 'Outfits' };

const sample = (name: string, icon: string, color: string): PickItem =>
  ({ id: name, name, typeId: '', typeName: name, groupId: '', icon, color, photoUrl: null, cutout: false, warn: null, now: [], later: [], past: [], sizeText: null });
/** Made-up outfits for the free plan's preview. */
const SAMPLE_OUTFITS = [
  { name: 'Park day', items: [sample('Tee', 'top', 'yellow'), sample('Shorts', 'shorts', 'blue')] },
  { name: 'Cozy Sunday', items: [sample('Sweater', 'sweater', 'green'), sample('Leggings', 'leggings', 'gray')] },
];

export default async function OutfitsPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; who?: string; wx?: string; size?: string; occasions?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <NoChild />;

  // Outfits belong to the household. Shown like the closet: All outfits, Fits anyone, or what fits one child now.
  const [{ data: outfitData }, occasions] = await Promise.all([
    ctx.supabase.from('outfits').select('id, name, notes, occasion_id, weather, child_ids').order('created_at', { ascending: false }),
    loadOccasions(ctx),
  ]);
  const outfits = (outfitData ?? []) as { id: string; name: string; notes: string | null; occasion_id: string | null; weather: string | null; child_ids: string[] | null }[];
  const { data: linkData } = outfits.length
    ? await ctx.supabase.from('outfit_items').select('outfit_id, item_id, sort_order, pos_x, pos_y, pos_w').in('outfit_id', outfits.map((o) => o.id)).order('sort_order')
    : { data: [] };
  const links = (linkData ?? []) as { outfit_id: string; item_id: string; pos_x: number | null; pos_y: number | null; pos_w: number | null }[];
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
  // When it fits no one, the first reason that holds, for the children it is for: a piece too small for all of them
  // (outgrown), one some child hasn't grown into (too big), a piece out of the closet, nobody's style, or no size to go by.
  type Misfit = 'outgrown' | 'next' | 'big' | 'stored' | 'daycare' | 'away' | 'style' | 'unknown';
  const misfit = (itemIds: string[], kids: typeof ctx.kids): Misfit => {
    const states = kids.map((k) => itemIds.map((id) => { const i = inv.get(id); return i ? fitStateFor(i, k.from, k.to) : 'unknown'; }));
    if (states.length && states.every((st) => st.includes('outgrown'))) return 'outgrown';
    // Between kids: one child has outgrown it and another hasn't grown into it yet: kept for the younger one.
    const growing = kids.filter((_, n) => !states[n].includes('outgrown') && states[n].includes('notyet'));
    if (growing.length && states.some((st) => st.includes('outgrown'))) return 'next';
    if (growing.length) return 'big';
    const away = itemIds.map((id) => inv.get(id)?.status).find((st) => st && st !== 'active');
    if (away) return away === 'stored' ? 'stored' : away === 'daycare' ? 'daycare' : 'away';
    if (kids.length && kids.every((k) => itemIds.some((id) => !canWear(k.wears, genderOf.get(id) ?? null)))) return 'style';
    return 'unknown';
  };
  const MISFIT: Record<Misfit, { text: string; cls: string }> = {
    outgrown: { text: 'Outgrown', cls: 'bg-bad-soft text-bad' },
    next: { text: 'Next for', cls: 'bg-cold-soft text-cold' },
    big: { text: 'Too big', cls: 'bg-cold-soft text-cold' },
    stored: { text: 'In storage', cls: 'bg-line text-muted' },
    daycare: { text: 'At daycare', cls: 'bg-line text-muted' },
    away: { text: 'Not in closet', cls: 'bg-line text-muted' },
    style: { text: 'Not their style', cls: 'bg-warn-soft text-warn' },
    unknown: { text: 'Size unknown', cls: 'bg-line text-muted' },
  };
  const tagCls = 'inline-flex items-center gap-1 rounded-full px-2 py-px font-bold';
  const many = ctx.children.length > 1;
  const whoKid = ctx.kids.find((k) => k.id === sp.who);
  const who: 'all' | 'fits' | 'kid' = whoKid ? 'kid' : sp.who === 'fits' ? 'fits' : 'all';
  const all = outfits.map((o) => {
    const itemIds = links.filter((l) => l.outfit_id === o.id).map((l) => l.item_id);
    const items = itemIds.map((id) => picks.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
    const mine = links.filter((l) => l.outfit_id === o.id && picks.has(l.item_id));
    const placed = placeAll(mine.map((l) => l.item_id), new Map(mine.map((l) => [l.item_id, { x: l.pos_x, y: l.pos_y, w: l.pos_w }])));
    // Who it is for (none picked = anyone): fits is worked out for them.
    const forKids = (o.child_ids ?? []).length ? ctx.kids.filter((k) => o.child_ids!.includes(k.id)) : ctx.kids;
    const size = outfitSize(items.map((i) => i.sizeOrders ?? []));
    const why = misfit(itemIds, forKids);
    // Who it waits for, when it is between kids: those it is too big for and not yet outgrown.
    const nextFor = why === 'next' ? forKids.filter((k) => {
      const st = itemIds.map((id) => { const i = inv.get(id); return i ? fitStateFor(i, k.from, k.to) : 'unknown'; });
      return !st.includes('outgrown') && st.includes('notyet');
    }) : [];
    return { o, items, placed, size, fits: forKids.filter((k) => fitsKid(itemIds, k)), misfit: why, nextFor };
  });
  const wx = sp.wx === 'warm' || sp.wx === 'cold' ? sp.wx : '';
  const sizeF = sp.size && /^\d{1,2}$/.test(sp.size) ? ctx.sizeByOrder.get(Number(sp.size)) : undefined;
  const sizeLabel = (o: number) => { const z = ctx.sizeByOrder.get(o); return z ? sizeName(z) : ''; };
  const shown = all
    .filter((x) => (who === 'all' ? true : who === 'fits' ? x.fits.length > 0 : x.fits.some((k) => k.id === whoKid!.id)))
    .filter((x) => !wx || x.o.weather === wx || x.o.weather === 'any' || !x.o.weather)
    .filter((x) => !sizeF || (x.size.kind === 'range' && sizeF.sort_order >= x.size.from && sizeF.sort_order <= x.size.to));
  // Grouped by occasion, in the account's order; untagged last.
  const sections = [...occasions.map((oc) => ({ key: oc.id, name: oc.name })), { key: '', name: 'Other' }]
    .map((sec) => ({ ...sec, list: shown.filter((x) => (x.o.occasion_id && occasions.some((oc) => oc.id === x.o.occasion_id) ? x.o.occasion_id : '') === sec.key) }))
    .filter((sec) => sec.list.length);
  const hrefWith = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams();
    if (sp.who) q.set('who', sp.who);
    if (wx) q.set('wx', wx);
    if (sizeF) q.set('size', String(sizeF.sort_order));
    for (const [k, v] of Object.entries(patch)) { if (v) q.set(k, v); else q.delete(k); }
    return `/outfits${q.size ? `?${q}` : ''}`;
  };
  const wxIcon = (w: string | null) => (w === 'warm' ? '☀' : w === 'cold' ? '❄' : null);
  const chip = (on: boolean) => `flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`;
  const kidOf = (id: string) => ctx.children.find((c) => c.id === id);

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Outfits</h1>
        {!ctx.plan.premium
          ? <PremiumLock title="Outfits" what="Mix and match closet pieces into outfits for daycare, outings and photos, and see which ones fit each child today." className={`${btnCls} inline-flex items-center gap-1.5`}>+ New <Crown /></PremiumLock>
          : (
            <span className="flex items-center gap-2">
              <PopupSheet label="Outfit occasions" button="Occasions" buttonClass={btnGhostCls} defaultOpen={sp.occasions === '1'}>
                <h2 className="text-lg font-extrabold">Outfit occasions</h2>
                <p className="text-sm text-muted">Outfits are grouped by these.</p>
                <ul className="flex flex-col">
                  {occasions.map((oc, i) => (
                    <li key={oc.id} className="flex items-center gap-2 border-t border-line py-2 first:border-t-0">
                      <form action={editOccasion} className="flex min-w-0 flex-1 gap-2">
                        <input type="hidden" name="op" value="rename" />
                        <input type="hidden" name="id" value={oc.id} />
                        <input className={`${inputCls} h-10 min-w-0 flex-1`} name="name" defaultValue={oc.name} maxLength={40} aria-label={`Rename ${oc.name}`} />
                        <button className="tap text-sm text-accent underline" type="submit">Save</button>
                      </form>
                      <span className="text-xs text-muted">{outfits.filter((o) => o.occasion_id === oc.id).length}</span>
                      {(['up', 'down'] as const).map((d) => (
                        <form key={d} action={editOccasion}>
                          <input type="hidden" name="op" value={d} />
                          <input type="hidden" name="id" value={oc.id} />
                          <button type="submit" disabled={d === 'up' ? i === 0 : i === occasions.length - 1} aria-label={`Move ${oc.name} ${d}`} className="flex size-9 items-center justify-center rounded-full border border-line disabled:opacity-30">{d === 'up' ? '↑' : '↓'}</button>
                        </form>
                      ))}
                      <form action={editOccasion}>
                        <input type="hidden" name="op" value="delete" />
                        <input type="hidden" name="id" value={oc.id} />
                        <button type="submit" aria-label={`Remove ${oc.name}`} className="flex size-9 items-center justify-center rounded-full border border-line text-bad">×</button>
                      </form>
                    </li>
                  ))}
                </ul>
                <form action={editOccasion} className="flex gap-2">
                  <input type="hidden" name="op" value="add" />
                  <input className={`${inputCls} flex-1`} name="name" maxLength={40} placeholder="New occasion, like Grandma's" aria-label="New occasion" required />
                  <button className={btnCls} type="submit">Add</button>
                </form>
              </PopupSheet>
              <Link className={btnCls} href="/outfits/new">+ New</Link>
            </span>
          )}
      </div>
      <FormMessage error={sp.error} message={sp.ok} />
      {!ctx.plan.premium && outfits.length > 0 && <p className="text-sm text-muted">Making and editing outfits is part of Premium.</p>}
      {!ctx.plan.premium && outfits.length === 0 && (
        <PremiumPreview title="Outfits" what="Mix and match closet pieces into outfits for daycare, outings and photos, and see which ones fit each child today." note="Sample outfits">
          <ul className="grid grid-cols-2 gap-2.5">
            {SAMPLE_OUTFITS.map((o) => (
              <li key={o.name} className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-2.5">
                <OutfitBoard pieces={autoLayout(o.items.map((x) => x.id)).map((at, k) => ({ item: o.items[k], at }))} />
                <span className="font-bold leading-tight">{o.name}</span>
                <span className="text-xs text-muted">{o.items.length} pieces · fits</span>
              </li>
            ))}
          </ul>
        </PremiumPreview>
      )}
      {outfits.length > 0 && (
        <nav aria-label="Show outfits" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Link href={hrefWith({ who: null })} aria-current={who === 'all' ? 'true' : undefined} className={chip(who === 'all')}>All outfits</Link>
          <Link href={hrefWith({ who: 'fits' })} aria-current={who === 'fits' ? 'true' : undefined} className={chip(who === 'fits')}
            aria-label={many ? `Fits ${ctx.children.map((c) => c.name).join(', ')} or any of them` : 'Fits now'}>
            {many ? <>Fits <span className={initialsCls}>{ctx.children.map((c) => <Initial key={c.id} letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />)}</span></> : 'Fits now'}
          </Link>
          {many && ctx.kids.map((k) => (
            <Link key={k.id} href={hrefWith({ who: k.id })} aria-current={whoKid?.id === k.id ? 'true' : undefined} className={chip(false).replace('border-line bg-surface', kidChipOn(whoKid?.id === k.id, ctx.toneOf.get(k.id)))}>
              <Initial letter={initialOf(k.name)} name={k.name} tone={ctx.toneOf.get(k.id) ?? 0} size="md" />{k.name}
            </Link>
          ))}
          <span aria-hidden="true" className="mx-1 w-px shrink-0 bg-line" />
          <Link href={hrefWith({ wx: wx === 'warm' ? null : 'warm' })} aria-current={wx === 'warm' ? 'true' : undefined} className={chip(wx === 'warm')}>☀ Warm</Link>
          <Link href={hrefWith({ wx: wx === 'cold' ? null : 'cold' })} aria-current={wx === 'cold' ? 'true' : undefined} className={chip(wx === 'cold')}>❄ Cold</Link>
          <span aria-hidden="true" className="mx-1 w-px shrink-0 bg-line" />
          {[...new Set(all.flatMap((x) => (x.size.kind === 'range' ? Array.from({ length: x.size.to - x.size.from + 1 }, (_, k) => x.size.kind === 'range' ? x.size.from + k : 0) : [])))].sort((a, b) => a - b).map((ord) => (
            <Link key={ord} href={hrefWith({ size: sizeF?.sort_order === ord ? null : String(ord) })} aria-current={sizeF?.sort_order === ord ? 'true' : undefined} className={chip(sizeF?.sort_order === ord)}>{sizeLabel(ord)}</Link>
          ))}
        </nav>
      )}
      {outfits.length === 0 ? (!ctx.plan.premium ? null :
        <EmptyState icon="outfit" title="No outfits yet" href="/outfits/new" action="Make an outfit" primary />
      ) : shown.length === 0 ? (
        <EmptyState icon="outfit" title={whoKid ? `No outfit fits ${whoKid.name} right now` : 'No outfit fits right now'} />
      ) : (
        sections.map((sec) => (
          <section key={sec.key || 'other'} className="flex flex-col gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-muted">{sec.name} · {sec.list.length}</h2>
            <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
              {sec.list.map(({ o, items, placed, fits, size, misfit, nextFor }) => {
                const byId = new Map(items.map((i) => [i.id, i]));
                return (
                  <li key={o.id} data-del-id={o.id}>
                    <Link href={`/outfits/${o.id}`} className="flex h-full flex-col gap-1.5 rounded-xl border border-line bg-surface p-2 hover:border-accent">
                      <OutfitBoard pieces={placed.map((at) => ({ item: byId.get(at.id)!, at }))} />
                      <span className="flex items-start justify-between gap-1 font-bold leading-tight [overflow-wrap:anywhere]">{o.name}{wxIcon(o.weather) && <span aria-label={o.weather ?? ''}>{wxIcon(o.weather)}</span>}</span>
                      <span className="flex flex-wrap items-center gap-1 text-xs text-muted">
                        {size.kind !== 'none' && <span className="rounded-full bg-bg px-1.5 py-px font-bold text-ink">{outfitSizeText(size, sizeLabel)}</span>}
                        {fits.length > 0
                          ? <span className={`${tagCls} bg-good-soft text-good`}>Fits{many && <span className={initialsCls}>{fits.map((k) => { const c = kidOf(k.id)!; return <Initial key={k.id} letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(k.id)} />; })}</span>} now</span>
                          : misfit === 'next'
                            ? <span className={`${tagCls} ${MISFIT.next.cls}`}>Next for<span className={initialsCls}>{nextFor.map((k) => { const c = kidOf(k.id)!; return <Initial key={k.id} letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(k.id)} />; })}</span></span>
                            : <span className={`${tagCls} ${MISFIT[misfit].cls}`}>{MISFIT[misfit].text}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
