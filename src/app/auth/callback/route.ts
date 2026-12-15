import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/auth/redirect';

/**
 * Email confirmation and password-reset links land here with a one-time code. The code can only be swapped for a session
 * in the browser that asked for it (it holds the matching secret, a "code verifier" cookie). Opened anywhere else (the
 * email app's own browser, Chrome after signing up in the phone app), Supabase has still confirmed the email before
 * sending the person here, so say that and ask them to sign in, rather than calling a good link invalid.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const next = safeNext(request.nextUrl.searchParams.get('next'));
  const reset = next.startsWith('/reset-password');
  const supabase = await createClient();
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, request.url));
    console.error('Email link could not be exchanged', error.message);
  }
  // Already signed in here (a second tap on the same link): carry on.
  const { data } = await supabase.auth.getUser();
  if (data.user && !reset) return NextResponse.redirect(new URL(next, request.url));

  const otherBrowser = Boolean(code) && !request.cookies.getAll().some((c) => c.name.endsWith('-code-verifier'));
  if (otherBrowser && reset) {
    const forgot = new URL('/forgot-password', request.url);
    forgot.searchParams.set('error', 'Open the reset link on the same phone or browser you asked for it from, or ask for a new link here.');
    return NextResponse.redirect(forgot);
  }
  const login = new URL('/login', request.url);
  if (otherBrowser) {
    login.searchParams.set('message', 'Your email is confirmed. Sign in to continue.');
    if (next !== '/dashboard') login.searchParams.set('next', next);
  } else {
    login.searchParams.set('error', 'That link is invalid or has expired. Try again.');
  }
  return NextResponse.redirect(login);
}
