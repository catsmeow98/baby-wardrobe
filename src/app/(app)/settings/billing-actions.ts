'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { env } from '@/lib/env';
import { priceId, setCustomer } from '@/lib/billing';
import { stripe, stripeConfigured, trialEndFor, type Period } from '@/lib/stripe';

const back = (q = '') => `${env.siteUrl()}/settings?s=plan${q}`;

/** The signed-in person's Stripe customer, made (and remembered) the first time. */
async function customerFor(): Promise<{ customer: string; userId: string; trialEndsAt: string | null }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/settings?s=plan');
  const { data: row } = await supabase.from('account_plans').select('plan, trial_ends_at, stripe_customer_id').eq('user_id', user.id).maybeSingle();
  let customer = row?.stripe_customer_id as string | null | undefined;
  if (!customer) {
    customer = (await stripe<{ id: string }>('POST', 'customers', { email: user.email, metadata: { user_id: user.id } })).id;
    await setCustomer(user.id, customer);
  }
  return { customer, userId: user.id, trialEndsAt: row?.plan === 'trial' ? (row.trial_ends_at as string | null) : null };
}

/**
 * Opens Stripe Checkout for Premium, monthly or yearly. Nothing is charged until the person confirms there; a running
 * trial carries over, so the first charge comes when it ends.
 */
export async function startCheckout(formData: FormData) {
  if (!stripeConfigured()) redirect('/settings?s=plan');
  const period: Period = formData.get('period') === 'month' ? 'month' : 'year';
  let url: string;
  try {
    const { customer, userId, trialEndsAt } = await customerFor();
    const trialEnd = trialEndFor(trialEndsAt);
    const session = await stripe<{ url: string }>('POST', 'checkout/sessions', {
      mode: 'subscription',
      customer,
      client_reference_id: userId,
      line_items: [{ price: await priceId(period), quantity: 1 }],
      subscription_data: { metadata: { user_id: userId }, ...(trialEnd ? { trial_end: trialEnd } : {}) },
      success_url: back('&paid=1'),
      cancel_url: back(),
    });
    url = session.url;
  } catch {
    redirect('/settings?s=plan&billing=error');
  }
  redirect(url);
}

/** Stripe's page for changing the card, switching monthly/yearly, or cancelling. */
export async function openBillingPortal() {
  if (!stripeConfigured()) redirect('/settings?s=plan');
  let url: string;
  try {
    const { customer } = await customerFor();
    url = (await stripe<{ url: string }>('POST', 'billing_portal/sessions', { customer, return_url: back() })).url;
  } catch {
    redirect('/settings?s=plan&billing=error');
  }
  redirect(url);
}
