-- Payments with Stripe. Additive and safe to run twice.
-- The app has no service key, so Stripe updates reach account_plans through two narrow functions that check a billing
-- secret. The secret lives in a private table nobody can read through the API; the app holds a copy in BILLING_SECRET.
-- After running this, copy the secret into Vercel:  select value from private.settings where key = 'billing_secret';

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.settings (
  key text primary key,
  value text not null
);
revoke all on private.settings from public, anon, authenticated;

insert into private.settings (key, value)
values ('billing_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

create unique index if not exists account_plans_stripe_customer on public.account_plans (stripe_customer_id)
  where stripe_customer_id is not null;

create or replace function private.billing_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_secret, '') <> '' and p_secret = (select value from private.settings where key = 'billing_secret')
$$;

-- Remembers a person's Stripe customer (made when they first open checkout).
create or replace function public.billing_set_customer(p_secret text, p_user uuid, p_customer text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.billing_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.account_plans (user_id, plan, trial_ends_at) values (p_user, 'free', null)
  on conflict (user_id) do nothing;
  update public.account_plans set stripe_customer_id = p_customer, updated_at = now() where user_id = p_user;
end $$;

-- Applies a subscription's state from Stripe: Premium until p_paid_until (a past date = back to free).
-- Finds the account by user id when Stripe sends one, else by the Stripe customer.
create or replace function public.billing_apply(p_secret text, p_user uuid, p_customer text, p_subscription text, p_paid_until timestamptz)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not private.billing_ok(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.account_plans
     set plan = 'premium',
         paid_until = p_paid_until,
         stripe_customer_id = coalesce(p_customer, stripe_customer_id),
         stripe_subscription_id = p_subscription,
         updated_at = now()
   where (p_user is not null and user_id = p_user)
      or (p_user is null and stripe_customer_id = p_customer);
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function private.billing_ok(text) from public, anon, authenticated;
revoke all on function public.billing_set_customer(text, uuid, text), public.billing_apply(text, uuid, text, text, timestamptz) from public;
grant execute on function public.billing_set_customer(text, uuid, text), public.billing_apply(text, uuid, text, text, timestamptz) to anon, authenticated;
