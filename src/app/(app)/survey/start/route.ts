import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { CHILD_COOKIE, getContext } from '@/lib/context';

/** Switches to one child and opens their goal survey (from Home's "Set Dean's goals" or a size coming up, or after adding a child). */
export async function GET(req: NextRequest) {
  const ctx = await getContext();
  const id = req.nextUrl.searchParams.get('child');
  const child = ctx.children.find((c) => c.id === id);
  if (child) (await cookies()).set(CHILD_COOKIE, child.id, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: true });
  // Optionally just one size (Home's "Set goals for 9-12M").
  const only = req.nextUrl.searchParams.get('only');
  return NextResponse.redirect(new URL(only && /^\d{1,2}$/.test(only) ? `/survey?only=${only}` : '/survey', req.url));
}
