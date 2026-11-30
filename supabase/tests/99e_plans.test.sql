-- Migration 29: plans and free limits.
\set ON_ERROR_STOP on
do $$
declare c1 uuid; c2 uuid; p public.account_plans; i int;
begin
  reset role;
  insert into auth.users (id, email) values ('ffffffff-0000-4000-8000-0000000000a1', 'plan@example.com');
  insert into t.fx values ('P', 'ffffffff-0000-4000-8000-0000000000a1') on conflict (k) do update set v = excluded.v;
  perform t.as_user('P');
  perform t.ok(public.has_premium(auth.uid()), 'a brand-new account counts as Premium before its first visit');
  p := public.my_plan();
  perform t.ok(p.plan = 'trial' and p.trial_ends_at > now() + interval '13 days', 'the first visit starts a 14-day trial');
  perform t.ok((public.my_plan()).trial_ends_at = p.trial_ends_at, 'later visits keep the same trial');
  perform t.fails($q$update public.account_plans set plan = 'premium' where user_id = auth.uid()$q$, 'people cannot change their own plan', '42501');
  insert into public.children (name) values ('One') returning id into c1;
  insert into public.children (name) values ('Two') returning id into c2;
  perform t.ok(true, 'a trial can add more than one child');
  -- The trial ends: free limits apply to new things only.
  reset role;
  update public.account_plans set plan = 'free' where user_id = 'ffffffff-0000-4000-8000-0000000000a1';
  perform t.as_user('P');
  perform t.ok(not public.has_premium(auth.uid()), 'free is not Premium');
  perform t.ok((select count(*) from public.children) = 2, 'children added during the trial stay');
  perform t.fails($q$insert into public.children (name) values ('Three')$q$, 'free cannot add another child', 'P0001');
  for i in 1..50 loop
    insert into public.inventory_items (child_id, category_id, name) select c1, id, 'Piece' from public.categories where owner_id is null limit 1;
  end loop;
  perform t.fails(format($q$insert into public.inventory_items (child_id, category_id, name) select %L, id, 'One too many' from public.categories where owner_id is null limit 1$q$, c1), 'free holds 50 items', 'P0001');
  for i in 1..5 loop insert into public.outfits (name) values ('Outfit'); end loop;
  perform t.fails($q$insert into public.outfits (name) values ('Sixth')$q$, 'free has 5 outfits', 'P0001');
  perform public.keep_child(c2);
  perform t.ok((select kept_child_id from public.account_plans where user_id = auth.uid()) = c2, 'the person picks the child that stays editable');
  reset role;
  update public.account_plans set plan = 'premium', paid_until = now() + interval '30 days' where user_id = 'ffffffff-0000-4000-8000-0000000000a1';
  perform t.as_user('P');
  insert into public.outfits (name) values ('Sixth');
  perform t.ok(true, 'paying lifts the limits');
  reset role;
end $$;
select 'PLANS OK';
