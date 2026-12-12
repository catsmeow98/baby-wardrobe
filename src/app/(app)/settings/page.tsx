import type { Metadata } from 'next';
import Link from 'next/link';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { PopupSheet } from '@/components/popup-sheet';
import { Crown, PremiumLock } from '@/components/premium';
import { PlanTable } from '@/components/plan-table';
import { DataDownload } from '@/components/data-download';
import { FREE_LIMITS, PLAN_TAGLINE, PRICE, canEditChild } from '@/lib/plan';
import { todayIso } from '@/lib/forecast-data';
import { safeNext } from '@/lib/auth/redirect';
import { btnCls, btnGhostCls, inputCls, labelCls } from '@/components/ui';
import { WEARS, sizeName } from '@/lib/db';
import { copySiblingGoals, createChild, deleteChild, updateChild } from '../children/actions';
import { searchPlaces, type Place } from '@/lib/weather';
import { activeItems, doneWith } from '@/lib/outgrown';
import { signOut } from '../../(auth)/actions';
import { CHILD_COLORS, Initial, Swatch } from '@/components/initial';
import { clearLocation, cleanupPhotos, deleteAccount, deleteTag, keepChild, markOutgrown, renameTag, saveLocation, savePhotoSettings } from './actions';
import { loadTags } from '@/lib/tags';
import { gapFor } from '@/lib/goal-gap-data';
import { GoalGapCard } from '@/components/goal-gap-card';

export const metadata: Metadata = { title: 'Account' };

