import type { Metadata } from 'next';
import Link from 'next/link';
import { z } from 'zod';
import { getContext } from '@/lib/context';
import { FormMessage } from '@/components/form-message';
import { PopupSheet } from '@/components/popup-sheet';
import { Crown, PremiumLock } from '@/components/premium';
import { PlanTable } from '@/components/plan-table';
import { DataDownload } from '@/components/data-download';
import { FREE_LIMITS, PRICE, canEditChild } from '@/lib/plan';
import { KeepChildForm } from '@/components/keep-child';
import { todayIso } from '@/lib/forecast-data';
import { safeNext } from '@/lib/auth/redirect';
import { btnCls, btnGhostCls, inputCls, labelCls } from '@/components/ui';
import { sizeName } from '@/lib/db';
import { copySiblingGoals, createChild, deleteChild, updateChild } from '../children/actions';
import { searchPlaces, type Place } from '@/lib/weather';
import { signOut } from '../../(auth)/actions';
import { CHILD_COLORS, Initial } from '@/components/initial';
import { clearLocation, cleanupPhotos, deleteAccount, deleteTag, renameTag, saveLocation, savePhotoSettings } from './actions';
import { loadTags } from '@/lib/tags';
import { ChildFields } from '@/components/child-fields';
import { gapFor } from '@/lib/goal-gap-data';
import { GoalGapCard } from '@/components/goal-gap-card';
import { inApp } from '@/lib/in-app';
import { stripeConfigured } from '@/lib/stripe';
import { openBillingPortal, startCheckout } from './billing-actions';

export const metadata: Metadata = { title: 'Account' };

