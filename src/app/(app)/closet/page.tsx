import type { Metadata } from 'next';
import Link from 'next/link';
import { CleanupButton } from '@/components/closet-cleanup';
import { getContext, toInventory } from '@/lib/context';
import { NoChild } from '@/components/no-child';
import { Pill } from '@/components/pill';
import { inputCls } from '@/components/ui';
import { COLORS, FIT_FEEDBACK, FIT_LABELS, GENDERS, STATUSES } from '@/lib/db';
import { loadTags } from '@/lib/tags';
import type { ItemRow, SizeLabelRow } from '@/lib/db';
import { listOf } from '@/lib/multi';
import { TypeIcon } from '@/components/item-icon';
import { signedUrls } from '@/lib/photos';
import { ColorDot } from '@/components/color-dot';
import { CategoryChips, FilterSheet, SelectToggle, SortSelect, TickRow } from '@/components/closet-filters';
import { currentUrl } from '@/lib/back';
import { canWear, cardTitle, filterItems, fitStateFor, householdFit, parseTagRange, type FitState, type HouseholdFit } from '@/lib/domain';
import { Initial, initialsCls, kidChipOn } from '@/components/initial';
import { Crown, PremiumLock } from '@/components/premium';
import { FREE_LIMITS, countedPieces } from '@/lib/plan';
import { initialOf } from '@/lib/household-data';
import { tagFitText } from '@/lib/fit-text';
import { ClosetGrid } from '@/components/closet-grid';

/** A piece's household standing as a fit filter value. */
const HOUSEHOLD_FIT: Record<HouseholdFit['kind'], FitState> = { fits: 'fits', between: 'notyet', ahead: 'notyet', outgrown: 'outgrown', style: 'unknown', unknown: 'unknown' };

export const metadata: Metadata = { title: 'Closet' };

// Filters can repeat (?cat=a&cat=b). f=1 marks a submitted filter form, so ticking no status means any status, not the default.
type Many = string | string[];
type SP = { who?: string; kids?: string | string[]; q?: string; fit?: Many; cat?: Many; group?: Many; gender?: Many; color?: Many; sort?: string; size?: Many; status?: Many; tag?: Many; pic?: Many; f?: string; added?: string; photos?: string; tags?: string; updated?: string; deleted?: string; error?: string };

