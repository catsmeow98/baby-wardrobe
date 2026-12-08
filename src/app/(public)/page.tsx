import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ItemIcon } from '@/components/item-icon';
import { btnCls } from '@/components/ui';

export const metadata: Metadata = {
  title: 'One Size Ahead: know what your kids need in the next size',
  description:
    'Track your kids’ clothes by size, see what’s missing before they outgrow what fits, and know when each child moves up a size. Free size timeline and shopping list, no account needed.',
};

const card = 'rounded-2xl border border-line bg-surface';

/** Small line icons for the tool cards and features. Decorative. */
const ICONS = {
  calendar: ['M4 6.5h16v13H4z', 'M4 10h16', 'M8 4v4', 'M16 4v4', 'M8 14h2', 'M14 14h2', 'M8 17h2'],
  list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4.5 6l1 1 2-2', 'M4.5 12l1 1 2-2', 'M4.5 18h3'],
  growth: ['M4 20h16', 'M6 16l4-4 3 3 5-6', 'M15 9h3v3'],
  kids: ['M8 8.5a2.5 2.5 0 1 0 0-.01', 'M16 8.5a2.5 2.5 0 1 0 0-.01', 'M3.5 19c.5-3 2.3-4.5 4.5-4.5s4 1.5 4.5 4.5', 'M11.5 19c.5-3 2.3-4.5 4.5-4.5s4 1.5 4.5 4.5'],
  box: ['M4 8l8-4 8 4-8 4z', 'M4 8v8l8 4 8-4V8', 'M12 12v8'],
  check: ['M5 12.5l4 4 10-10'],
} as const;

function Icon({ name, className = 'size-6' }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {ICONS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/** An example of the shopping list, drawn in HTML so it stays sharp and themed. */
function Preview() {
  const rows: { key: string; name: string; have: number; goal: number }[] = [
    { key: 'sbs', name: 'Bodysuits', have: 5, goal: 7 },
    { key: 'footy', name: 'Sleepers', have: 2, goal: 5 },
    { key: 'pants', name: 'Pants', have: 4, goal: 4 },
    { key: 'coat', name: 'Jacket', have: 0, goal: 1 },
  ];
  return (
    <div className={`${card} w-full max-w-sm p-4 shadow-sm`} aria-label="Example shopping list" role="img">
      <div className="flex items-baseline justify-between">
        <b className="font-display text-lg">Next size: 12-18M</b>
        <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-bold text-accent">in 6 weeks</span>
      </div>
      <ul className="mt-3 flex flex-col gap-3">
        {rows.map((r) => {
          const done = r.have >= r.goal;
          return (
            <li key={r.key} className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"><ItemIcon itemKey={r.key} size={22} /></span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex justify-between text-sm"><span>{r.name}</span><span className={done ? 'font-bold text-accent' : 'text-muted'}>{done ? 'Covered' : `Need ${r.goal - r.have}`}</span></span>
                <span className="h-1.5 rounded-full bg-line"><span className="block h-1.5 rounded-full bg-accent" style={{ width: `${(Math.min(r.have, r.goal) / r.goal) * 100}%` }} /></span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The welcome page. Signed-in visitors go straight to Home. */
export default async function Landing() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect('/dashboard');

  return (
    <>
      <section className="grid items-center gap-8 py-6 sm:grid-cols-[1.1fr_1fr] sm:py-12">
        <div className="flex flex-col gap-4">
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">Stay one size ahead.</h1>
          <p className="text-lg text-muted">See what your kids need in the next size, before they outgrow this one.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link className={btnCls} href="/signup">Start free</Link>
            <span className="text-sm text-muted">14 days of Premium, no card</span>
          </div>
        </div>
        <div className="flex justify-center sm:justify-end"><Preview /></div>
      </section>

      <section aria-labelledby="tools-h" className="flex flex-col gap-3">
        <h2 id="tools-h" className="font-display text-2xl font-bold">Planning one size ahead?</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ['/size-timeline', 'calendar', 'Let’s map it out', 'Sizes by month from a birth date'],
            ['/calculator', 'list', 'Let’s make a shopping list', 'How many of each, in every size'],
          ] as const).map(([href, icon, title, line]) => (
            <Link key={href} href={href} className={`${card} group flex items-center gap-4 p-5 transition hover:border-accent hover:shadow-sm`}>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent"><Icon name={icon} /></span>
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-lg">{title}</b>
                <span className="text-sm text-muted">{line}</span>
              </span>
              <span className="text-xl text-accent transition group-hover:translate-x-0.5" aria-hidden="true">›</span>
            </Link>
          ))}
        </div>
        <p className="text-sm text-muted">Free, no account needed.</p>
      </section>

      <section aria-labelledby="why-h" className="flex flex-col gap-4 pt-8">
        <h2 id="why-h" className="font-display text-2xl font-bold">Why parents use it</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([
            ['list', 'Know what to buy'],
            ['growth', 'See size-ups coming'],
            ['kids', 'Twins and siblings'],
            ['box', 'Pack away on time'],
          ] as const).map(([icon, title]) => (
            <li key={title} className={`${card} flex flex-col items-center gap-2 p-4 text-center`}>
              <span className="flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent"><Icon name={icon} /></span>
              <b className="text-sm">{title}</b>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="plans-h" className="flex flex-col gap-4 pt-8">
        <h2 id="plans-h" className="font-display text-2xl font-bold">Plans</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ['Free', null, ['1 child', '50 items, 5 outfits', 'Shopping list and size table']],
            ['Premium', '$5/mo or $50/yr', ['Every child, hand-downs included', 'Unlimited items and outfits', 'Growth chart and order tracking']],
          ] as const).map(([name, price, perks]) => (
            <div key={name} className={`${card} flex flex-col gap-3 p-5 ${price ? 'border-2 border-accent' : ''}`}>
              <div className="flex items-baseline justify-between gap-2">
                <b className="font-display text-xl">{name}</b>
                {price && <span className="text-sm font-bold text-accent">{price}</span>}
              </div>
              <ul className="flex flex-col gap-1.5 text-sm">
                {perks.map((p) => <li key={p} className="flex items-center gap-2"><Icon name="check" className="size-4 shrink-0 text-accent" />{p}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8 flex flex-col items-center gap-3 rounded-2xl bg-accent-soft px-6 py-8 text-center">
        <div className="flex gap-2 text-accent" aria-hidden="true">
          <ItemIcon itemKey="sbs" size={26} />
          <ItemIcon itemKey="footy" size={26} />
          <ItemIcon itemKey="dress" size={26} />
          <ItemIcon itemKey="coat" size={26} />
        </div>
        <h2 className="font-display text-2xl font-bold">Ready for the next size?</h2>
        <Link className={btnCls} href="/signup">Create your free account</Link>
      </section>
    </>
  );
}
