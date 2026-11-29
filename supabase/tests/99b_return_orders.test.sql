-- Migration 23: return or delete an order after it was received.
\set ON_ERROR_STOP on

do $$
declare c uuid; o uuid; o2 uuid; trip uuid := gen_random_uuid(); trip2 uuid := gen_random_uuid(); s1 uuid; s2 uuid; ph uuid; kept uuid; other uuid; made uuid[]; n int;
begin
  reset role;
  insert into auth.users (id, email) values ('ffffffff-0000-4000-8000-00000000007a', 'r@example.com'), ('ffffffff-0000-4000-8000-00000000007b', 'r2@example.com');
  insert into t.fx values ('R', 'ffffffff-0000-4000-8000-00000000007a'), ('R2', 'ffffffff-0000-4000-8000-00000000007b') on conflict (k) do update set v = excluded.v;
  perform t.as_user('R');
  insert into public.children (name, current_size_id) values ('Return kid', t.size('0-3M')) returning id into c;
  insert into public.inventory_items (child_id, name, category_id) values (c, 'Unrelated', t.cat('Pants')) returning id into other;

  -- An order of 2 pants and 1 bodysuit, received in one go; one pant gets its photo, the rest wait.
  o := public.place_order(c, 'Returned order', jsonb_build_array(
    jsonb_build_object('category_id', t.cat('Pants'), 'size_id', t.size('3-6M'), 'qty', 2),
    jsonb_build_object('category_id', t.cat('Short-sleeve bodysuit'), 'size_id', t.size('3-6M'), 'qty', 1)));
  select id into s1 from public.shopping_items where order_id = o and category_id = t.cat('Pants');
  select id into s2 from public.shopping_items where order_id = o and id <> s1;
  perform public.receive_order(o, jsonb_build_array(jsonb_build_object('item', s1, 'qty', 2), jsonb_build_object('item', s2, 'qty', 1)), trip);
  select r.inventory_item_id into ph from public.shopping_receipts r where r.shopping_item_id = s1;
  made := public.complete_received(jsonb_build_array(jsonb_build_object('child_id', c, 'name', 'Pants', 'category_id', t.cat('Pants'), 'trip_id', trip)),
    jsonb_build_array(jsonb_build_object('item', ph, 'qty', 1)));
  perform t.ok((select count(*) from public.inventory_items where child_id = c and needs_details) = 2, 'two pieces still wait for photos');

  -- Someone else cannot touch it.
  perform t.as_user('R2');
  perform t.fails(format($q$select public.return_order(%L, '{}', false)$q$, o), 'another account cannot return it', 'P0002');
  perform t.as_user('R');

  -- Return it, removing the pants that made it into the closet, and trying to remove an unrelated item too.
  n := public.return_order(o, array[made[1], other], false);
  perform t.ok(n = 1, 'only the item from this order is removed');
  perform t.ok(exists (select 1 from public.inventory_items where id = other), 'the unrelated item stays');
  perform t.ok(not exists (select 1 from public.inventory_items where child_id = c and needs_details), 'pieces waiting for photos are gone');
  perform t.ok((select bool_and(status = 'cancelled' and quantity_cancelled = quantity_received) from public.shopping_items where order_id = o), 'every line counts as cancelled');
  perform t.ok((select returned_at is not null from public.shopping_orders where id = o), 'the order is marked returned');

  -- A second order, received with its piece put in the closet: delete it, keeping the item.
  o2 := public.place_order(c, 'Mistake', jsonb_build_array(jsonb_build_object('category_id', t.cat('Pants'), 'size_id', t.size('3-6M'), 'qty', 1)));
  select id into s1 from public.shopping_items where order_id = o2;
  perform public.receive_order(o2, jsonb_build_array(jsonb_build_object('item', s1, 'qty', 1)), trip2);
  select r.inventory_item_id into ph from public.shopping_receipts r where r.shopping_item_id = s1;
  made := public.complete_received(jsonb_build_array(jsonb_build_object('child_id', c, 'name', 'Kept pants', 'category_id', t.cat('Pants'), 'trip_id', trip2)),
    jsonb_build_array(jsonb_build_object('item', ph, 'qty', 1)));
  kept := made[1];
  n := public.return_order(o2, '{}', true);
  perform t.ok(n = 0, 'nothing ticked, nothing removed');
  perform t.ok(not exists (select 1 from public.shopping_orders where id = o2), 'the order is gone');
  perform t.ok(not exists (select 1 from public.shopping_items where order_id = o2 or id = s1), 'its lines are gone');
  perform t.ok(exists (select 1 from public.inventory_items where id = kept), 'the closet item stays');
end $$;

select 'RETURN ORDERS TESTS PASSED' as result;
