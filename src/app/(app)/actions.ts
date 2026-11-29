'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { CHILD_COOKIE } from '@/lib/context';
import { safeNext } from '@/lib/auth/redirect';

/** Remembers which child the person is looking at. The id is checked again by row-level security on every query. */
export async function setActiveChild(formData: FormData) {
  // A child's id, or "all" for everyone.
  const id = z.union([z.string().uuid(), z.literal('all')]).safeParse(formData.get('id'));
  if (id.success) {
    (await cookies()).set(CHILD_COOKIE, id.data, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: true });
  }
  // Stay on the page the switch was made from, unless told where to go.
  const asked = String(formData.get('next') ?? '');
  let from = '';
  try {
    const ref = (await headers()).get('referer');
    if (ref) {
      const u = new URL(ref);
      // A page's own child filter (Closet's ?who=) gives way to the new pick.
      u.searchParams.delete('who');
      from = u.pathname + u.search;
    }
  } catch {
    // No usable referrer: Home.
  }
  redirect(safeNext(asked || from, '/dashboard'));
}
