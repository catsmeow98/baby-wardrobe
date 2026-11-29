-- Edit an order after it was placed: rename it, change how many of each item were ordered (never below what already arrived),
-- take items off (0, when nothing of it arrived), and add items. p_lines:
--   [{"item": shopping item id, "qty": n}]                  an item already in the order
--   [{"category_id": .., "size_id": .., "qty": n}]           a new item (qty 1 or more)
-- Items of the order not listed are left as they are. All or nothing. An order left with no items is deleted.
create or replace function public.edit_order(p_order uuid, p_name text, p_lines jsonb)
returns void language plpgsql as $$
declare
  o public.shopping_orders;
  l record;
  v public.shopping_items;
  v_item uuid;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
begin
  select * into o from public.shopping_orders where id = p_order for update;
  if not found then raise exception 'order not found' using errcode = 'P0002'; end if;
  if v_name is not null then update public.shopping_orders set name = left(v_name, 80) where id = p_order; end if;

  for l in
    select (x ->> 'item')::uuid as item, (x ->> 'category_id')::uuid as category_id, (x ->> 'size_id')::uuid as size_id, (x ->> 'qty')::int as qty
      from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) x
  loop
    if l.qty is null or l.qty < 0 or l.qty > 999 then raise exception 'use a quantity from 0 to 999' using errcode = '22023'; end if;
    if l.item is not null then
      select * into v from public.shopping_items where id = l.item and order_id = p_order and status <> 'cancelled' for update;
      if not found then raise exception 'that item is not in this order' using errcode = '22023'; end if;
      if l.qty < v.quantity_received then
        raise exception 'quantity ordered cannot be below what already arrived' using errcode = '22023';
      end if;
      if l.qty = 0 then
        -- Nothing arrived and none wanted: it was never really ordered.
        delete from public.shopping_items where id = v.id;
      else
        update public.shopping_items
           set quantity_ordered = l.qty,
               quantity_needed = greatest(quantity_needed, l.qty),
               status = case when quantity_received = 0 then 'ordered'
                             when quantity_received >= l.qty then 'received' else 'partially_received' end
         where id = v.id;
      end if;
    else
      if l.qty < 1 then continue; end if;
      if l.category_id is null or l.size_id is null then raise exception 'choose an item type and size' using errcode = '22023'; end if;
      insert into public.shopping_items (child_id, category_id, size_id, quantity_needed, notes)
      values (o.child_id, l.category_id, l.size_id, l.qty, 'Added to the order') returning id into v_item;
      perform public.order_shopping_item(v_item, l.qty);
      update public.shopping_items set order_id = p_order where id = v_item;
    end if;
  end loop;

  if not exists (select 1 from public.shopping_items where order_id = p_order) then
    delete from public.shopping_orders where id = p_order;
  end if;
end $$;
revoke all on function public.edit_order(uuid, text, jsonb) from public;
grant execute on function public.edit_order(uuid, text, jsonb) to authenticated;
