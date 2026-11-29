-- Several children sharing one closet. Additive only: older versions of the app keep working.
-- wears: which items a child can wear by gender. 'any' wears everything; 'girl' wears girl and neutral items; 'boy' wears
-- boy and neutral items. Items with no gender suit anyone.
alter table public.children add column if not exists wears text not null default 'any';
do $$ begin
  alter table public.children add constraint children_wears_check check (wears in ('any', 'girl', 'boy'));
exception when duplicate_object then null; end $$;

-- A baby on the way: a due date instead of a birth date, until the birth date is set.
alter table public.children add column if not exists due_date date;

-- 5T, the size after 4T.
insert into public.sizes (size_system_id, label, alias, sort_order)
select '00000000-0000-4000-8000-000000000001', '5T', null, 10
where not exists (select 1 from public.sizes where size_system_id = '00000000-0000-4000-8000-000000000001' and sort_order = 10);
insert into public.size_labels (size_id, label, sort_order)
select s.id, '5T', 0 from public.sizes s
where s.size_system_id = '00000000-0000-4000-8000-000000000001' and s.sort_order = 10
  and not exists (select 1 from public.size_labels l where l.size_id = s.id);
