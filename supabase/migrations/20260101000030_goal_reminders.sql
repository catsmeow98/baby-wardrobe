-- Goal reminders when a child moves up a size: remembers "Remind me later" (snoozed_until) and "Looks good"
-- (reviewed_at) for each child and the size the reminder is about. Additive: a new table only.
create table if not exists public.goal_reminders (
  child_id uuid not null references public.children (id) on delete cascade,
  size_order int not null check (size_order between 0 and 20),
  snoozed_until date,
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (child_id, size_order)
);

alter table public.goal_reminders enable row level security;
create policy goal_reminders_all on public.goal_reminders for all to authenticated
  using (public.owns_child(child_id)) with check (public.owns_child(child_id));

revoke all on public.goal_reminders from anon;
grant select, insert, update, delete on public.goal_reminders to authenticated;
