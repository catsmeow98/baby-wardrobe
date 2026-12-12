import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { CHILD_COOKIE, getContext } from '@/lib/context';

/** Switches to one child and opens their goal survey (from Home's "Set Dean's goals" or a size coming up, or after adding a child). */
export async function GET(req: NextRequest) {
  const ctx = await getContext();
  const id = req.nextUrl.searchParams.get('child');
  const child = ctx.children.find((c) => c.id === id);
  if (child) (await cookies()).set(CHILD_COOKIE, child.id, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: true });
  // Optionally just some sizes (Home's "Set goals for 9-12M", or a gap in goals: "0,1").
  const only = req.nextUrl.searchParams.get('only');
  const p = new URLSearchParams();
  if (only && /^\d{1,2}(,\d{1,2}){0,15}$/.test(only)) p.set('only', only);
  // Start from a sibling's answers (Copy Maya's goals, after adding a child).
  const copy = req.nextUrl.searchParams.get('copy');
  if (copy && /^[0-9a-f-]{36}$/i.test(copy)) p.set('copy', copy);
  // Typical goals for a gap: typical answers, straight to seasonal clothes, then the review.
  if (req.nextUrl.searchParams.get('typical') === '1') {
    p.set('restart', '1');
    p.set('step', 'gear');
  }
  const backTo = req.nextUrl.searchParams.get('back');
  if (backTo && req.nextUrl.searchParams.get('reseason') !== '1') p.set('back', backTo);
  // After a new location: straight to seasonal clothes, suggested again, then on to the next child (see Settings).
  if (req.nextUrl.searchParams.get('reseason') === '1') {
    p.set('reseason', '1');
    // Why: a new location (the default) or a new measurement that moved sizes into different months.
    if (req.nextUrl.searchParams.get('why') === 'moved') p.set('why', 'moved');
    p.set('step', 'gear');
    const back = req.nextUrl.searchParams.get('back');
    if (back) p.set('back', back);
  }
  const q = p.toString();
  return NextResponse.redirect(new URL(q ? `/survey?${q}` : '/survey', req.url));
}
