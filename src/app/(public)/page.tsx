import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ItemIcon } from '@/components/item-icon';
import { btnCls, btnGhostCls } from '@/components/ui';

export const metadata: Metadata = {
  title: 'One Size Ahead: know what your kids need in the next size',
  description:
    'Track your kids’ clothes by size, see what’s missing before they outgrow what fits, and know when each child moves up a size. Free size timeline and shopping list calculator, no account needed.',
};

const card = 'rounded-xl border border-line bg-surface';

/** The welcome page. Signed-in visitors go straight to Home. */
export default async function Landing() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect('/dashboard');

  return (
    <>
      <section className="flex flex-col gap-4 py-6 sm:py-10">
        <div className="flex gap-2 text-accent" aria-hidden="true">
          <ItemIcon itemKey="sbs" size={30} />
          <ItemIcon itemKey="pants" size={30} />
          <ItemIcon itemKey="footy" size={30} />
          <ItemIcon itemKey="dress" size={30} />
          <ItemIcon itemKey="coat" size={30} />
        </div>
        <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">Know what they need in the next size, before they outgrow this one.</h1>
        <p className="max-w-2xl text-lg text-muted">
          One Size Ahead keeps track of your kids’ clothes by size, shows what’s missing, and tells you when each child is about to move up, from newborn to 5T.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link className={btnCls} href="/signup">Start free</Link>
          <a className={btnGhostCls} href="#how">See how it works</a>
        </div>
        <p className="text-sm text-muted">Every new account gets 14 days of Premium. No card needed.</p>
      </section>

      <section aria-labelledby="tools" className="flex flex-col gap-3">
        <h2 id="tools" className="sr-only">Free tools, no account needed</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/size-timeline" className={`${card} group flex flex-col gap-1.5 p-5 hover:border-accent`}>
            <span className="text-sm text-muted">Planning one size ahead?</span>
            <b className="font-display text-2xl">Let’s map it out</b>
            <span className="text-sm text-muted">Enter a birth or due date and see the months for every size, with the seasons each one falls in.</span>
            <span className="mt-1 text-sm font-bold text-accent group-hover:underline">Size timeline ›</span>
          </Link>
          <Link href="/calculator" className={`${card} group flex flex-col gap-1.5 p-5 hover:border-accent`}>
            <span className="text-sm text-muted">Planning one size ahead?</span>
            <b className="font-display text-2xl">Let’s make a shopping list</b>
            <span className="text-sm text-muted">Answer a few questions about laundry and weather, and get how many of each item to have in every size.</span>
            <span className="mt-1 text-sm font-bold text-accent group-hover:underline">Shopping list calculator ›</span>
          </Link>
        </div>
        <p className="text-center text-sm text-muted">Both are free, no account needed.</p>
      </section>

      <section id="how" aria-labelledby="how-h" className="flex scroll-mt-4 flex-col gap-3 pt-6">
        <h2 id="how-h" className="font-display text-2xl font-bold">How it works</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            ['Add your kids', 'A birth date and a height are enough to forecast each size.'],
            ['Add what you have', 'Snap a photo or just pick the type and size. Start with what they wear now; storage bins can wait.'],
            ['See what’s next', 'Your shopping list shows what’s missing, for whom, and by when.'],
          ].map(([t, d], i) => (
            <li key={t} className={`${card} flex flex-col gap-1 p-4`}>
              <span className="flex size-7 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent">{i + 1}</span>
              <b className="mt-1">{t}</b>
              <span className="text-sm text-muted">{d}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="why-h" className="flex flex-col gap-3 pt-6">
        <h2 id="why-h" className="font-display text-2xl font-bold">Less guessing, fewer surprise growth spurts</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {[
            ['See what’s missing', 'Set how many of each item you want per size, and see exactly what to buy.'],
            ['Know when they’ll size up', 'A growth forecast shows when each child moves to the next size, months ahead.'],
            ['Made for siblings and twins', 'Hand-downs count toward a younger child, and kids in the same size share the plan.'],
            ['Pack away and unpack on time', 'Reminders for what to store and what to bring out before it fits.'],
          ].map(([t, d]) => (
            <li key={t} className={`${card} flex flex-col gap-1 p-4`}>
              <b>{t}</b>
              <span className="text-sm text-muted">{d}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="plans-h" className="flex flex-col gap-3 pt-6">
        <h2 id="plans-h" className="font-display text-2xl font-bold">Start free</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className={`${card} flex flex-col gap-2 p-5`}>
            <b className="font-display text-xl">Free</b>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              <li>One child</li>
              <li>Up to 50 closet items and 5 outfits</li>
              <li>Goals, shopping list and size table</li>
            </ul>
          </div>
          <div className={`${card} flex flex-col gap-2 border-accent p-5`}>
            <b className="font-display text-xl">Premium <span className="text-base font-normal text-muted">$5 a month or $50 a year</span></b>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              <li>Every child, with hand-downs and shared sizes</li>
              <li>Unlimited items and outfits</li>
              <li>Growth chart, “needed by” planning, orders and history</li>
            </ul>
          </div>
        </div>
      </section>

      <section className={`${card} mt-6 flex flex-col items-center gap-3 p-6 text-center`}>
        <h2 className="font-display text-2xl font-bold">Stay one size ahead</h2>
        <p className="text-muted">Try every feature free for 14 days.</p>
        <Link className={btnCls} href="/signup">Create your free account</Link>
      </section>
    </>
  );
}
