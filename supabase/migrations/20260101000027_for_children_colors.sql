-- Who a purchase is for can be more than one child (twins, or something to share). child_id stays the first of them, so
-- older versions of the app keep working; null means only child_id.
alter table public.shopping_items add column if not exists for_child_ids uuid[];

-- Twelve colors for children's initials.
alter table public.children drop constraint if exists children_color_check;
alter table public.children add constraint children_color_check check (color is null or color in (
  'sage', 'peach', 'sky', 'lilac', 'butter', 'rose', 'mint', 'coral', 'teal', 'plum', 'sand', 'slate'));
