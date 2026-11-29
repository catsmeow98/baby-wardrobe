-- Each child's color, for the initials that mark whose a piece or need is. Null: picked from the order children were added.
alter table public.children add column if not exists color text;
do $$ begin
  alter table public.children add constraint children_color_check check (color is null or color in ('sage', 'peach', 'sky', 'lilac', 'butter', 'rose'));
exception when duplicate_object then null; end $$;
