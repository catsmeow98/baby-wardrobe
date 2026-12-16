import { createClient as createPlainClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import { PRICE } from '@/lib/plan';
import { PRICE_KEYS, paidUntilOf, stripe, type Period, type StripeSubscription } from '@/lib/stripe';

/** A Supabase client with no session, for the billing functions (they check BILLING_SECRET instead). */
const db = () => createPlainClient(env.supabaseUrl(), env.supabaseAnonKey(), { auth: { persistSession: false, autoRefreshToken: false } });
const secret = () => process.env.BILLING_SECRET ?? '';

export async function setCustomer(userId: string, customer: string) {
  const { error } = await db().rpc('billing_set_customer', { p_secret: secret(), p_user: userId, p_customer: customer });
  if (error) throw new Error(error.message);
}

/** Puts a subscription's current state on the account. Returns false when no account matched. */
export async function applySubscription(sub: StripeSubscription): Promise<boolean> {
  const { data, error } = await db().rpc('billing_apply', {
    p_secret: secret(),
    p_user: sub.metadata?.user_id ?? null,
    p_customer: sub.customer,
    p_subscription: sub.id,
    p_paid_until: paidUntilOf(sub),
  });
  if (error) throw new Error(error.message);
  return Boolean(data);
}

/** The price for a period, made in Stripe (one product, two prices) the first time it is needed. */
export async function priceId(period: Period): Promise<string> {
  const key = PRICE_KEYS[period];
  const found = await stripe<{ data: { id: string }[] }>('GET', 'prices', { lookup_keys: [key], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const products = await stripe<{ data: { id: string }[] }>('GET', 'products/search', { query: "metadata['app']:'osa_premium'" }).catch(() => ({ data: [] }));
  const product = products.data[0]?.id
    ?? (await stripe<{ id: string }>('POST', 'products', { name: 'One Size Ahead Premium', metadata: { app: 'osa_premium' } })).id;
  const made = await stripe<{ id: string }>('POST', 'prices', {
    product,
    currency: 'usd',
    unit_amount: PRICE[period] * 100,
    recurring: { interval: period },
    lookup_key: key,
    transfer_lookup_key: true,
  });
  return made.id;
}
