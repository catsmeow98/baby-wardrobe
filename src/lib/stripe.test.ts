import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { formEncode, paidUntilOf, trialEndFor, verifyStripeSignature } from './stripe';

test('stripe form encoding: nested objects and arrays', () => {
  assert.equal(
    formEncode({ mode: 'subscription', line_items: [{ price: 'price_1', quantity: 1 }], subscription_data: { metadata: { user_id: 'u' } }, skip: undefined }),
    'mode=subscription&line_items%5B0%5D%5Bprice%5D=price_1&line_items%5B0%5D%5Bquantity%5D=1&subscription_data%5Bmetadata%5D%5Buser_id%5D=u',
  );
  assert.equal(formEncode({ lookup_keys: ['a b'] }), 'lookup_keys%5B0%5D=a%20b');
});

const secret = 'whsec_test';
const sign = (body: string, t: number, s = secret) => `t=${t},v1=${createHmac('sha256', s).update(`${t}.${body}`).digest('hex')}`;

test('webhook signature: accepts Stripe’s, refuses tampering, old events and other secrets', () => {
  const body = '{"type":"customer.subscription.updated"}';
  const now = 1_800_000_000;
  assert.equal(verifyStripeSignature(body, sign(body, now), secret, now), true);
  // Stripe may send several v1 signatures while a secret is being rolled.
  assert.equal(verifyStripeSignature(body, `${sign(body, now)},v1=deadbeef`, secret, now), true);
  assert.equal(verifyStripeSignature(`${body} `, sign(body, now), secret, now), false);
  assert.equal(verifyStripeSignature(body, sign(body, now - 600), secret, now), false);
  assert.equal(verifyStripeSignature(body, sign(body, now, 'whsec_other'), secret, now), false);
  assert.equal(verifyStripeSignature(body, null, secret, now), false);
  assert.equal(verifyStripeSignature(body, sign(body, now), '', now), false);
});

const now = Date.parse('2026-12-16T12:00:00Z') / 1000;
const jan16 = Date.parse('2027-01-16T12:00:00Z') / 1000;

test('paid until: the period end while the subscription is live', () => {
  assert.equal(paidUntilOf({ id: 's', customer: 'c', status: 'active', current_period_end: jan16 }, now), '2027-01-16T12:00:00.000Z');
  assert.equal(paidUntilOf({ id: 's', customer: 'c', status: 'trialing', current_period_end: jan16 }, now), '2027-01-16T12:00:00.000Z');
  // Card retrying: Premium stays on until the period ends.
  assert.equal(paidUntilOf({ id: 's', customer: 'c', status: 'past_due', current_period_end: jan16 }, now), '2027-01-16T12:00:00.000Z');
  // Newer Stripe API versions put the period end on the item.
  assert.equal(paidUntilOf({ id: 's', customer: 'c', status: 'active', items: { data: [{ current_period_end: jan16 }] } }, now), '2027-01-16T12:00:00.000Z');
});

test('paid until: ended or never paid means the free plan now', () => {
  assert.equal(paidUntilOf({ id: 's', customer: 'c', status: 'canceled', ended_at: now - 60, current_period_end: jan16 }, now), new Date((now - 60) * 1000).toISOString());
  assert.equal(paidUntilOf({ id: 's', customer: 'c', status: 'incomplete', current_period_end: jan16 }, now), new Date(now * 1000).toISOString());
  assert.equal(paidUntilOf({ id: 's', customer: 'c', status: 'unpaid', current_period_end: jan16 }, now), new Date(now * 1000).toISOString());
});

test('trial carry-over: only a trial with 48+ hours left', () => {
  const nowMs = Date.parse('2026-12-16T12:00:00Z');
  assert.equal(trialEndFor('2026-12-20T12:00:00Z', nowMs), Date.parse('2026-12-20T12:00:00Z') / 1000);
  assert.equal(trialEndFor('2026-12-17T12:00:00Z', nowMs), undefined);
  assert.equal(trialEndFor(null, nowMs), undefined);
});