export default async function ClosetPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const ctx = await getContext();
  if (!ctx.active) return <NoChild />;
  // Opening an item or the add pages carries this address along, so finishing there comes back to the same filters.
  const here = currentUrl('/closet', sp);
  const bk = encodeURIComponent(here);

  const [{ data: itemRows }, { data: labelData }, { data: brandData }, tagInfo] = await Promise.all([
    ctx.supabase.from('inventory_items').select('*').eq('owner_id', ctx.user.id).order('created_at', { ascending: false }),
    ctx.supabase.from('size_labels').select('id, size_id, label, sort_order'),
    ctx.supabase.from('brands').select('id, name'),
    loadTags(ctx),
  ]);
  const labels = (labelData ?? []) as SizeLabelRow[];
  const labelById = new Map(labels.map((l) => [l.id, l]));
  const tagGroupOf = new Map(labels.map((l) => [l.id, ctx.orderOf.get(l.size_id) ?? 0]));
  const brandById = new Map(((brandData ?? []) as { id: string; name: string }[]).map((b) => [b.id, b.name]));
  const rows = (itemRows ?? []) as ItemRow[];
  const { data: photoData } = rows.length
    ? await ctx.supabase.from('inventory_photos').select('inventory_item_id, storage_path, sort_order').in('inventory_item_id', rows.map((r) => r.id)).order('sort_order')
    : { data: [] };
  const coverPath = new Map<string, string>();
  for (const p of (photoData ?? []) as { inventory_item_id: string; storage_path: string }[]) {
    if (!coverPath.has(p.inventory_item_id)) coverPath.set(p.inventory_item_id, p.storage_path);
  }
  const coverUrls = await signedUrls(ctx.supabase, [...coverPath.values()]);
  const feedbackById = new Map(rows.map((r) => [r.id, r.fit_feedback]));
  const items = toInventory(rows, ctx, tagGroupOf).map((i, n) => ({ ...i, brand: brandById.get(rows[n].brand_id ?? '') ?? null }));

  // The closet is shared. Everyone (several children), or one child: what they can wear, with fit measured against them.
  // With several children: All items, Fits someone, or one child (only what fits them now). The header's pick is the
  // default: Everyone opens All items, a child opens their view.
  const many = ctx.children.length > 1;
  const whoParam = sp.who ?? (many && !ctx.everyone ? ctx.active.id : 'all');
  const whoKid = many ? ctx.kids.find((k) => k.id === whoParam) : undefined;
  const view: 'all' | 'fits' | 'kid' = !many ? 'kid' : whoKid ? 'kid' : whoParam === 'fits' ? 'fits' : 'all';
  const fitKid = whoKid ?? ctx.kids.find((k) => k.id === ctx.active!.id);
  // Filters sheet: pieces that fit any of the ticked children now.
  const kidPicks = many ? listOf(sp.kids).filter((id) => ctx.kids.some((k) => k.id === id)) : [];
  const fitFrom = fitKid?.from ?? null;
  const fitTo = fitKid?.to ?? null;
  const genderOf = new Map(rows.map((r) => [r.id, r.gender]));
  const colorOf = new Map(rows.map((r) => [r.id, r.color]));
  const fits = listOf(sp.fit).filter((v): v is FitState => v in FIT_LABELS);
  const cats = listOf(sp.cat);
  const groupIds = listOf(sp.group);
  const tagSizes = listOf(sp.size);
  const genders = listOf(sp.gender);
  const colors = listOf(sp.color);
  // Tags are shared by all children; only ones on this child's items are offered as filters.
  const tagPicks = listOf(sp.tag);
  const pics = listOf(sp.pic).filter((v) => v === 'yes' || v === 'no');
  const usedTagIds = new Set(rows.flatMap((r) => tagInfo.idsByItem.get(r.id) ?? []));
  const tagOptions = tagInfo.tags.filter((t) => usedTagIds.has(t.id) || tagPicks.includes(t.id));
  // Active pieces by default. Once the filters are submitted, no status ticked means any ("all" is from older links).
  const statusPicked = listOf(sp.status).filter((v) => v !== 'all');
  const statuses = statusPicked.length || sp.f === '1' || listOf(sp.status).includes('all') ? statusPicked : ['active'];
  const shown = filterItems(
    items,
    {
      q: sp.q,
      // The fit filter is applied below: against one child, or against the whole household. Item categories and types
      // are below too: a piece matches a ticked category or a ticked type.
      tagGroups: tagSizes.map(Number).filter(Number.isFinite),
      statuses,
    },
    fitFrom,
    fitTo,
  );
  const stateOf = (i: (typeof items)[number]): FitState => (view === 'kid' ? fitStateFor(i, fitFrom, fitTo) : HOUSEHOLD_FIT[householdFit(i, ctx.kids).kind]);
  // For the Filters button's live count: every piece the search and child pick allow, with what the filters look at.
  const facets = items
    .filter((i) => !sp.q?.trim() || `${i.name} ${i.brand ?? ''} ${i.notes ?? ''}`.toLowerCase().includes(sp.q.trim().toLowerCase()))
    .filter((i) => !whoKid || canWear(whoKid.wears, i.gender))
    .map((i) => ({
      fit: stateOf(i), cat: i.categoryId, group: ctx.catById.get(i.categoryId)?.group_id ?? '', size: i.tagGroup === null ? '' : String(i.tagGroup),
      status: i.status, color: colorOf.get(i.id) ?? 'none', gender: genderOf.get(i.id) ?? 'none', tags: tagInfo.idsByItem.get(i.id) ?? [], pic: coverPath.has(i.id) ? 'yes' : 'no',
    }));
  const filtered = shown
    .filter((i) => (!groupIds.length && !cats.length) || cats.includes(i.categoryId) || groupIds.includes(ctx.catById.get(i.categoryId)?.group_id ?? ''))
    .filter((i) => !colors.length || colors.includes(colorOf.get(i.id) ?? 'none'))
    .filter((i) => !genders.length || genders.includes(genderOf.get(i.id) ?? 'none'))
    .filter((i) => !tagPicks.length || (tagInfo.idsByItem.get(i.id) ?? []).some((t) => tagPicks.includes(t)))
    .filter((i) => !pics.length || pics.includes(coverPath.has(i.id) ? 'yes' : 'no'))
    // Fit. One child (alone, or picked of several): measured against them, and a picked child's view shows what fits them
    // now unless a fit filter says otherwise. All items / Fits someone: the piece's household standing, the same one its
    // card shows (fits someone; next for someone, or between kids; outgrown by all; unknown or nobody's style).
    .filter((i) => {
      if (whoKid && !canWear(whoKid.wears, i.gender)) return false;
      const state = stateOf(i);
      if (kidPicks.length && !ctx.kids.some((k) => kidPicks.includes(k.id) && canWear(k.wears, i.gender) && fitStateFor(i, k.from, k.to) === 'fits')) return false;
      if (fits.length) return fits.includes(state);
      if (whoKid) return state === 'fits';
      return view !== 'fits' || state === 'fits';
    });
  const sort = sp.sort ?? 'new';
  const typeName = (id: string) => ctx.catById.get(id)?.name ?? '';
  const ordered = sort === 'new' ? filtered : [...filtered].sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name)
    : sort === 'type' ? typeName(a.categoryId).localeCompare(typeName(b.categoryId)) || a.name.localeCompare(b.name)
    : (a.fitFrom ?? 99) - (b.fitFrom ?? 99) || a.name.localeCompare(b.name));
  const pieces = filtered.reduce((s, i) => s + i.quantity, 0);
  // The sizes a tag covers: one size for a listed tag, the covered sizes for a custom range such as 6-12M.
  const tagRangeOf = (r: ItemRow): { from: number | null; to: number | null } => {
    if (r.label_id) {
      const o = tagGroupOf.get(r.label_id) ?? null;
      return { from: o, to: o };
    }
    if (r.custom_tag) {
      const c = parseTagRange(r.custom_tag.replace(/M$/i, ''));
      if (!('error' in c)) return { from: c.fitFrom, to: c.fitTo };
    }
    return { from: null, to: null };
  };
  const isDefaultStatus = statuses.length === 1 && statuses[0] === 'active';
  const activeFilters = [kidPicks, fits, groupIds, cats, tagSizes, genders, tagPicks, colors, pics].filter((l) => l.length > 0).length + (isDefaultStatus ? 0 : 1) + (sort !== 'new' ? 1 : 0);
  const rowOf = new Map(rows.map((r) => [r.id, r]));
  const fbLabel = (v: number | null | undefined) => FIT_FEEDBACK.find(([k]) => Number(k) === v)?.[1];

  // Links that change one filter and keep the rest: the child pills and the × on each filter that is on.
  const base: Record<string, string[]> = {
    // Only when it differs from the header's pick, so links stay short.
    who: !many ? [] : (sp.who ? [whoParam] : []),
    kids: kidPicks,
    q: sp.q ? [sp.q] : [], fit: fits, cat: cats, group: groupIds, size: tagSizes, gender: genders, color: colors, tag: tagPicks, pic: pics,
    status: isDefaultStatus ? [] : statuses.length ? statuses : ['all'], sort: sort !== 'new' ? [sort] : [],
  };
  const link = (change: Record<string, string[]>) => {
    const p = new URLSearchParams();
    const v = { ...base, ...change };
    for (const [k, xs] of Object.entries(v)) for (const x of xs) p.append(k, x);
    if (v.status.length) p.set('f', '1');
    const qs = p.toString();
    return qs ? `/closet?${qs}` : '/closet';
  };
  const without = (k: string, x: string) => link({ [k]: base[k].filter((y) => y !== x) });
  // Fit wording: for the household in All items / Fits someone, else for the one child.
  // The same four for one child or the household (then: fits someone now, up next for someone, outgrown by everyone).
  const fitLabels: Record<string, string> = { fits: 'Fits now', notyet: 'Up next', outgrown: 'Outgrown', unknown: 'Unknown' };
  const label = (k: string, x: string): string => {
    switch (k) {
      case 'kids': return `Fits ${ctx.children.find((c) => c.id === x)?.name ?? 'child'}`;
      case 'fit': return fitLabels[x as FitState] ?? x;
      case 'cat': return ctx.catById.get(x)?.name ?? 'Item type';
      case 'group': return ctx.groups.find((g) => g.id === x)?.name ?? 'Group';
      case 'size': return `Tag ${ctx.sizeByOrder.get(Number(x))?.label ?? x}`;
      case 'gender': return x === 'none' ? 'No gender' : GENDERS.find(([v]) => v === x)?.[1] ?? x;
      case 'color': return x === 'none' ? 'No color' : COLORS.find(([v]) => v === x)?.[1] ?? x;
      case 'tag': return tagInfo.tags.find((t) => t.id === x)?.name ?? 'Tag';
      case 'pic': return x === 'no' ? 'No photo' : 'Has a photo';
      case 'status': return x === 'all' ? 'Any status' : STATUSES.find(([v]) => v === x)?.[1] ?? x;
      default: return x;
    }
  };
  const onChips = (['kids', 'fit', 'group', 'cat', 'size', 'status', 'gender', 'color', 'tag', 'pic'] as const).flatMap((k) => base[k].map((x) => ({ k, x })));
  const chipCls = (on: boolean) => `flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm ${on ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface'}`;
  // One filter pane: a tick row each, with an optional line on top.
  const Checks = ({ title, name, options, picked, note }: { title: string; name: string; options: [string, string][]; picked: string[]; note?: string }) => (
    <fieldset>
      <legend className="sr-only">{title}</legend>
      {note && <p className="pt-3 text-xs text-muted">{note}</p>}
      {options.map(([v, l]) => <TickRow key={v} name={name} value={v} checked={picked.includes(v)}>{l}</TickRow>)}
    </fieldset>
  );

  return (
    <>
      {/* Title on its own line; the count and the buttons share the line under it, so a long name never squeezes them. */}
      <h1 className="font-display text-2xl font-bold [overflow-wrap:anywhere]">{many ? 'Closet' : `${ctx.active.name}’s closet`}</h1>
      <div className="-mt-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">
            {pieces} piece{pieces === 1 ? '' : 's'}
            {sp.added ? ` · ${sp.added} added` : ''}
            {sp.updated ? ` · ${sp.updated} updated` : ''}
            {sp.deleted ? ` · ${sp.deleted} deleted` : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <CleanupButton />
          {filtered.length > 0 && <SelectToggle />}
          {!ctx.plan.premium && countedPieces(rows) >= FREE_LIMITS.items
            ? <PremiumLock title="Add more items" what={`The free plan holds ${FREE_LIMITS.items} pieces. Premium has no limit, with room for packed-away bins and bags of hand-me-downs.`} className="flex h-10 items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3.5 text-sm font-bold">+ Add <Crown /></PremiumLock>
            : <Link className="flex h-10 items-center rounded-[10px] bg-accent px-3.5 text-sm font-bold text-accent-ink" href={`/closet/bulk?back=${bk}`}>+ Add</Link>}
        </div>
      </div>
      {sp.error && <p role="alert" className="text-sm text-bad">{sp.error}</p>}
      {sp.tags === 'partial' && <p role="status" className="text-sm text-warn">Items were added, but their tags could not be saved. Add them on each item.</p>}
      {sp.photos === 'partial' && <p role="status" className="text-sm text-warn">Items were added, but some photos could not be attached. Open an item to add them again.</p>}

      {many && (
        <nav aria-label="Whose clothes" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Link href={link({ who: ['all'] })} aria-current={view === 'all' ? 'true' : undefined} className={chipCls(view === 'all')}>All items</Link>
          <Link href={link({ who: ['fits'] })} aria-current={view === 'fits' ? 'true' : undefined} className={chipCls(view === 'fits')}
            aria-label={`Fits ${ctx.children.map((c) => c.name).join(', ')} or any of them`}>
            Fits <span className={initialsCls}>{ctx.children.map((c) => <Initial key={c.id} letter={initialOf(c.name)} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />)}</span>
          </Link>
          {ctx.kids.map((k) => (
            <Link key={k.id} href={link({ who: [k.id] })} aria-current={whoKid?.id === k.id ? 'true' : undefined} className={chipCls(false).replace('border-line bg-surface', kidChipOn(whoKid?.id === k.id, ctx.toneOf.get(k.id)))}>
              <Initial letter={initialOf(k.name)} name={k.name} tone={ctx.toneOf.get(k.id) ?? 0} size="md" />{k.name}
            </Link>
          ))}
        </nav>
      )}
      <form id="closet-filters" className="flex flex-col gap-3" method="get" role="search">
        <input type="hidden" name="f" value="1" />
        {sp.who && many && <input type="hidden" name="who" value={whoParam} />}
        <div className="flex gap-2">
          <input className={`${inputCls} h-11 min-w-0 flex-1 !rounded-full px-4`} type="search" name="q" defaultValue={sp.q ?? ''} placeholder="Search name, brand, notes" aria-label="Search" />
          <FilterSheet count={activeFilters - (sort !== 'new' ? 1 : 0)} clearHref={sp.q ? `/closet?q=${encodeURIComponent(sp.q)}` : '/closet'} facets={facets} defaultFit={whoKid || view === 'fits' ? 'fits' : null}
            panes={[
              { key: 'fit', label: 'Fit', content: <Checks title="Fit" name="fit" options={Object.entries(fitLabels)} picked={fits} note={many && view !== 'kid' ? 'Fits anyone in the family.' : whoKid ? `For ${whoKid.name}.` : undefined} /> },
              // Item type: tick a whole category, or open it for its types.
              { key: 'type', label: 'Item type', content: <CategoryChips groups={ctx.groups.map((g) => ({ id: g.id, name: g.name, types: ctx.categories.filter((c) => c.group_id === g.id) }))} pickedGroups={groupIds} pickedTypes={cats} /> },
              { key: 'size', label: 'Tag size', content: <Checks title="Tag size" name="size" options={ctx.sizes.map((z) => [String(z.sort_order), z.label])} picked={tagSizes} /> },
              { key: 'status', label: 'Status', content: <Checks title="Status" name="status" options={STATUSES.map(([v, l]) => [v, l])} picked={statuses} /> },
              { key: 'color', label: 'Color', content: (
                <fieldset>
                  <legend className="sr-only">Color</legend>
                  {COLORS.map(([v, l]) => <TickRow key={v} name="color" value={v} checked={colors.includes(v)}><ColorDot color={v} className="size-4" />{l}</TickRow>)}
                  <TickRow name="color" value="none" checked={colors.includes('none')}>Not set</TickRow>
                </fieldset>
              ) },
              { key: 'gender', label: 'Gender', content: <Checks title="Gender" name="gender" options={[...GENDERS.map(([v, l]) => [v, l] as [string, string]), ['none', 'Not set']]} picked={genders} /> },
              ...(tagOptions.length > 0 ? [{ key: 'tag', label: 'Tags', content: <Checks title="Tags" name="tag" options={tagOptions.map((t) => [t.id, t.name] as [string, string])} picked={tagPicks} /> }] : []),
              { key: 'pic', label: 'Photo', content: <Checks title="Photo" name="pic" options={[['no', 'No photo'], ['yes', 'Has a photo']]} picked={pics} /> },
            ]} />
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap gap-1.5">
            {onChips.map(({ k, x }) => (
              <Link key={`${k}${x}`} href={without(k, x)} className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm" aria-label={`Remove filter ${label(k, x)}`}>
                {k === 'cat' && <TypeIcon type={ctx.catById.get(x)} size={16} className="text-accent" />}{label(k, x)} <b aria-hidden="true">×</b>
              </Link>
            ))}
            {(onChips.length > 0 || sp.q) && <Link className="flex h-8 items-center px-1 text-sm text-accent underline" href="/closet">Clear</Link>}
          </div>
          <SortSelect value={sort} options={[['new', 'Newest first'], ['name', 'Name'], ['type', 'Item type'], ['size', 'Size']]} />
        </div>
      </form>

      {fitFrom === null && (
        <p className="rounded-lg bg-warn-soft p-3 text-sm text-warn">
          {fitKid?.name ?? ctx.active.name} has no current size, so fit shows as unknown. <Link className="underline" href="/settings?s=children">Set a size</Link>.
        </p>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-muted">
          {items.length === 0 ? 'Nothing here yet. Tap Add items to start.' : 'Nothing matches these filters.'}
        </div>
      ) : (
        <ClosetGrid
          back={here}
          tagNames={tagInfo.tags.map((t) => t.name)}
          tagsByItem={Object.fromEntries(ordered.map((i) => [i.id, tagInfo.byItem.get(i.id) ?? []]))}
          cards={ordered.map((i) => {
            const state = fitStateFor(i, fitFrom, fitTo);
            // All items / Fits someone: who it fits now, or whether it sits between children (see householdFit).
            const hf = many && view !== 'kid' ? householdFit(i, ctx.kids) : null;
            const raw = rowOf.get(i.id)!;
            const tag = raw.label_id ? labelById.get(raw.label_id)?.label : (raw.custom_tag ?? undefined);
            const fb = fbLabel(feedbackById.get(i.id));
            return {
              id: i.id,
              href: `/closet/${i.id}?back=${bk}`,
              content: (
                <>
                  <span className="relative mb-1 block">
                    {coverPath.has(i.id) && coverUrls.get(coverPath.get(i.id)!) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={coverUrls.get(coverPath.get(i.id)!)} alt="" loading="lazy" className={`aspect-[4/3] w-full rounded-lg ${coverPath.get(i.id)!.endsWith('.png') ? 'bg-line object-contain' : 'object-cover'}`} />
                    ) : (
                      <span className="flex aspect-[4/3] w-full items-center justify-center rounded-lg bg-line/60 text-muted">
                        <TypeIcon type={ctx.catById.get(i.categoryId)} size={56} />
                      </span>
                    )}
                    {i.quantity > 1 && <span className="absolute right-1.5 top-1.5 rounded-full bg-surface px-2 py-0.5 text-xs font-extrabold">×{i.quantity}</span>}
                    {!coverPath.has(i.id) && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-warn">{raw.needs_details ? 'Needs photos' : 'No photo'}</span>}
                  </span>
                  <span className="flex items-start justify-between gap-1.5">
                    <span className="font-bold leading-tight [overflow-wrap:anywhere]">{cardTitle(i.name, i.brand, ctx.catById.get(i.categoryId)?.name ?? 'Item')}</span>

                  </span>
                  <span className="text-xs text-muted">{tagFitText(tag, tagRangeOf(raw), { from: i.fitFrom, to: i.fitTo }, (o) => ctx.sizeByOrder.get(o)?.label)}</span>
                  <span className="mt-auto flex flex-wrap gap-1 pt-1">
                    {hf ? (
                      <Pill tone={hf.kind === 'fits' ? 'fits' : hf.kind === 'between' || hf.kind === 'ahead' ? 'notyet' : hf.kind === 'outgrown' ? 'outgrown' : 'unknown'}>
                        <span className="inline-flex items-center gap-1">
                          {{ fits: 'Fits', between: 'Between kids · next', ahead: 'Next for', outgrown: 'Outgrown by all', style: 'Nobody’s style', unknown: 'Size unknown' }[hf.kind]}
                          <span className={initialsCls}>{hf.kids.slice(0, 4).map((k) => <Initial key={k.id} letter={initialOf(k.name)} name={k.name} tone={ctx.toneOf.get(k.id) ?? 0} />)}</span>
                        </span>
                      </Pill>
                    ) : view === 'kid' && many ? null : <Pill tone={state}>{FIT_LABELS[state]}</Pill>}
                    {i.status !== 'active' && <Pill>{STATUSES.find(([v]) => v === i.status)?.[1]}</Pill>}
                    {fb && <Pill>{fb}</Pill>}
                  </span>
                </>
              ),
            };
          })}
        />
      )}
    </>
  );
}
