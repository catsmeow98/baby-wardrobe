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
