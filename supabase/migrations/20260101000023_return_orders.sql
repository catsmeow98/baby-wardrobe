-- Migration 23: return or delete an order after it was received. Safe to run more than once.

alter table public.shopping_orders add column if not exists returned_at timestamptz;

-- p_delete false: the order was sent back. Everything on it counts as cancelled (History shows it crossed out and marked
-- Returned), pieces still waiting for photos are deleted, and the ticked closet items (p_remove) are deleted.
-- p_delete true: the order and its record are removed entirely (for mistakes), with the same deletions.
-- Only items that came from this order can be removed. Returns how many closet items were removed.
create or replace function public.return_order(p_order uuid, p_remove uuid[], p_delete boolean default false)
returns int language plpgsql as $$
declare
  v_trips uuid[];
  v_waiting uuid[];
  v_n int := 0;
begin
  perform 1 from public.shopping_orders where id = p_order for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(distinct r.trip_id) filter (where r.trip_id is not null), '{}'),
         coalesce(array_agg(distinct r.inventory_item_id) filter (where r.inventory_item_id is not null), '{}')
    into v_trips, v_waiting
    from public.shopping_receipts r join public.shopping_items s on s.id = r.shopping_item_id
   where s.order_id = p_order;

  delete from public.inventory_items where id = any(v_waiting) and needs_details;
  delete from public.inventory_items i
   where i.id = any(coalesce(p_remove, '{}'))
     and (i.trip_id = any(v_trips) or i.id = any(v_waiting));
  get diagnostics v_n = row_count;

  if p_delete then
    delete from public.shopping_items where order_id = p_order;
    delete from public.shopping_orders where id = p_order;
  else
    update public.shopping_items
       set status = 'cancelled', quantity_cancelled = quantity_received
     where order_id = p_order;
    update public.shopping_orders set returned_at = now() where id = p_order;
  end if;
  return v_n;
end $$;
revoke all on function public.return_order(uuid, uuid[], boolean) from public;
grant execute on function public.return_order(uuid, uuid[], boolean) to authenticated;