const TITLES: Record<string, string> = { children: 'Children', photos: 'Photos', location: 'Location', tags: 'Tags', data: 'Your data', delete: 'Delete account' };
/** The Settings index: [address, label, one line on what is there]. */
const INDEX: readonly (readonly [string, string, string])[] = [
  ['/settings?s=plan', 'Plan', 'Free, trial or Premium'],
  ['/settings?s=children', 'Children', 'Names, birth dates, sizes and measurements'],
  ['/categories', 'Item types', 'The kinds of clothes, and how they are grouped'],
  ['/brands', 'Brands', 'Rename, merge or delete brands'],
  ['/settings?s=tags', 'Tags', 'Rename, merge or delete tags'],
  ['/settings?s=photos', 'Photos', 'Background removal for new photos'],
  ['/settings?s=location', 'Location', 'Your weather, for seasonal goals'],
  ['/settings?s=data', 'Your data', 'Download your closet and goals, clean up photos'],
  ['/settings?s=delete', 'Delete account', 'Remove everything for good'],
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ s?: string; error?: string; ok?: string; next?: string; outgrown?: string; place?: string; added?: string; add?: string; moved?: string; gap?: string }> }) {
  const { s: rawSection, error, ok, next, outgrown, place, added, add, moved, gap } = await searchParams;
  const SECTIONS = ['plan', 'children', 'photos', 'location', 'tags', 'data', 'delete'] as const;
  const section = (SECTIONS as readonly string[]).includes(rawSection ?? '') ? rawSection! : null;
  const show = (k: string) => section === k;
  const dest = safeNext(next, '');
  const ctx = await getContext();
  const bySize = new Map(ctx.sizes.map((s) => [s.id, s]));
  // Each child's latest height, for the children list.
  const latest = new Map<string, { on: string; inches: number }>();
  if (ctx.children.length) {
    const { data: ms } = await ctx.supabase.from('measurements').select('child_id, measured_on, length_in').in('child_id', ctx.children.map((c) => c.id)).order('measured_on', { ascending: false });
    for (const m of (ms ?? []) as { child_id: string; measured_on: string; length_in: number | string }[]) if (!latest.has(m.child_id)) latest.set(m.child_id, { on: m.measured_on, inches: Number(m.length_in) });
  }
  const niceDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

  let matches: Place[] = [];
  let searchError = '';
  if (place?.trim()) {
    try {
      matches = await searchPlaces(place);
      if (matches.length === 0) searchError = 'No places matched. Try a city name, like Boston or Boston, MA. Only cities of about 15,000 people or more are listed, so try a larger nearby town.';
    } catch {
      searchError = 'The place search is not available right now. Try again in a minute.';
    }
  }
  const tagInfo = await loadTags(ctx);
  const tagCount = new Map<string, number>();
  for (const ids of tagInfo.idsByItem.values()) for (const t of ids) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // After a size increase: active items whose fit range ends below the new current size.
  const grown = outgrown && z.string().uuid().safeParse(outgrown).success ? ctx.children.find((c) => c.id === outgrown) : undefined;
  const grownSize = grown?.current_size_id ? bySize.get(grown.current_size_id) : undefined;
  let tooSmall = 0;
  if (grown && grownSize) tooSmall = doneWith(ctx, grown.id, await activeItems(ctx)).length;

  // After copying a sibling's goals: sizes the new child will wear that those goals left empty.
  const gapKid = gap ? ctx.children.find((c) => c.id === gap) : undefined;
  const gapInfo = gapKid ? await gapFor(ctx, gapKid.id) : null;

  return (
    <>
      {section && <Link href="/settings" className="text-sm text-accent underline">← Settings</Link>}
      <div>
        <h1 className="font-display text-2xl font-bold">{section ? TITLES[section] : 'Settings'}</h1>
      </div>
      <FormMessage error={error} message={ok} />

      {!section && (
        <nav aria-label="Settings" className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
          {INDEX.map(([href, label, help]) => (
            <Link key={href} href={href} className="flex min-h-14 items-center justify-between gap-3 border-b border-line px-4 py-2.5 last:border-b-0 hover:bg-bg">
              <span className="flex flex-col"><b className={href.endsWith('delete') ? 'text-bad' : ''}>{label}</b><span className="text-sm text-muted">{help}</span></span>
              <span aria-hidden="true" className="text-muted">›</span>
            </Link>
          ))}
        </nav>
      )}

      {!section && <section id="setup" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
        <div>
          <h2 className="font-display text-lg font-bold">Setup guide</h2>
          <p className="text-sm text-muted">Location, children, a first measurement, goals and your closet, one question at a time. Run it again any time to change your answers.</p>
        </div>
        <Link className={btnGhostCls} href="/welcome">Retake setup survey</Link>
      </section>}

      {!section && (
        <form action={signOut} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
          <span className="text-sm text-muted">Signed in as {ctx.user.email}</span>
          <button className={btnGhostCls} type="submit">Sign out</button>
        </form>
      )}

      {(() => {
        // Just added a child: set up their goals now.
        const kid = added ? ctx.children.find((c) => c.id === added) : undefined;
        if (!kid) return null;
        const sibs = ctx.children.filter((c) => c.id !== kid.id);
        return (
          <section className="flex flex-col gap-3 rounded-xl border border-hi bg-hi/25 p-4">
            <h2 className="font-display text-lg font-bold">{kid.name} is added. Set up their goals?</h2>
            <p className="text-sm text-muted">Goals say how many of each item {kid.name} should have in each size. They drive the shopping list.</p>
            <div className="flex flex-wrap gap-2">
              <Link className={btnCls} href={`/survey/start?child=${kid.id}`}>Take the goal survey</Link>
              {/* A sibling who took the survey: their answers, on this child's own months and sizes (sizes they never had start
                  typical). Otherwise their goals as they are, then any sizes left empty are offered below. */}
              {sibs.map((c) => c.survey_answers ? (
                <Link key={c.id} className={btnGhostCls} href={`/survey/start?child=${kid.id}&copy=${c.id}&back=${encodeURIComponent('/settings?s=children')}`}>Copy {c.name}&apos;s goals</Link>
              ) : (
                <form key={c.id} action={copySiblingGoals}>
                  <input type="hidden" name="from" value={c.id} />
                  <input type="hidden" name="to" value={kid.id} />
                  <button className={btnGhostCls} type="submit">Copy {c.name}&apos;s goals</button>
                </form>
              ))}
              <Link className="flex items-center px-2 text-sm text-accent underline" href="/settings?s=children">Later</Link>
            </div>
          </section>
        );
      })()}

      {gapKid && gapInfo && <GoalGapCard kids={[{ id: gapKid.id, name: gapKid.name }]} gap={gapInfo.gap} smallest={gapInfo.smallest} back={`/settings?s=children&gap=${gapKid.id}`} />}

      {(!section || show('children')) && grown && grownSize && tooSmall > 0 && (
        <section role="status" className="flex flex-col gap-3 rounded-xl border border-accent bg-accent-soft p-4">
          <h2 className="font-display text-lg font-bold">{grown.name} moved up to {sizeName(grownSize)}</h2>
          <p className="text-sm">
            {tooSmall} active item{tooSmall === 1 ? '' : 's'} only fit{tooSmall === 1 ? 's' : ''} smaller sizes. Tidy {tooSmall === 1 ? 'it' : 'them'} now, or leave {tooSmall === 1 ? 'it' : 'them'} as is. You can change any item later.
          </p>
          <div className="flex flex-wrap gap-2">
            {(['outgrown', 'stored'] as const).map((mode) => (
              <form key={mode} action={markOutgrown}>
                <input type="hidden" name="childId" value={grown.id} />
                <input type="hidden" name="mode" value={mode} />
                <button className={mode === 'outgrown' ? btnCls : btnGhostCls} type="submit">{mode === 'outgrown' ? 'Mark as outgrown' : 'Move to stored'}</button>
              </form>
            ))}
            <a className={btnGhostCls} href="/settings?s=children">Leave as is</a>
          </div>
        </section>
      )}

      {show('plan') && <section id="plan" className="flex scroll-mt-4 flex-col gap-3">
        <h2 className="font-display text-lg font-bold">Plan</h2>
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
          <p className="flex items-center gap-2 text-lg font-bold">
            {ctx.plan.tier === 'free' ? 'Free' : ctx.plan.tier === 'trial' ? 'Premium trial' : 'Premium'}
            {ctx.plan.tier !== 'free' && <Crown />}
          </p>
          <p className="text-sm text-muted">
            {ctx.plan.tier === 'trial' ? `${ctx.plan.trialDaysLeft} day${ctx.plan.trialDaysLeft === 1 ? '' : 's'} left. After that, the free plan: one child and ${FREE_LIMITS.items} closet items. Nothing is deleted.`
              : ctx.plan.tier === 'free' ? `${PLAN_TAGLINE.free}, with up to ${FREE_LIMITS.items} closet pieces.`
              : 'Everything is on.'}
          </p>
          {ctx.plan.tier !== 'premium' && (
            <div className="flex flex-col gap-1.5 border-t border-line pt-3">
              <PlanTable prices={false} />
            </div>
          )}
          {ctx.plan.tier !== 'premium' && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-line p-3"><b className="text-lg">${PRICE.month}</b><span className="text-sm text-muted"> a month</span></div>
                <div className="rounded-xl border-2 border-accent p-3"><b className="text-lg">${PRICE.year}</b><span className="text-sm text-muted"> a year</span><span className="block text-xs text-accent">Two months free</span></div>
              </div>
              <p className="text-sm text-muted">Paying online opens soon. Until then, your trial and everything you add are kept.</p>
            </div>
          )}
        </div>
        {!ctx.plan.premium && ctx.children.length > 1 && (
          // Several children from Premium: the person picks which one stays editable.
          <form action={keepChild} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
            <b>Child you can keep editing</b>
            <span className="text-sm text-muted">The free plan edits one child. The others stay, and you can still see them.</span>
            <div className="flex flex-wrap gap-2">
              {ctx.children.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
                  <input type="radio" name="childId" value={c.id} defaultChecked={canEditChild(ctx.plan, ctx.children.map((x) => x.id), c.id)} className="accent-accent" />{c.name}
                </label>
              ))}
            </div>
            <div><button className={btnGhostCls} type="submit">Save</button></div>
          </form>
        )}
      </section>}

      {show('children') && <section id="children" className="flex scroll-mt-4 flex-col gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Children</h2>
          <p className="text-sm text-muted">Each child has their own closet, goals, and shopping list.</p>
        </div>
        {ctx.sizes.length === 0 && (
          <p role="alert" className="rounded-lg bg-warn-soft p-3 text-sm text-warn">
            The size list is empty, so sizes cannot be chosen. In Supabase, run the file 20260101000002_seed_defaults.sql once.
          </p>
        )}

        {ctx.children.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {ctx.children.map((c) => {
              const size = c.current_size_id ? bySize.get(c.current_size_id) : undefined;
              const sizeTo = c.current_size_to_id ? bySize.get(c.current_size_to_id) : undefined;
              return (
                <li key={c.id} className="relative flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
                  <p className="flex items-center gap-2 pr-16 font-bold"><Initial letter={c.name.charAt(0).toUpperCase()} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />{c.name}</p>
                  {(() => {
                    const m = latest.get(c.id);
                    const rows: [string, string][] = [
                      ['Size', size ? (sizeTo && sizeTo.id !== size.id ? `${sizeName(size)} to ${sizeName(sizeTo)}` : sizeName(size)) : 'Not set'],
                      ...(c.birth_date ? [['Born', niceDate(c.birth_date)] as [string, string]] : c.due_date ? [['Due', niceDate(c.due_date)] as [string, string]] : []),
                      ...(m ? [['Height', `${Math.round(m.inches * 4) / 4} in · ${niceDate(m.on)}`] as [string, string]] : []),
                      ...(c.wears && c.wears !== 'any' ? [['Wears', `${c.wears === 'girl' ? 'Girl’s' : 'Boy’s'} and neutral`] as [string, string]] : []),
                    ];
                    return (
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                        {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}
                      </dl>
                    );
                  })()}
                  <details className="group text-sm">
                    <summary className={`${btnGhostCls} absolute right-3 top-3 cursor-pointer list-none`}>Edit</summary>
                    <form action={updateChild} className="mt-2 flex flex-col gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <label className={labelCls}>Name<input className={inputCls} name="name" defaultValue={c.name} maxLength={80} required /></label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className={labelCls}>Current size
                          <select className={inputCls} name="currentSizeId" defaultValue={c.current_size_id ?? ''}>
                            <option value="">Not set</option>
                            {ctx.sizes.map((s) => <option key={s.id} value={s.id}>{sizeName(s)}</option>)}
                          </select>
                        </label>
                        <label className={labelCls}>Up to (optional)
                          <select className={inputCls} name="currentSizeToId" defaultValue={c.current_size_to_id ?? ''}>
                            <option value="">Just this size</option>
                            {ctx.sizes.map((s) => <option key={s.id} value={s.id}>{sizeName(s)}</option>)}
                          </select>
                        </label>
                      </div>
                      <p className="-mt-1 text-xs text-muted">Between sizes? Set &quot;Up to&quot;: clothes in any size from the first to the second count as fitting now.</p>
                      <div className="grid grid-cols-2 gap-2">
                        <label className={labelCls}>Birth date<input className={inputCls} type="date" name="birthDate" defaultValue={c.birth_date ?? ''} /></label>
                        <label className={labelCls}>Due date (not born yet)<input className={inputCls} type="date" name="dueDate" defaultValue={c.due_date ?? ''} /></label>
                      </div>
<fieldset className="flex flex-col gap-1.5"><legend className="text-sm font-medium">Color</legend>
                        <div className="flex flex-wrap gap-1.5">
                          {CHILD_COLORS.map(([v, l]) => (
                            <label key={v} title={l} className="flex size-9 cursor-pointer items-center justify-center rounded-full border-2 border-transparent has-[:checked]:border-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                              <input type="radio" name="color" value={v} aria-label={l} defaultChecked={(ctx.toneOf.get(c.id) ?? 'sage') === v} className="sr-only" /><Swatch tone={v} />
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <label className={labelCls}>Wears
                        <select className={inputCls} name="wears" defaultValue={c.wears ?? 'any'}>{WEARS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                        <span className="text-xs">Clothes count toward goals for any child who can wear them.</span>
                      </label>
                      <label className={labelCls}>Growth reference (for forecasts)
                        <select className={inputCls} name="growthReference" defaultValue={c.growth_reference ?? ''}>
                          <option value="">Not set</option><option value="girls">Girls</option><option value="boys">Boys</option>
                        </select>
                      </label>
                      <div><button className={btnCls} type="submit">Save changes</button></div>
                    </form>
                    <form action={deleteChild} className="mt-4 flex flex-col gap-2 border-t border-line pt-3">
                      <input type="hidden" name="id" value={c.id} />
                      <p className="max-w-xs text-muted">This deletes {c.name}&apos;s goals and measurements. Clothes and orders stay in your closet. It cannot be undone.</p>
                      <button className="rounded-lg bg-bad-soft px-3 py-1.5 font-bold text-bad" type="submit">Delete {c.name}</button>
                    </form>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-muted">No children yet. Add your first one.</p>
        )}

        {/* Adding a child opens over the page: the essentials first, the rest under More details. */}
        <div>
          {!ctx.plan.premium && ctx.children.length >= FREE_LIMITS.children ? (
            <PremiumLock title="Add a child" what="Add brothers and sisters to one shared closet. Kids in the same size at the same time can share a shopping list, and outgrown clothes count toward a younger child."
              className={`${btnGhostCls} inline-flex items-center gap-1.5`}>+ Add a child <Crown /></PremiumLock>
          ) : (
          <PopupSheet label="Add a child" button="+ Add a child" buttonClass={btnCls} defaultOpen={Boolean(dest) || add === '1' || ctx.children.length === 0}>
            <form action={createChild} className="flex flex-col gap-4">
              <input type="hidden" name="next" value={dest} />
              {dest && <p className="text-sm text-muted">After you add them, you will go straight back to your suggestions.</p>}
              {error && add === '1' && <p role="alert" className="text-sm text-bad">{error}</p>}
              <label className={labelCls}>
                Name
                <input className={inputCls} name="name" maxLength={80} required />
              </label>
              <label className={labelCls}>
                Current size
                <select className={inputCls} name="currentSizeId" defaultValue="">
                  <option value="">Not set</option>
                  {ctx.sizes.map((s) => <option key={s.id} value={s.id}>{sizeName(s)}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className={labelCls}>
                  Birth date
                  <input className={inputCls} type="date" name="birthDate" />
                </label>
                <label className={labelCls}>
                  or due date
                  <input className={inputCls} type="date" name="dueDate" />
                </label>
              </div>
              <span className="-mt-2 text-xs text-muted">Birth date plans when sizes come. Due date is for a baby on the way.</span>
              <label className={labelCls}>
                Wears
                <select className={inputCls} name="wears" defaultValue="any">{WEARS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                <span className="text-xs">Which clothes count for them in the shared closet.</span>
              </label>
              <div className="flex flex-col gap-4">
                  <fieldset className="flex flex-col gap-1.5"><legend className="text-sm font-medium">Color</legend>
                    <div className="flex flex-wrap gap-1.5">
                      {CHILD_COLORS.map(([v, l]) => (
                        <label key={v} title={l} className="flex size-9 cursor-pointer items-center justify-center rounded-full border-2 border-transparent has-[:checked]:border-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                          <input type="radio" name="color" value={v} aria-label={l} defaultChecked={v === CHILD_COLORS[ctx.children.length % CHILD_COLORS.length][0]} className="sr-only" /><Swatch tone={v} />
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset className="flex flex-col gap-2">
                    <legend className="text-sm font-medium">Latest length</legend>
                    <div className="grid grid-cols-2 gap-3">
                      <label className={labelCls}>Inches
                        <input className={inputCls} type="number" name="length" min={10} max={60} step={0.25} inputMode="decimal" placeholder="e.g. 24.5" />
                      </label>
                      <label className={labelCls}>Measured on
                        <input className={inputCls} type="date" name="measuredOn" defaultValue={todayIso()} max={todayIso()} />
                      </label>
                    </div>
                    <span className="text-xs text-muted">Starts their size forecast.</span>
                  </fieldset>
                  <label className={labelCls}>
                    Growth chart
                    <select className={inputCls} name="growthReference" defaultValue="">
                      <option value="">Match Wears (girls or boys)</option><option value="girls">Girls</option><option value="boys">Boys</option>
                    </select>
                    <span className="text-xs">Which published growth curve the forecast compares against.</span>
                  </label>
              </div>
              <div><button className={btnCls} type="submit">Add child</button></div>
            </form>
          </PopupSheet>
          )}
        </div>
      </section>}

      {show('photos') && <section id="photos" className="flex scroll-mt-4 flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-lg font-bold">Photos</h2>
        <form action={savePhotoSettings} className="flex flex-col gap-2">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="removeBackground" defaultChecked={ctx.settings.removeBackground} className="mt-1" />
            <span>
              Remove the background from new photos
              <span className="block text-muted">Done on your device when you add a photo, so the item stands out. In the Android app this uses Android&apos;s built-in cutout, with nothing to download. In a browser, the first photo downloads about 200 MB of tools, once (best on Wi-Fi). You can still go back to the original while editing a photo.</span>
            </span>
          </label>
          <div><button className={btnGhostCls} type="submit">Save</button></div>
        </form>
      </section>}

      {show('location') && <section id="location" className="flex scroll-mt-4 flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-lg font-bold">Location</h2>
        {/* The review after a move is Premium (with the cold-weather swaps). */}
        {moved === '1' && ctx.plan.premium && ctx.children.length > 0 && ctx.settings.placeName && (() => {
          // Each child's survey opens on seasonal clothes, suggested again for the new weather; saving goes to the next child.
          const start = (i: number): string => {
            const next = i + 1 < ctx.children.length ? start(i + 1) : '/settings?s=location';
            return `/survey/start?child=${ctx.children[i].id}&reseason=1&back=${encodeURIComponent(next)}`;
          };
          return (
            <PopupSheet label="Update seasonal clothes?" button="Update seasonal clothes" buttonClass={btnGhostCls} defaultOpen>
              <p className="text-sm">The weather in {ctx.settings.placeName} changes which months are cold or warm, so seasonal clothes and cold-weather swaps may change. The swaps update on their own. Review each child&apos;s seasonal clothes, suggested again for the new weather:</p>
              <ol className="flex flex-col gap-1 text-sm">
                {ctx.children.map((c, i) => <li key={c.id} className="flex items-center gap-2"><span className="text-muted">{i + 1}.</span><Initial letter={c.name.slice(0, 1).toUpperCase()} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />{c.name}</li>)}
              </ol>
              <p className="text-xs text-muted">Each one ends on its suggested goals; saving them moves on to the next child.</p>
              <Link className={`${btnCls} justify-center`} href={start(0)}>Start with {ctx.children[0].name}</Link>
            </PopupSheet>
          );
        })()}
        <p className="text-sm text-muted">Used to tell cold, cool, mild and warm months apart when the survey plans outerwear and seasonal clothing. Only the place name, a rounded location and twelve labels are saved. One location for the whole account.</p>
        {ctx.settings.placeName && ctx.settings.monthClasses ? (
          <div className="flex flex-col gap-2">
            <p className="font-bold">{ctx.settings.placeName}</p>
            <ul className="flex flex-wrap gap-1.5" aria-label="How each month feels">
              {ctx.settings.monthClasses.map((c, i) => <li key={MONTH_SHORT[i]} className="rounded-md bg-line px-2 py-0.5 text-xs">{MONTH_SHORT[i]} · {c}</li>)}
            </ul>
            <form action={clearLocation}><button className={btnGhostCls} type="submit">Remove location</button></form>
          </div>
        ) : (
          <p className="text-sm">No location set. The survey asks about hot summers and cold winters instead.</p>
        )}
        <form method="get" action="/settings" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="s" value="location" />
          <label className={labelCls}>City
            <input className={inputCls} type="search" name="place" defaultValue={place ?? ''} maxLength={80} placeholder="Boston, or Boston, MA" />
          </label>
          <button className={btnGhostCls} type="submit">Search</button>
        </form>
        {searchError && <p role="status" className="text-sm text-muted">{searchError}</p>}
        {matches.length > 0 && (
          <ul className="flex flex-col gap-2">
            {matches.map((m) => (
              <li key={`${m.latitude},${m.longitude}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-2">
                <span className="text-sm">{m.label}</span>
                <form action={saveLocation}>
                  <input type="hidden" name="label" value={m.label} />
                  <input type="hidden" name="latitude" value={m.latitude} />
                  <input type="hidden" name="longitude" value={m.longitude} />
                  <button className={btnCls} type="submit">Use this place</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted">Places from <a className="underline" href="https://www.geonames.org/" rel="noreferrer">GeoNames</a> (CC BY 4.0). Past weather from <a className="underline" href="https://power.larc.nasa.gov/" rel="noreferrer">NASA POWER</a> (CC BY 4.0). Neither endorses this app.</p>
      </section>}

      {show('tags') && <section id="tags" className="flex scroll-mt-4 flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-lg font-bold">Tags</h2>
        <p className="text-sm text-muted">Shared by all your children. Renaming one to an existing tag merges them.</p>
        {tagInfo.tags.length === 0 ? (
          <p className="text-sm text-muted">No tags yet. Add them when you add or edit an item.</p>
        ) : (
          <ul>
            {tagInfo.tags.map((t) => {
              const n = tagCount.get(t.id) ?? 0;
              return (
                <li key={t.id} className="flex items-center gap-2 border-t border-line py-2 first:border-t-0">
                  <form action={renameTag} className="flex min-w-0 flex-1 items-center gap-2">
                    <input type="hidden" name="id" value={t.id} />
                    <input className={`${inputCls} h-9 min-w-0 flex-1 py-1`} name="name" defaultValue={t.name} maxLength={30} required aria-label={`Rename ${t.name}`} />
                    <span className="shrink-0 text-xs tabular-nums text-muted">{n} item{n === 1 ? '' : 's'}</span>
                    <button className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line text-accent" type="submit" aria-label={`Save ${t.name}`} title="Save name">✓</button>
                  </form>
                  <details className="relative shrink-0">
                    <summary className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full border border-line text-bad [&::-webkit-details-marker]:hidden" aria-label={`Delete ${t.name}`} title="Delete">×</summary>
                    <form action={deleteTag} className="absolute right-0 z-10 mt-1 flex w-56 flex-col gap-2 rounded-xl border border-line bg-surface p-3 text-sm shadow-lg">
                      <input type="hidden" name="id" value={t.id} />
                      <span className="text-muted">Take it off {n} item{n === 1 ? '' : 's'}? The items stay.</span>
                      <button className="rounded-lg bg-bad-soft px-3 py-1.5 font-bold text-bad" type="submit">Delete tag</button>
                    </form>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>}

      {show('data') && <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-lg font-bold">Your data</h2>
        <p className="text-sm text-muted">Download everything as spreadsheet files, for every child.</p>
        <div className="flex flex-wrap gap-2">
          <DataDownload className={btnGhostCls} href="/export/closet" filename="one-size-ahead-closet.csv" label="Download closet (CSV)" />
          <DataDownload className={btnGhostCls} href="/export/goals" filename="one-size-ahead-goals.csv" label="Download goals (CSV)" />
        </div>
        <form action={cleanupPhotos} className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
          <button className={btnGhostCls} type="submit">Clean up unused photos</button>
          <span className="text-sm text-muted">Removes photo files that no item uses, such as ones left by an upload that failed.</span>
        </form>
      </section>}

      {show('delete') && <section className="flex flex-col gap-3 rounded-xl border border-bad p-4">
        <h2 className="font-display text-lg font-bold text-bad">Delete account</h2>
        <p className="text-sm">
          This permanently deletes your account and everything in it: every child, closet item, photo, goal, shopping entry, measurement and brand.
          It cannot be undone and we cannot recover it afterward.
        </p>
        <form action={deleteAccount} className="flex flex-col gap-3">
          <label className={labelCls}>
            Type DELETE to confirm
            <input className={`${inputCls} max-w-xs`} name="confirm" autoComplete="off" autoCapitalize="characters" required />
          </label>
          <div><button className="rounded-lg bg-bad px-4 py-2 font-bold text-white" type="submit">Delete my account</button></div>
        </form>
      </section>}
    </>
  );
}
