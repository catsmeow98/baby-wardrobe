-- "Received, add later": pieces that arrived but aren't in the closet yet (no room on the free plan, or no time for photos).
-- They count as received on their order, not toward goals or the free limit. Adding them later puts them in the closet
-- the usual way (placeholders that ask for photos and details), as one trip.
alter table public.shopping_items add column if not exists quantity_parked integer not null default 0;

-- Records pieces as received without adding them to the closet.
create or replace function public.park_shopping_item(p_shopping_item uuid, p_quantity integer)
returns void
language plpgsql
as $$
declare
  v public.shopping_items;
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'quantity received must be at least 1' using errcode = '22023';
  end if;
  select * into v from public.shopping_items where id = p_shopping_item for update;
  if not found then raise exception 'shopping item not found' using errcode = 'P0002'; end if;
  if v.status not in ('ordered', 'partially_received') then
    raise exception 'only ordered items can be received' using errcode = '22023';
  end if;
  if p_quantity > v.quantity_ordered - v.quantity_received then
    raise exception 'cannot receive more than is still outstanding' using errcode = '22023';
  end if;
  update public.shopping_items
     set quantity_received = quantity_received + p_quantity,
         quantity_parked = quantity_parked + p_quantity,
         status = case when quantity_received + p_quantity >= quantity_ordered then 'received' else 'partially_received' end
   where id = p_shopping_item;
end $$;

-- Adds pieces that were received earlier to the closet (the free limit applies, as for any piece).
create or replace function public.add_parked_item(p_shopping_item uuid, p_quantity integer, p_trip uuid default null)
returns uuid
language plpgsql
as $$
declare
  v public.shopping_items;
  v_item uuid;
  v_label uuid;
  v_category text;
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'choose at least one piece' using errcode = '22023';
  end if;
  select * into v from public.shopping_items where id = p_shopping_item for update;
  if not found then raise exception 'shopping item not found' using errcode = 'P0002'; end if;
  if p_quantity > v.quantity_parked then
    raise exception 'that many are not waiting to be added' using errcode = '22023';
  end if;
  select name into v_category from public.categories where id = v.category_id;
  select id into v_label from public.size_labels where size_id = v.size_id order by sort_order desc limit 1;
  insert into public.inventory_items
    (child_id, tracking_type, name, category_id, label_id, fit_from_size_id, fit_to_size_id, quantity, condition, status, notes, needs_details)
  values
    (v.child_id, 'grouped', v_category || ' (received)', v.category_id, v_label, v.size_id, v.size_id, p_quantity, 'new', 'active', 'Added from shopping list', true)
  returning id into v_item;
  insert into public.shopping_receipts (shopping_item_id, inventory_item_id, quantity_received, trip_id)
  values (p_shopping_item, v_item, p_quantity, p_trip);
  update public.shopping_items set quantity_parked = quantity_parked - p_quantity where id = p_shopping_item;
  return v_item;
end $$;

-- Receiving an order: each line can now say how many go to the closet ("qty") and how many are received for later ("park").
create or replace function public.receive_order(p_order uuid, p_lines jsonb, p_trip uuid)
returns text
language plpgsql
as $$
declare
  o public.shopping_orders;
  l record;
  v_total int;
  v_outstanding int;
  v_name text;
begin
  select * into o from public.shopping_orders where id = p_order for update;
  if not found then raise exception 'order not found' using errcode = 'P0002'; end if;
  if jsonb_array_length(coalesce(p_lines, '[]'::jsonb)) = 0 then raise exception 'choose something that arrived' using errcode = '22023'; end if;

  select coalesce(sum(coalesce((x ->> 'qty')::int, 0) + coalesce((x ->> 'park')::int, 0)), 0) into v_total from jsonb_array_elements(p_lines) x;
  if v_total < 1 then raise exception 'choose something that arrived' using errcode = '22023'; end if;
  select coalesce(sum(quantity_ordered - quantity_received), 0) into v_outstanding
    from public.shopping_items where order_id = p_order and status in ('ordered', 'partially_received');

  v_name := case when o.parts_received = 0 and v_total >= v_outstanding then o.name
                 else o.name || ' – part ' || (o.parts_received + 1) end;

  for l in select (x ->> 'item')::uuid as item, coalesce((x ->> 'qty')::int, 0) as qty, coalesce((x ->> 'park')::int, 0) as park
             from jsonb_array_elements(p_lines) x loop
    if l.qty < 1 and l.park < 1 then continue; end if;
    if not exists (select 1 from public.shopping_items where id = l.item and order_id = p_order) then
      raise exception 'that item is not in this order' using errcode = '22023';
    end if;
    if l.qty > 0 then perform public.receive_shopping_item(l.item, l.qty, p_trip); end if;
    if l.park > 0 then perform public.park_shopping_item(l.item, l.park); end if;
  end loop;

  update public.shopping_orders set parts_received = parts_received + 1 where id = p_order;
  update public.shopping_receipts set trip_name = v_name where trip_id = p_trip;
  return v_name;
end $$;
