-- Free accounts now hold 100 closet items (was 50). Children (1) and outfits (5) are unchanged. Only the limit check
-- changes; nothing is added or removed.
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
    select owner_id into owner from public.children where id = new.child_id;
    if not public.has_premium(owner) and (select count(*) from public.inventory_items i join public.children c on c.id = i.child_id where c.owner_id = owner) >= 100 then
      raise exception 'Free accounts hold 100 closet items. Premium has no limit.' using errcode = 'P0001', hint = 'premium:items';
    end if;
  elsif tg_table_name = 'outfits' then
    owner := coalesce(new.owner_id, (select owner_id from public.children where id = new.child_id));
    if not public.has_premium(owner) and (select count(*) from public.outfits o where o.owner_id = owner) >= 5 then
      raise exception 'Free accounts have 5 outfits. Premium has no limit.' using errcode = 'P0001', hint = 'premium:outfits';
    end if;
  end if;
  return new;
end $$;
