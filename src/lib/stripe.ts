import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Stripe, called straight through its HTTP API (no package). Server only: the secret key never reaches the browser.
 * Env: STRIPE_SECRET_KEY (sk_test_… or sk_live_…), STRIPE_WEBHOOK_SECRET (whsec_…), BILLING_SECRET (from migration 40).
 */
export const stripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY && process.env.BILLING_SECRET);

/** Lookup keys for the two prices; made in Stripe on first use if missing, from PRICE in lib/plan. */
export const PRICE_KEYS = { month: 'osa_premium_month', year: 'osa_premium_year' } as const;
export type Period = keyof typeof PRICE_KEYS;

/** Stripe's form encoding, nested: { line_items: [{ price: 'p', quantity: 1 }] } → line_items[0][price]=p&… */
export function formEncode(params: Record<string, unknown>, prefix = ''): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') {
      const inner = formEncode(Array.isArray(v) ? Object.fromEntries(v.map((x, i) => [String(i), x])) : (v as Record<string, unknown>), key);
      if (inner) parts.push(inner);
    } else parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return parts.join('&');
}

export async function stripe<T = Record<string, unknown>>(method: 'GET' | 'POST', path: string, params: Record<string, unknown> = {}): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Stripe is not set up');
  const body = formEncode(params);
  const url = `https://api.stripe.com/v1/${path}${method === 'GET' && body ? `?${body}` : ''}`;
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${key}`, ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: method === 'POST' ? body : undefined,
    cache: 'no-store',
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? `Stripe ${res.status}`);
  return json;
}

/**
 * Checks the Stripe-Signature header (t=…,v1=…) against the raw body: HMAC-SHA256 of "t.body" with the webhook secret,
 * and the timestamp within tolerance seconds of now.
 */
export function verifyStripeSignature(payload: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), tolerance = 300): boolean {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.split('=') as [string, string]);
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!Number.isFinite(t) || !sigs.length || Math.abs(nowSec - t) > tolerance) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex'));
  return sigs.some((s) => { const b = Buffer.from(s); return b.length === expected.length && timingSafeEqual(b, expected); });
}

export interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  current_period_end?: number;
  ended_at?: number | null;
  metadata?: Record<string, string>;
  items?: { data?: { current_period_end?: number }[] };
}

/** Statuses that keep Premium on until the period ends (past_due: Stripe is still retrying the card). */
const LIVE = ['active', 'trialing', 'past_due'];

/**
 * Premium runs until this time: the end of the paid (or free trial) period while the subscription is live; once it has
 * ended or never started (incomplete), the time it ended, else now. A past date means the free plan.
 */
export function paidUntilOf(sub: StripeSubscription, nowSec = Math.floor(Date.now() / 1000)): string {
  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  const sec = LIVE.includes(sub.status) && end ? end : Math.min(sub.ended_at ?? nowSec, nowSec);
  return new Date(sec * 1000).toISOString();
}

/** The rest of a running trial carries into a subscription started during it, so the first charge waits (Stripe needs 48+ hours). */
export function trialEndFor(trialEndsAt: string | null, nowMs = Date.now()): number | undefined {
  if (!trialEndsAt) return undefined;
  const end = new Date(trialEndsAt).getTime();
  return end - nowMs >= 48 * 3600 * 1000 ? Math.floor(end / 1000) : undefined;
}
