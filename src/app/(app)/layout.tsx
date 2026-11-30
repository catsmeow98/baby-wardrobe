import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Nav } from './nav';
import { AppHeader } from '@/components/settings-link';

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

  return (
    <div className="relative mx-auto max-w-4xl px-4 pb-[calc(7rem+var(--safe-bottom))] md:pb-16">
      <AppHeader accountName={accountName} />
      <Nav />
      {/* On a phone the first row of each page leaves room for the gear in its corner (see AppHeader). */}
      <main className="flex flex-col gap-6 pt-4 max-md:[&>*:first-child]:pr-12 md:pt-6">{children}</main>
    </div>
  );
}
