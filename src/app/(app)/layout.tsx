import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Nav } from './nav';
import { Toaster } from '@/components/toaster';
import { AppHeader } from '@/components/settings-link';
import { FREE_LIMITS, countedPieces } from '@/lib/plan';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // The middleware already redirects signed-out visitors. This is the second check, close to the data.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  // The account's name: the one given at sign-up, else the start of the email address.
  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string };
  const accountName = meta.full_name || meta.name || (user.email ?? '').split('@')[0] || 'Account';
  // Free and at the closet's piece limit: Home's + Add items shows the crown and the upgrade sheet.
  const { data: premium } = await supabase.rpc('has_premium', { p_user: user.id });
  let closetFull = false;
  if (premium === false) {
    const { data: qty } = await supabase.from('inventory_items').select('quantity, status').eq('owner_id', user.id);
    closetFull = countedPieces((qty ?? []) as { quantity: number | null; status: string | null }[]) >= FREE_LIMITS.items;
  }

  return (
    <div className="relative mx-auto max-w-4xl px-4 pb-[calc(7rem+var(--safe-bottom))] md:pb-16">
      <AppHeader accountName={accountName} closetFull={closetFull} />
      <Nav />
      <Toaster />
      {/* On a phone the first row of each page leaves room for the gear in its corner (see AppHeader). */}
      <main className="flex flex-col gap-6 pt-4 max-md:[&>*:first-child]:pr-12 md:pt-6">{children}</main>
    </div>
  );
}
