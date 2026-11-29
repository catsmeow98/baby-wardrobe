-- Migration 24: edit an order after it was placed.
\set ON_ERROR_STOP on

do $$
declare c uuid; o uuid; o2 uuid; trip uuid := gen_random_uuid(); s1 uuid; s2 uuid; s3 uuid;
begin
  reset role;
  insert into auth.users (id, email) values ('ffffffff-0000-4000-8000-00000000008a', 'e@example.com'), ('ffffffff-0000-4000-8000-00000000008b', 'e2@example.com');
  insert into t.fx values ('E', 'ffffffff-0000-4000-8000-00000000008a'), ('E2', 'ffffffff-0000-4000-8000-00000000008b') on conflict (k) do update set v = excluded.v;
  perform t.as_user('E');
  insert into public.children (name, current_size_id) values ('Edit kid', t.size('0-3M')) returning id into c;

  o := public.place_order(c, 'Old name', jsonb_build_array(
    jsonb_build_object('category_id', t.cat('Pants'), 'size_id', t.size('3-6M'), 'qty', 3),
    jsonb_build_object('category_id', t.cat('Short-sleeve bodysuit'), 'size_id', t.size('3-6M'), 'qty', 1)));
  select id into s1 from public.shopping_items where order_id = o and category_id = t.cat('Pants');
  select id into s2 from public.shopping_items where order_id = o and id <> s1;
  -- One pant arrives.
  perform public.receive_order(o, jsonb_build_array(jsonb_build_object('item', s1, 'qty', 1)), trip);

  perform t.as_user('E2');
  perform t.fails(format($q$select public.edit_order(%L, 'x', '[]')$q$, o), 'another account cannot edit it', 'P0002');
  perform t.as_user('E');

  perform t.fails(format($q$select public.edit_order(%L, null, %L)$q$, o, jsonb_build_array(jsonb_build_object('item', s1, 'qty', 0))),
    'cannot go below what arrived', '22023');

  perform public.edit_order(o, 'New name', jsonb_build_array(
    jsonb_build_object('item', s1, 'qty', 2),
    jsonb_build_object('item', s2, 'qty', 0),
    jsonb_build_object('category_id', t.cat('Pants'), 'size_id', t.size('6-9M'), 'qty', 2)));
  perform t.ok((select name from public.shopping_orders where id = o) = 'New name', 'renamed');
  perform t.ok((select quantity_ordered = 2 and status = 'partially_received' from public.shopping_items where id = s1), 'pants down to 2, one still coming');
  perform t.ok(not exists (select 1 from public.shopping_items where id = s2), 'bodysuit taken off');
  select id into s3 from public.shopping_items where order_id = o and size_id = t.size('6-9M');
  perform t.ok((select quantity_ordered = 2 and status = 'ordered' from public.shopping_items where id = s3), 'new line added as ordered');

  -- Down to what arrived: that line is complete.
  perform public.edit_order(o, null, jsonb_build_array(jsonb_build_object('item', s1, 'qty', 1)));
  perform t.ok((select status = 'received' from public.shopping_items where id = s1), 'pants complete at 1');
  -- And back up again.
  perform public.edit_order(o, null, jsonb_build_array(jsonb_build_object('item', s1, 'qty', 4)));
  perform t.ok((select quantity_ordered = 4 and status = 'partially_received' from public.shopping_items where id = s1), 'a complete line can be raised');

  -- An order whose only item is taken off is gone.
  o2 := public.place_order(c, 'Oops', jsonb_build_array(jsonb_build_object('category_id', t.cat('Pants'), 'size_id', t.size('3-6M'), 'qty', 1)));
  perform public.edit_order(o2, null, (select jsonb_build_array(jsonb_build_object('item', id, 'qty', 0)) from public.shopping_items where order_id = o2));
  perform t.ok(not exists (select 1 from public.shopping_orders where id = o2), 'an empty order is deleted');
  reset role;
end $$;
select 'EDIT ORDERS OK';
