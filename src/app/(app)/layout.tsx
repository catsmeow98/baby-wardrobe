import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { signOut } from '../(auth)/actions';
import { getContext } from '@/lib/context';
import { btnGhostCls } from '@/components/ui';
import { Nav } from './nav';
import { ChildChip } from '@/components/child-chip';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // The middleware already redirects signed-out visitors. This is the second check, close to the data.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const ctx = await getContext();

  return (
    <div className="mx-auto max-w-4xl px-4 pb-[calc(7rem+var(--safe-bottom))] md:pb-16">
      <header className="flex items-center justify-between gap-3 pt-3">
        <Link href="/dashboard" className="font-display text-xl font-bold">Baby Wardrobe</Link>
        <div className="flex items-center gap-3 text-sm">
          {ctx.active && (
            <ChildChip active={{ id: ctx.active.id, name: ctx.active.name }}
              size={!ctx.active.birth_date && ctx.active.due_date
                ? `due ${new Date(`${ctx.active.due_date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}`
                : ctx.currentSize !== null ? (ctx.sizeByOrder.get(ctx.currentSize)?.label ?? null) : null}
              others={ctx.children.filter((c) => c.id !== ctx.active!.id).map((c) => ({ id: c.id, name: c.name }))} />
          )}
          <span className="hidden text-muted lg:inline">{user.email}</span>
          <form action={signOut} className="hidden md:block">
            <button className={btnGhostCls} type="submit">Sign out</button>
          </form>
        </div>
      </header>
      <Nav>
        <span className="text-muted">{user.email}</span>
        <form action={signOut}>
          <button className={btnGhostCls} type="submit">Sign out</button>
        </form>
      </Nav>
      <main className="flex flex-col gap-6 pt-4 md:pt-6">{children}</main>
    </div>
  );
}
