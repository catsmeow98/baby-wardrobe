-- The free closet limit counts pieces (an item ×3 is 3), as the Closet shows them, not entries. Every status counts,
-- Donated and Sold included. Raising an item's quantity past the limit is stopped too.
create or replace function public.check_free_limits()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  owner uuid;
  pieces bigint;
begin
  if tg_table_name = 'children' then
    owner := new.owner_id;
    if not public.has_premium(owner) and (select count(*) from public.children where owner_id = owner) >= 1 then
      raise exception 'Free accounts have one child. Premium adds more.' using errcode = 'P0001', hint = 'premium:children';
    end if;
  elsif tg_table_name = 'inventory_items' then
    owner := coalesce(new.owner_id, (select owner_id from public.children where id = new.child_id));
    if tg_op = 'UPDATE' and coalesce(new.quantity, 1) <= coalesce(old.quantity, 1) then
      return new;
    end if;
    if not public.has_premium(owner) then
      select coalesce(sum(coalesce(i.quantity, 1)), 0) into pieces
        from public.inventory_items i
        where i.owner_id = owner and (tg_op = 'INSERT' or i.id <> new.id);
      if pieces + coalesce(new.quantity, 1) > 100 then
        raise exception 'Free accounts hold 100 closet pieces. Premium has no limit.' using errcode = 'P0001', hint = 'premium:items';
      end if;
    end if;
  elsif tg_table_name = 'outfits' then
    owner := coalesce(new.owner_id, (select owner_id from public.children where id = new.child_id));
    if not public.has_premium(owner) then
      raise exception 'Outfits are part of Premium.' using errcode = 'P0001', hint = 'premium:outfits';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists items_free_limit_quantity on public.inventory_items;
create trigger items_free_limit_quantity before update of quantity on public.inventory_items
  for each row execute function public.check_free_limits();