const TITLES: Record<string, string> = { plan: 'Plan', children: 'Children', photos: 'Photos', location: 'Location', tags: 'Tags', data: 'Your data', delete: 'Delete account' };
/** Small line icons for the Settings menu (stroke, text-colored). */
const ICON: Record<string, string> = {
  plan: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  children: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 20a6 6 0 0 1 12 0M14 20a4 4 0 0 1 7 0',
  types: 'M8 3l-5 3 2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z',
  brands: 'M3 12V3h9l9 9-9 9zM8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  tags: 'M3 12V3h9l9 9-9 9zM8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  photos: 'M4 7h4l2-2h4l2 2h4v12H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  location: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  setup: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6',
  data: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ s?: string; error?: string; ok?: string; next?: string; outgrown?: string; place?: string; added?: string; add?: string; moved?: string; gap?: string; paid?: string; billing?: string }> }) {
  const { s: rawSection, error, ok, next, outgrown, place, added, add, moved, gap, paid, billing } = await searchParams;
  const SECTIONS = ['plan', 'children', 'photos', 'location', 'tags', 'data', 'delete'] as const;
  const section = (SECTIONS as readonly string[]).includes(rawSection ?? '') ? rawSection! : null;
  const show = (k: string) => section === k;
  const dest = safeNext(next, '');
  const ctx = await getContext();
  // The child whose goals stay editable on the free plan.
  const keptId = ctx.allChildren.find((c) => canEditChild(ctx.plan, ctx.allChildren.map((x) => x.id), c.id))?.id ?? '';
  const bySize = new Map(ctx.sizes.map((s) => [s.id, s]));
  // Each child's latest height, for the children list.
  const latest = new Map<string, { on: string; inches: number }>();
  if (ctx.allChildren.length) {
    const { data: ms } = await ctx.supabase.from('measurements').select('child_id, measured_on, length_in').in('child_id', ctx.allChildren.map((c) => c.id)).order('measured_on', { ascending: false });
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

  // After copying a sibling's goals: sizes the new child will wear that those goals left empty.
  const gapKid = gap ? ctx.allChildren.find((c) => c.id === gap) : undefined;
  const gapInfo = gapKid ? await gapFor(ctx, gapKid.id) : null;

  return (
    <>
      {section && <Link href="/settings" className="text-sm text-accent underline">← Settings</Link>}
      <div>
        <h1 className="font-display text-2xl font-bold">{section ? TITLES[section] : 'Settings'}</h1>
      </div>
      <FormMessage error={error} message={ok} />

      {!section && await (async () => {
        // One row per section, in groups, each with a short status; the details live on each section's own page.
        const [{ count: brandN }, { count: tagN }, { data: planRow }] = await Promise.all([
          ctx.supabase.from('brands').select('id', { count: 'exact', head: true }),
          ctx.supabase.from('tags').select('id', { count: 'exact', head: true }),
          ctx.supabase.from('account_plans').select('paid_until').eq('user_id', ctx.user.id).maybeSingle(),
        ]);
        const renews = planRow?.paid_until ? ` · renews ${new Date(planRow.paid_until as string).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${'\u2019'}${String(new Date(planRow.paid_until as string).getUTCFullYear()).slice(2)}` : '';
        const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
        const groups: [string, [string, string, string, string][]][] = [
          ['Family', [
            ['/settings?s=plan', 'Plan', ctx.plan.tier === 'premium' ? `Premium${renews}` : ctx.plan.tier === 'trial' ? `Premium trial · ${plural(ctx.plan.trialDaysLeft ?? 0, 'day')} left` : 'Free', 'plan'],
            ['/settings?s=children', 'Children', ctx.allChildren.length ? ctx.allChildren.map((c) => c.name).join(', ') : 'Add your first child', 'children'],
          ]],
          ['Closet', [
            ['/categories', 'Item types', plural(ctx.categories.length, 'type'), 'types'],
            ['/brands', 'Brands', plural(brandN ?? 0, 'brand'), 'brands'],
            ['/settings?s=tags', 'Tags', plural(tagN ?? 0, 'tag'), 'tags'],
            ['/settings?s=photos', 'Photos', ctx.settings.removeBackground ? 'Background removal on' : 'Background removal off', 'photos'],
          ]],
          ['Goals', [
            ['/settings?s=location', 'Location', ctx.settings.placeName ?? 'Not set', 'location'],
            ['/welcome', 'Setup guide', 'Retake the setup survey', 'setup'],
          ]],
          ['Account', [
            ['/settings?s=data', 'Your data', 'Download closet and goals', 'data'],
            ['/settings?s=delete', 'Delete account', 'Remove everything', 'delete'],
          ]],
        ];
        return (
          <>
            {groups.map(([title, rows]) => (
              <section key={title} aria-labelledby={`set-${title}`} className="flex flex-col gap-1.5">
                <h2 id={`set-${title}`} className="px-1 text-xs font-bold uppercase tracking-wider text-muted">{title}</h2>
                <nav className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface px-4">
                  {rows.map(([href, label, status, icon]) => {
                    const bad = icon === 'delete';
                    return (
                      <Link key={href} href={href} className="flex min-h-14 items-center gap-3 border-t border-line py-2 first:border-t-0">
                        <span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${bad ? 'bg-bad/10 text-bad' : 'bg-accent-soft text-accent'}`}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICON[icon]} /></svg>
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col"><b className={`text-sm ${bad ? 'text-bad' : ''}`}>{label}</b><span className="truncate text-xs text-muted">{status}</span></span>
                        <span aria-hidden="true" className="text-2xl font-light leading-none text-muted">›</span>
                      </Link>
                    );
                  })}
                </nav>
              </section>
            ))}
            <form action={signOut} className="flex flex-col items-center gap-0.5 py-2">
              <button className="min-h-11 text-sm font-bold text-muted underline" type="submit">Sign out</button>
              <span className="text-xs text-muted">{ctx.user.email}</span>
            </form>
          </>
        );
      })()}

      {(() => {
        // Just added a child: set up their goals now.
        const kid = added ? ctx.allChildren.find((c) => c.id === added) : undefined;
        if (!kid) return null;
        const sibs = ctx.allChildren.filter((c) => c.id !== kid.id);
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


      {show('plan') && await (async () => {
        const { data: billingRow } = await ctx.supabase.from('account_plans').select('paid_until, stripe_subscription_id').eq('user_id', ctx.user.id).maybeSingle();
        const app = await inApp();
        const canPay = stripeConfigured();
        const subscribed = ctx.plan.tier === 'premium' && Boolean(billingRow?.stripe_subscription_id);
        const renewsOn = billingRow?.paid_until ? new Date(billingRow.paid_until as string).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null;
        return <section id="plan" className="flex scroll-mt-4 flex-col gap-3">
        {/* What you have, at a glance. */}
        <div className="flex flex-col gap-1 rounded-2xl bg-accent p-5 text-accent-ink">
          <span className="text-xs font-bold uppercase tracking-wider opacity-85">Your plan</span>
          <b className="flex items-center gap-2 font-display text-3xl">{ctx.plan.tier === 'free' ? 'Free' : ctx.plan.tier === 'trial' ? 'Premium trial' : 'Premium'}</b>
          <span className="text-sm opacity-90">
            {ctx.plan.tier === 'trial' ? `${ctx.plan.trialDaysLeft} day${ctx.plan.trialDaysLeft === 1 ? '' : 's'} left · then Free, nothing deleted`
              : ctx.plan.tier === 'free' ? `1 child · up to ${FREE_LIMITS.items} closet pieces`
              : subscribed && renewsOn ? `Renews ${renewsOn}` : 'Everything is on'}
          </span>
        </div>
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
          <PlanTable prices={false} compact />
          {ctx.plan.tier !== 'premium' && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-line p-3"><b className="text-lg">${PRICE.month}</b><span className="text-sm text-muted"> a month</span></div>
                <div className="rounded-xl border-2 border-accent p-3"><b className="text-lg">${PRICE.year}</b><span className="text-sm text-muted"> a year</span><span className="block text-xs text-accent">Two months free</span></div>
              </div>
              {!canPay ? <p className="text-sm text-muted">Paying online opens soon. Until then, your trial and everything you add are kept.</p>
                : app ? <p className="text-sm text-muted">Subscribing isn’t available in the app yet. Sign in on the website to subscribe; Premium then turns on here too.</p>
                : (
                  <>
                    <form action={startCheckout} className="grid grid-cols-2 gap-2">
                      <button name="period" value="month" className={btnGhostCls}>Subscribe monthly</button>
                      <button name="period" value="year" className={btnCls}>Subscribe yearly</button>
                    </form>
                    <p className="text-xs text-muted">
                      You’ll see the price and confirm on Stripe’s secure checkout; nothing is charged before that.
                      {ctx.plan.tier === 'trial' && (ctx.plan.trialDaysLeft ?? 0) >= 2 ? ' Your trial days carry over, so the first charge comes when the trial ends.' : ''}
                      {' '}It renews each month or year until you cancel, which you can do anytime here.
                    </p>
                  </>
                )}
            </div>
          )}
          {paid && ctx.plan.tier !== 'premium' && <p role="status" className="rounded-lg bg-accent-soft p-3 text-sm text-accent">Thanks! Premium turns on as soon as Stripe confirms, usually within a minute. Refresh to check.</p>}
          {billing === 'error' && <p role="alert" className="rounded-lg bg-warn-soft p-3 text-sm text-warn">We couldn’t reach the payment page. Nothing was charged. Try again in a moment.</p>}
          {subscribed && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              {app ? <p className="text-sm text-muted">To change or cancel your subscription, sign in on the website.</p>
                : canPay && <form action={openBillingPortal}><button className={btnGhostCls}>Manage subscription</button></form>}
            </div>
          )}
        </div>
        {!ctx.plan.premium && ctx.allChildren.length > 1 && (
          // Several children from Premium: the person picks which one stays editable.
          <KeepChildForm kids={ctx.allChildren} keptId={keptId} back="plan" />
        )}
      </section>;
      })()}

      {show('children') && <section id="children" className="flex scroll-mt-4 flex-col gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Children</h2>
          <p className="text-sm text-muted">Each child has their own closet, goals, and shopping list.</p>
        </div>
        {!ctx.plan.premium && ctx.allChildren.length > 1 && <KeepChildForm kids={ctx.allChildren} keptId={keptId} back="children" />}
        {ctx.sizes.length === 0 && (
          <p role="alert" className="rounded-lg bg-warn-soft p-3 text-sm text-warn">
            The size list is empty, so sizes cannot be chosen. In Supabase, run the file 20260101000002_seed_defaults.sql once.
          </p>
        )}

        {ctx.allChildren.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {ctx.allChildren.map((c) => {
              const size = c.current_size_id ? bySize.get(c.current_size_id) : undefined;
              const sizeTo = c.current_size_to_id ? bySize.get(c.current_size_to_id) : undefined;
              return (
                <li key={c.id} className="relative flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
                  <p className="flex items-center gap-2 pr-16 font-bold"><Initial letter={c.name.charAt(0).toUpperCase()} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />{c.name}
                    {!ctx.children.some((x) => x.id === c.id) && <span className="flex items-center gap-1 rounded-full bg-line px-2 py-0.5 text-xs font-normal text-muted">Hidden on the free plan <Crown /></span>}</p>
                  {(() => {
                    const m = latest.get(c.id);
                    const rows: [string, string][] = [
                      ['Size', size ? (sizeTo && sizeTo.id !== size.id ? `${sizeName(size)} to ${sizeName(sizeTo)}` : sizeName(size)) : 'Not set'],
                      ...(c.birth_date ? [['Born', niceDate(c.birth_date)] as [string, string]] : c.due_date ? [['Due', niceDate(c.due_date)] as [string, string]] : []),
                      ...(m ? [['Height', `${Math.round(m.inches * 4) / 4} in · ${niceDate(m.on)}`] as [string, string]] : []),
                      ...(c.wears && c.wears !== 'any' ? [['Clothes', `${c.wears === 'girl' ? 'Girl’s' : 'Boy’s'} and neutral`] as [string, string]] : []),
                    ];
                    return (
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                        {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}
                      </dl>
                    );
                  })()}
                  <span className="absolute right-3 top-3">
                  <PopupSheet label={`Edit ${c.name}`} button="Edit" buttonClass={btnGhostCls}>
                    <form action={updateChild} className="flex flex-col gap-4">
                      <input type="hidden" name="id" value={c.id} />
                      <ChildFields sizes={ctx.sizes.map((z) => ({ id: z.id, name: sizeName(z) }))} defaultColor={ctx.toneOf.get(c.id) ?? 'sage'} today={todayIso()}
                        initial={{ name: c.name, birthDate: c.birth_date ?? '', dueDate: c.due_date ?? '', gender: c.growth_reference === 'girls' ? 'girl' : c.growth_reference === 'boys' ? 'boy' : '', wears: c.wears ?? 'any', sizeId: c.current_size_id ?? '', sizeToId: c.current_size_to_id ?? '' }} />
                      <div className="sticky bottom-[calc(-2rem-var(--safe-bottom))] -mx-4 border-t border-line bg-bg px-4 pb-[calc(0.75rem)] pt-3"><button className={`${btnCls} w-full justify-center`} type="submit">Save changes</button></div>
                    </form>
                    <form action={deleteChild} className="flex flex-col gap-2 border-t border-line pt-3 text-sm">
                      <input type="hidden" name="id" value={c.id} />
                      <p className="max-w-xs text-muted">This deletes {c.name}&apos;s goals and measurements. Clothes and orders stay in your closet. It cannot be undone.</p>
                      <button className="rounded-lg bg-bad-soft px-3 py-1.5 font-bold text-bad" type="submit">Delete {c.name}</button>
                    </form>
                  </PopupSheet>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-muted">No children yet. Add your first one.</p>
        )}

        {/* Adding a child opens over the page: the essentials first, the rest under More details. */}
        <div>
          {!ctx.plan.premium && ctx.allChildren.length >= FREE_LIMITS.children ? (
            <PremiumLock title="Add a child" what="Add brothers and sisters to one shared closet. Kids in the same size at the same time can share a shopping list, and outgrown clothes count toward a younger child."
              className={`${btnGhostCls} inline-flex items-center gap-1.5`}>+ Add a child <Crown /></PremiumLock>
          ) : (
          <PopupSheet label="Add a child" button="+ Add a child" buttonClass={btnCls} defaultOpen={Boolean(dest) || add === '1' || ctx.allChildren.length === 0}>
            <form action={createChild} className="flex flex-col gap-4">
              <input type="hidden" name="next" value={dest} />
              {dest && <p className="text-sm text-muted">After you add them, you will go straight back to your suggestions.</p>}
              {error && add === '1' && <p role="alert" className="text-sm text-bad">{error}</p>}
              <ChildFields sizes={ctx.sizes.map((z) => ({ id: z.id, name: sizeName(z) }))} defaultColor={CHILD_COLORS[ctx.allChildren.length % CHILD_COLORS.length][0]} today={todayIso()} />
              {/* Always in reach, above the phone's own buttons. */}
              <div className="sticky bottom-[calc(-2rem-var(--safe-bottom))] -mx-4 -mb-[calc(2rem+var(--safe-bottom))] border-t border-line bg-bg px-4 pb-[calc(2.75rem+var(--safe-bottom))] pt-3"><button className={`${btnCls} w-full justify-center`} type="submit">Add child</button></div>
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
        {moved === '1' && ctx.plan.premium && ctx.allChildren.length > 0 && ctx.settings.placeName && (() => {
          // Each child's survey opens on seasonal clothes, suggested again for the new weather; saving goes to the next child.
          const start = (i: number): string => {
            const next = i + 1 < ctx.allChildren.length ? start(i + 1) : '/settings?s=location';
            return `/survey/start?child=${ctx.allChildren[i].id}&reseason=1&back=${encodeURIComponent(next)}`;
          };
          return (
            <PopupSheet label="Update seasonal clothes?" button="Update seasonal clothes" buttonClass={btnGhostCls} defaultOpen>
              <p className="text-sm">The weather in {ctx.settings.placeName} changes which months are cold or warm, so seasonal clothes and cold-weather swaps may change. The swaps update on their own. Review each child&apos;s seasonal clothes, suggested again for the new weather:</p>
              <ol className="flex flex-col gap-1 text-sm">
                {ctx.allChildren.map((c, i) => <li key={c.id} className="flex items-center gap-2"><span className="text-muted">{i + 1}.</span><Initial letter={c.name.slice(0, 1).toUpperCase()} name={c.name} tone={ctx.toneOf.get(c.id)} size="md" />{c.name}</li>)}
              </ol>
              <p className="text-xs text-muted">Each one ends on its suggested goals; saving them moves on to the next child.</p>
              <Link className={`${btnCls} justify-center`} href={start(0)}>Start with {ctx.allChildren[0].name}</Link>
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
