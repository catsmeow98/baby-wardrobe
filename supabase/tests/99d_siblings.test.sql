-- Migration 25: wears, due date, 5T.
\set ON_ERROR_STOP on
do $$
declare c uuid;
begin
  reset role;
  insert into auth.users (id, email) values ('ffffffff-0000-4000-8000-00000000009a', 's@example.com');
  insert into t.fx values ('S', 'ffffffff-0000-4000-8000-00000000009a') on conflict (k) do update set v = excluded.v;
  perform t.as_user('S');
  insert into public.children (name) values ('Old app child') returning id into c;
  perform t.ok((select wears = 'any' and due_date is null from public.children where id = c), 'a child added without the new fields wears anything');
  update public.children set wears = 'boy', due_date = '2027-03-01' where id = c;
  perform t.ok((select wears = 'boy' from public.children where id = c), 'wears can be set');
  perform t.fails(format($q$update public.children set wears = 'dinosaur' where id = %L$q$, c), 'wears must be any, girl or boy', '23514');
  perform t.ok((select count(*) from public.sizes where label = '5T' and sort_order = 10) = 1, '5T exists once');
  perform t.ok((select count(*) from public.size_labels l join public.sizes s on s.id = l.size_id where s.label = '5T') = 1, '5T has its tag label');
  reset role;
end $$;
select 'SIBLINGS OK';

-- Migration 26: a color per child.
do $$
declare c uuid;
begin
  perform t.as_user('S');
  select id into c from public.children where name = 'Old app child';
  perform t.ok((select color is null from public.children where id = c), 'no color until one is picked');
  update public.children set color = 'sky' where id = c;
  perform t.fails(format($q$update public.children set color = 'plaid' where id = %L$q$, c), 'only listed colors', '23514');
  reset role;
end $$;
select 'CHILD COLOR OK';

-- Migration 27: more colors, and purchases for several children.
do $$
declare c uuid; c2 uuid; s uuid;
begin
  perform t.as_user('S');
  select id into c from public.children where name = 'Old app child';
  update public.children set color = 'teal' where id = c;
  perform t.ok((select color = 'teal' from public.children where id = c), 'a new color can be picked');
  perform t.fails(format($q$update public.children set color = 'plaid' where id = %L$q$, c), 'still only listed colors', '23514');
  insert into public.children (name) values ('Twin') returning id into c2;
  insert into public.shopping_items (child_id, category_id, size_id, quantity_needed, for_child_ids)
  values (c, t.cat('Pants'), t.size('3-6M'), 2, array[c, c2]) returning id into s;
  perform t.ok((select for_child_ids = array[c, c2] from public.shopping_items where id = s), 'a line can be for two children');
  reset role;
end $$;
select 'FOR CHILDREN OK';
