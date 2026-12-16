import { NextResponse } from 'next/server';
import { applySubscription } from '@/lib/billing';
import { stripe, verifyStripeSignature, type StripeSubscription } from '@/lib/stripe';

/**
 * Stripe's webhook. Each event about a subscription re-reads it from Stripe and puts its current state on the account,
 * so events arriving late or out of order can't leave a stale plan.
 * Events to send: checkout.session.completed, customer.subscription.created, .updated, .deleted.
 */
export async function POST(req: Request) {
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET ?? '')) {
    return NextResponse.json({ error: 'bad signature' }, { status: 400 });
  }
  const event = JSON.parse(payload) as { type: string; data: { object: Record<string, unknown> } };
  const obj = event.data.object;
  const subId = event.type === 'checkout.session.completed' ? (obj.subscription as string | null)
    : event.type.startsWith('customer.subscription.') ? (obj.id as string) : null;
  if (!subId) return NextResponse.json({ ok: true, ignored: event.type });
  try {
    const sub = await stripe<StripeSubscription>('GET', `subscriptions/${subId}`);
    // A checkout also names the account directly, in case the subscription's metadata is missing.
    if (!sub.metadata?.user_id && typeof obj.client_reference_id === 'string') sub.metadata = { ...sub.metadata, user_id: obj.client_reference_id };
    const matched = await applySubscription(sub);
    return NextResponse.json({ ok: true, matched });
  } catch (e) {
    // 500 makes Stripe retry later.
    return NextResponse.json({ error: e instanceof Error ? e.message : 'failed' }, { status: 500 });
  }
}
