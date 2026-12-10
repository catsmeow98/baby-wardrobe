import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CartSample, ShoppingListSample, TimelineSample } from '@/components/samples';
import { SwipeCards } from '@/components/swipe-cards';
import { btnCls, btnGhostCls } from '@/components/ui';

export const metadata: Metadata = { title: 'One Size Ahead' };

/**
 * The app's start screen (the Android app opens here, not the website's landing page). Signed in: straight to Home.
 * Signed out: what the app does, as swipeable cards, then create an account or sign in. No website header, footer or tools.
 */
export default async function AppStart() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect('/dashboard');
  return (
    <main className="mx-auto flex h-[calc(100dvh-var(--safe-top))] w-full max-w-md flex-col gap-4 overflow-hidden px-5 pt-6 pb-[calc(1rem+var(--safe-bottom))]">
      <div className="text-center">
        <p className="font-display text-2xl font-bold">One Size Ahead</p>
        <p className="mt-1 text-muted">The right clothes, ready before they&apos;re needed.</p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center">
        <SwipeCards cards={[
          { title: 'Know what to buy next', text: 'See what’s missing before they outgrow what fits.', visual: <ShoppingListSample compact className="border-0! bg-transparent! p-0! shadow-none!" /> },
          { title: 'See the next size coming', text: 'Know when they’re likely to move up, from their growth.', visual: <TimelineSample /> },
          { title: 'Shop the list', text: 'Add to the cart as you shop, then snap photos when new pieces arrive.', visual: <CartSample /> },
        ]} />
      </div>
      <div className="flex flex-col gap-2">
        <Link className={`${btnCls} w-full py-3`} href="/signup">Create account</Link>
        <Link className={`${btnGhostCls} w-full py-3 text-base font-bold`} href="/login">Sign in</Link>
        <p className="text-center text-xs text-muted">14 days of Premium free. No card needed.</p>
      </div>
    </main>
  );
}
