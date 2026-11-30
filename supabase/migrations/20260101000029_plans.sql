-- Plans: free, a 14-day Premium trial, or Premium. Additive and safe to run twice.
-- Each account gets one row, made on its first visit (a trial). Accounts that exist when this runs stay Premium.
-- Only these functions change a plan: people can read their own row but not write it (payments will write it with the
-- service key). Free limits are checked here as well as in the app: 1 child, 50 closet items, 5 outfits.

create table if not exists public.account_plans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'trial' check (plan in ('free', 'trial', 'premium')),
  trial_ends_at timestamptz,
  paid_until timestamptz,          -- null with plan 'premium' = no end (kept accounts)
  kept_child_id uuid references public.children (id) on delete set null,
  stripe_customer_id text,
  stripe_subscription_id text,
  updated_at timestamptz not null default now()
);
alter table public.account_plans enable row level security;
drop policy if exists account_plans_read on public.account_plans;
create policy account_plans_read on public.account_plans for select to authenticated using (user_id = auth.uid());
-- Read only: plans change through the functions below (and payments, with the service key).
revoke insert, update, delete on public.account_plans from anon, authenticated;
grant select on public.account_plans to authenticated;

-- Everyone who has an account today keeps Premium.
insert into public.account_plans (user_id, plan)
select id, 'premium' from auth.users
on conflict (user_id) do nothing;

-- Premium right now: paid (not past its end) or in a trial that hasn't ended. No row yet = a brand-new account, whose
-- trial starts on its first visit, so it counts as Premium.
create or replace function public.has_premium(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select (plan = 'premium' and (paid_until is null or paid_until > now()))
        or (plan = 'trial' and trial_ends_at > now())
    from public.account_plans where user_id = p_user), true)
$$;

-- The caller's plan, starting their 14-day trial on the first call.
create or replace function public.my_plan() returns public.account_plans
language plpgsql security definer set search_path = public as $$
declare r public.account_plans;
begin
  if auth.uid() is null then return null; end if;
  insert into public.account_plans (user_id, plan, trial_ends_at) values (auth.uid(), 'trial', now() + interval '14 days')
  on conflict (user_id) do nothing;
  select * into r from public.account_plans where user_id = auth.uid();
  return r;
end $$;

-- Which child stays editable after Premium ends (one of the caller's children).
create or replace function public.keep_child(p_child uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.owns_child(p_child) then raise exception 'not your child' using errcode = '42501'; end if;
  perform public.my_plan();
  update public.account_plans set kept_child_id = p_child, updated_at = now() where user_id = auth.uid();
end $$;

revoke all on function public.has_premium(uuid), public.my_plan(), public.keep_child(uuid) from public;
grant execute on function public.has_premium(uuid), public.my_plan(), public.keep_child(uuid) to authenticated;

-- Free limits, checked when something new is added.
create or replace function public.check_free_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if tg_table_name = 'children' then
    owner := new.owner_id;
    if not public.has_premium(owner) and (select count(*) from public.children where owner_id = owner) >= 1 then
      raise exception 'Free accounts have one child. Premium adds more.' using errcode = 'P0001', hint = 'premium:children';
    end if;
  elsif tg_table_name = 'inventory_items' then
    select owner_id into owner from public.children where id = new.child_id;
    if not public.has_premium(owner) and (select count(*) from public.inventory_items i join public.children c on c.id = i.child_id where c.owner_id = owner) >= 50 then
      raise exception 'Free accounts hold 50 closet items. Premium has no limit.' using errcode = 'P0001', hint = 'premium:items';
    end if;
  elsif tg_table_name = 'outfits' then
    owner := coalesce(new.owner_id, (select owner_id from public.children where id = new.child_id));
    if not public.has_premium(owner) and (select count(*) from public.outfits o where o.owner_id = owner) >= 5 then
      raise exception 'Free accounts have 5 outfits. Premium has no limit.' using errcode = 'P0001', hint = 'premium:outfits';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists children_free_limit on public.children;
create trigger children_free_limit before insert on public.children for each row execute function public.check_free_limits();
drop trigger if exists items_free_limit on public.inventory_items;
create trigger items_free_limit before insert on public.inventory_items for each row execute function public.check_free_limits();
drop trigger if exists outfits_free_limit on public.outfits;
create trigger outfits_free_limit before insert on public.outfits for each row execute function public.check_free_limits();
