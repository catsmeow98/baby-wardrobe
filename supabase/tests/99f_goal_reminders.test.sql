-- Migration 30: goal reminders are per child and private to the child's owner.
\set ON_ERROR_STOP on
do $$
declare c uuid;
begin
  reset role;
  insert into auth.users (id, email) values ('ffffffff-0000-4000-8000-0000000000b1', 'rem1@example.com'), ('ffffffff-0000-4000-8000-0000000000b2', 'rem2@example.com');
  insert into t.fx values ('R1', 'ffffffff-0000-4000-8000-0000000000b1'), ('R2', 'ffffffff-0000-4000-8000-0000000000b2') on conflict (k) do update set v = excluded.v;
  perform t.as_user('R1');
  insert into public.children (name) values ('Rem') returning id into c;
  insert into public.goal_reminders (child_id, size_order, snoozed_until) values (c, 5, current_date + 7);
  update public.goal_reminders set reviewed_at = now() where child_id = c and size_order = 5;
  perform t.ok((select count(*) from public.goal_reminders where child_id = c) = 1, 'the owner can snooze and mark a reminder reviewed');
  perform t.as_user('R2');
  perform t.ok((select count(*) from public.goal_reminders) = 0, 'another account sees none of them');
  perform t.fails(format('insert into public.goal_reminders (child_id, size_order) values (%L, 6)', c), 'another account cannot add one for that child');
  perform t.ok(t.affected(format('delete from public.goal_reminders where child_id = %L', c)) = 0, 'another account cannot delete them');
  reset role;
end $$;
\echo 'GOAL REMINDERS OK'
