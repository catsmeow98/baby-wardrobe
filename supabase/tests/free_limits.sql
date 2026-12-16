-- Database checks for the free plan: the 100-piece closet limit (migration 39), one child, and "received, add later"
-- (migration 38). Run it inside a transaction that is rolled back, so nothing is left behind:
--
--   begin;
--   \i supabase/tests/free_limits.sql
--   rollback;
--
-- (or paste it between begin; and rollback; in the SQL editor). It ends with 'free limits: all passed', or stops at
-- the first failed check with its name. It makes its own throwaway user, so it is safe on a shared database.
do $$
declare
  u uuid := gen_random_uuid();
  kid uuid;
  cat uuid := (select id from public.categories order by id limit 1);
  sys uuid;
  sz uuid;
  big uuid;
  gone uuid;
  one uuid;
  shop uuid;
  added uuid;

begin
  select s.size_system_id, s.id into sys, sz from public.sizes s order by s.sort_order limit 1;

  insert into auth.users (id, email) values (u, u || '@limits.test');
  insert into public.account_plans (user_id, plan, trial_ends_at) values (u, 'free', now() - interval '1 day');
  if public.has_premium(u) then raise exception 'FAIL setup: an ended trial still counts as Premium'; end if;

  insert into public.children (owner_id, name, size_system_id) values (u, 'Test kid', sys) returning id into kid;

  -- One child on free.
  begin
    insert into public.children (owner_id, name, size_system_id) values (u, 'Second kid', sys);
    raise exception 'FAIL second child: a free account added a second child';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- Quantity counts: one row of 100 fills the closet.
  insert into public.inventory_items (child_id, tracking_type, name, category_id, quantity, status) values (kid, 'grouped', 'Onesies', cat, 100, 'active') returning id into big;
  begin
    insert into public.inventory_items (child_id, tracking_type, name, category_id, quantity, status) values (kid, 'grouped', 'One more', cat, 1, 'active');
    raise exception 'FAIL piece 101: a free account added a 101st piece';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL%' then raise; end if;
    if sqlerrm <> 'Free accounts hold 100 closet pieces. Premium has no limit.' then raise exception 'FAIL message: got %', sqlerrm; end if;
  end;

  -- Donated and Sold don't count, so history can be added when full.
  insert into public.inventory_items (child_id, tracking_type, name, category_id, quantity, status) values (kid, 'grouped', 'Given away', cat, 5, 'donated') returning id into gone;
  insert into public.inventory_items (child_id, tracking_type, name, category_id, quantity, status) values (kid, 'grouped', 'Sold on', cat, 2, 'sold');

  -- Moving between counted statuses at the limit is fine (Active → Stored → Spare at daycare).
  update public.inventory_items set status = 'stored' where id = big;
  update public.inventory_items set status = 'daycare' where id = big;
  update public.inventory_items set status = 'active' where id = big;

  -- Bringing a piece back from Donated counts like adding.
  begin
    update public.inventory_items set status = 'active' where id = gone;
    raise exception 'FAIL un-donate: a donated piece came back into a full closet';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- Lowering a quantity is always allowed; raising it counts like adding.
  update public.inventory_items set quantity = 98 where id = big;
  insert into public.inventory_items (child_id, tracking_type, name, category_id, quantity, status) values (kid, 'grouped', 'Hat', cat, 1, 'active') returning id into one;
  update public.inventory_items set quantity = 2 where id = one; -- 98 + 2 = 100
  begin
    update public.inventory_items set quantity = 3 where id = one;
    raise exception 'FAIL raise quantity: a quantity went past 100 pieces';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;

  -- Donating frees room for something new.
  update public.inventory_items set status = 'donated' where id = one;
  insert into public.inventory_items (child_id, tracking_type, name, category_id, quantity, status) values (kid, 'grouped', 'Socks', cat, 2, 'active');

  -- Received, add later: parked pieces don't count; adding them needs room.
  insert into public.shopping_items (child_id, category_id, size_id, quantity_needed) values (kid, cat, sz, 3) returning id into shop;
  update public.shopping_items set status = 'ordered', quantity_ordered = 3 where id = shop;
  perform public.park_shopping_item(shop, 3);
  if (select quantity_parked from public.shopping_items where id = shop) <> 3
    or (select status from public.shopping_items where id = shop) <> 'received' then
    raise exception 'FAIL park: 3 parked pieces were not recorded as received and waiting';
  end if;
  begin
    perform public.add_parked_item(shop, 1);
    raise exception 'FAIL add parked: a parked piece went into a full closet';
  exception when sqlstate 'P0001' then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  begin
    perform public.add_parked_item(shop, 4);
    raise exception 'FAIL add parked: added more than were waiting';
  exception when sqlstate '22023' then null;
  end;

  update public.inventory_items set quantity = 96 where id = big; -- room for 2
  added := public.add_parked_item(shop, 2);
  if (select quantity from public.inventory_items where id = added) <> 2
    or (select quantity_parked from public.shopping_items where id = shop) <> 1 then
    raise exception 'FAIL add parked: 2 pieces did not move from waiting into the closet';
  end if;

  -- Premium has no limit.
  update public.account_plans set plan = 'premium', paid_until = null where user_id = u;
  insert into public.inventory_items (child_id, tracking_type, name, category_id, quantity, status) values (kid, 'grouped', 'Lots', cat, 50, 'active');
  update public.inventory_items set status = 'active' where id = gone;
  insert into public.children (owner_id, name, size_system_id) values (u, 'Second kid', sys);
end $$;

select 'free limits: all passed' as result;
