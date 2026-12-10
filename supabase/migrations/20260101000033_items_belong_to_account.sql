-- Closet items, shopping lines and orders belong to the account, not to a child. The closet is shared, so deleting a child no
-- longer deletes the clothes or orders that were attached to them: the child link is kept where there is one, and is
-- cleared when that child is deleted. Additive: code that still sends child_id keeps working, and the owner is filled
-- in from the child (or the signed-in person) when it isn't sent.

alter table public.inventory_items add column if not exists owner_id uuid references auth.users (id) on delete cascade;
alter table public.shopping_items add column if not exists owner_id uuid references auth.users (id) on delete cascade;
alter table public.shopping_orders add column if not exists owner_id uuid references auth.users (id) on delete cascade;

update public.inventory_items i set owner_id = c.owner_id from public.children c where c.id = i.child_id and i.owner_id is null;
update public.shopping_items s set owner_id = c.owner_id from public.children c where c.id = s.child_id and s.owner_id is null;
update public.shopping_orders o set owner_id = c.owner_id from public.children c where c.id = o.child_id and o.owner_id is null;

-- The owner, when a new row doesn't say: its child's account, else the person signed in.
create or replace function public.set_row_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is null then
    new.owner_id := coalesce((select owner_id from public.children where id = new.child_id), auth.uid());
  end if;
  return new;
end $$;
-- Named to run before the free-limit check (triggers of the same kind run in name order).
drop trigger if exists inventory_items_aa_owner on public.inventory_items;
create trigger inventory_items_aa_owner before insert on public.inventory_items for each row execute function public.set_row_owner();
drop trigger if exists shopping_items_aa_owner on public.shopping_items;
create trigger shopping_items_aa_owner before insert on public.shopping_items for each row execute function public.set_row_owner();
drop trigger if exists shopping_orders_aa_owner on public.shopping_orders;
create trigger shopping_orders_aa_owner before insert on public.shopping_orders for each row execute function public.set_row_owner();

alter table public.inventory_items alter column owner_id set not null;
alter table public.shopping_items alter column owner_id set not null;
alter table public.shopping_orders alter column owner_id set not null;
create index if not exists shopping_orders_owner_idx on public.shopping_orders (owner_id);
create index if not exists inventory_items_owner_idx on public.inventory_items (owner_id, status);
create index if not exists shopping_items_owner_idx on public.shopping_items (owner_id, status);

-- A deleted child leaves their clothes and orders in the account.
alter table public.inventory_items alter column child_id drop not null;
alter table public.shopping_items alter column child_id drop not null;
alter table public.inventory_items drop constraint if exists inventory_items_child_id_fkey;
alter table public.inventory_items add constraint inventory_items_child_id_fkey foreign key (child_id) references public.children (id) on delete set null;
alter table public.shopping_items drop constraint if exists shopping_items_child_id_fkey;
alter table public.shopping_items add constraint shopping_items_child_id_fkey foreign key (child_id) references public.children (id) on delete set null;
alter table public.shopping_orders alter column child_id drop not null;
alter table public.shopping_orders drop constraint if exists shopping_orders_child_id_fkey;
alter table public.shopping_orders add constraint shopping_orders_child_id_fkey foreign key (child_id) references public.children (id) on delete set null;

-- Access: your own rows; a child link, when there is one, must be to your own child.
create or replace function public.owns_item(p_item uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.inventory_items i where i.id = p_item and i.owner_id = auth.uid())
$$;
create or replace function public.owns_shopping_item(p_item uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shopping_items s where s.id = p_item and s.owner_id = auth.uid())
$$;

drop policy if exists inventory_items_all on public.inventory_items;
create policy inventory_items_all on public.inventory_items for all to authenticated
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and (child_id is null or public.owns_child(child_id))
    and exists (select 1 from public.categories c where c.id = category_id)
    and (brand_id is null or exists (select 1 from public.brands b where b.id = brand_id)));

drop policy if exists shopping_items_all on public.shopping_items;
create policy shopping_items_all on public.shopping_items for all to authenticated
  using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and (child_id is null or public.owns_child(child_id))
    and exists (select 1 from public.categories c where c.id = category_id));

drop policy if exists shopping_orders_all on public.shopping_orders;
create policy shopping_orders_all on public.shopping_orders for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and (child_id is null or public.owns_child(child_id)));

drop policy if exists outfit_items_all on public.outfit_items;
create policy outfit_items_all on public.outfit_items for all to authenticated
  using (public.owns_outfit(outfit_id))
  with check (public.owns_outfit(outfit_id) and public.owns_item(item_id));

-- The free plan's 100-item count, by account.
create or replace function public.check_free_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if tg_table_name = 'children' then
    owner := new.owner_id;
    if not public.has_premium(owner) and (select count(*) from public.children where owner_id = owner) >= 1 then
      raise exception 'Free accounts have one child. Premium adds more.' using errcode = 'P0001', hint = 'premium:children';
    end if;
  elsif tg_table_name = 'inventory_items' then
    owner := coalesce(new.owner_id, (select owner_id from public.children where id = new.child_id));
    if not public.has_premium(owner) and (select count(*) from public.inventory_items i where i.owner_id = owner) >= 100 then
      raise exception 'Free accounts hold 100 closet items. Premium has no limit.' using errcode = 'P0001', hint = 'premium:items';
    end if;
  elsif tg_table_name = 'outfits' then
    owner := coalesce(new.owner_id, (select owner_id from public.children where id = new.child_id));
    if not public.has_premium(owner) and (select count(*) from public.outfits o where o.owner_id = owner) >= 0 then
      raise exception 'Outfits are part of Premium.' using errcode = 'P0001', hint = 'premium:outfits';
    end if;
  end if;
  return new;
end $$;

-- Size checks: an item or shopping line with no child uses the size system of the sizes it names.
create or replace function public.check_item_sizes() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_system uuid;
  v_from int;
  v_to int;
begin
  select size_system_id into v_system from public.children where id = new.child_id;
  if v_system is null then
    select size_system_id into v_system from public.sizes
    where id = coalesce(new.fit_from_size_id, (select l.size_id from public.size_labels l where l.id = new.label_id));
  end if;
  if new.fit_from_size_id is not null then
    select sort_order into v_from from public.sizes where id = new.fit_from_size_id and size_system_id = v_system;
    select sort_order into v_to from public.sizes where id = new.fit_to_size_id and size_system_id = v_system;
    if v_from is null or v_to is null then
      raise exception 'fit range sizes must belong to the child''s size system' using errcode = '23514';
    end if;
    if v_from > v_to then
      raise exception 'fit range must run from a smaller size to a larger or equal size' using errcode = '23514';
    end if;
  end if;
  if new.label_id is not null and not exists (
    select 1 from public.size_labels l join public.sizes s on s.id = l.size_id
    where l.id = new.label_id and s.size_system_id = v_system) then
    raise exception 'tag size must belong to the child''s size system' using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function public.check_goal_size() returns trigger language plpgsql security definer set search_path = public as $$
declare v_system uuid;
begin
  select size_system_id into v_system from public.children where id = new.child_id;
  if v_system is null and tg_table_name = 'shopping_items' then
    select size_system_id into v_system from public.sizes where id = new.size_id;
  end if;
  if not public.size_in_system(new.size_id, v_system) then
    raise exception 'size must belong to the child''s size system' using errcode = '23514';
  end if;
  return new;
end $$;
