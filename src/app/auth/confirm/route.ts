import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/auth/redirect';

const TYPES: EmailOtpType[] = ['recovery', 'signup', 'email', 'invite', 'magiclink', 'email_change'];

/**
 * Email links that work in any browser. The email template sends a one-time token hash here (not a code tied to the
 * browser that asked), so a reset link asked for in the phone app still works when the phone opens it in Chrome:
 * the token signs that browser in, then a reset goes on to set a new password.
 */
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get('token_hash');
  const rawType = request.nextUrl.searchParams.get('type') as EmailOtpType | null;
  const type = rawType && TYPES.includes(rawType) ? rawType : null;
  const next = type === 'recovery' ? '/reset-password' : safeNext(request.nextUrl.searchParams.get('next'));
  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, request.url));
    console.error('Email link could not be verified', error.message);
  }
  const back = new URL(type === 'recovery' ? '/forgot-password' : '/login', request.url);
  back.searchParams.set('error', type === 'recovery' ? 'That reset link has expired or was already used. Ask for a new one here.' : 'That link has expired or was already used. Sign in, or ask for a new link.');
  return NextResponse.redirect(back);
}
