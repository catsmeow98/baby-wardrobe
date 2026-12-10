-- Migration 33: items and shopping lines belong to the account; deleting a child keeps them.
\set ON_ERROR_STOP on
do $$
declare c uuid; c2 uuid; cat uuid; sz uuid; it uuid; sh uuid; ord uuid;
begin
  reset role;
  insert into auth.users (id, email) values ('ffffffff-0000-4000-8000-0000000000c1', 'own1@example.com'), ('ffffffff-0000-4000-8000-0000000000c2', 'own2@example.com');
  insert into t.fx values ('O1', 'ffffffff-0000-4000-8000-0000000000c1'), ('O2', 'ffffffff-0000-4000-8000-0000000000c2') on conflict (k) do update set v = excluded.v;
  select id into cat from public.categories where owner_id is null limit 1;
  select id into sz from public.sizes order by sort_order limit 1;
  perform t.as_user('O2');
  insert into public.children (name) values ('Other') returning id into c2;
  perform t.as_user('O1');
  insert into public.children (name) values ('Kid') returning id into c;
  insert into public.inventory_items (child_id, name, category_id, fit_from_size_id, fit_to_size_id) values (c, 'Tee', cat, sz, sz) returning id into it;
  insert into public.shopping_items (child_id, category_id, size_id, quantity_needed) values (c, cat, sz, 2) returning id into sh;
  insert into public.shopping_orders (child_id, name) values (c, 'Order') returning id into ord;
  update public.shopping_items set order_id = ord where id = sh;
  perform t.ok((select owner_id from public.inventory_items where id = it) = 'ffffffff-0000-4000-8000-0000000000c1', 'an item gets its owner from its child');
  insert into public.inventory_items (name, category_id, fit_from_size_id, fit_to_size_id) values ('Hat', cat, sz, sz);
  perform t.ok((select count(*) from public.inventory_items where child_id is null) = 1, 'an item can belong to the account with no child');
  perform t.fails(format('insert into public.inventory_items (child_id, name, category_id, fit_from_size_id, fit_to_size_id) values (%L, %L, %L, %L, %L)', c2, 'X', cat, sz, sz), 'an item cannot be linked to another account''s child');
  delete from public.children where id = c;
  perform t.ok((select count(*) from public.inventory_items) = 2, 'deleting a child keeps the clothes');
  perform t.ok((select child_id from public.inventory_items where id = it) is null, 'the deleted child''s link is cleared');
  perform t.ok((select count(*) from public.shopping_items where id = sh) = 1, 'deleting a child keeps the shopping line');
  perform t.ok((select order_id from public.shopping_items where id = sh) = ord, 'and its order');
  perform t.as_user('O2');
  perform t.ok((select count(*) from public.inventory_items) = 0, 'another account sees none of the items');
  perform t.ok((select count(*) from public.shopping_items) = 0, 'another account sees none of the shopping lines');
  perform t.ok((select count(*) from public.shopping_orders) = 0, 'another account sees none of the orders');
  perform t.ok(t.affected(format('update public.inventory_items set name = %L where id = %L', 'Mine', it)) = 0, 'another account cannot change an item');
  reset role;
end $$;
\echo 'ITEMS BELONG TO ACCOUNT OK'
