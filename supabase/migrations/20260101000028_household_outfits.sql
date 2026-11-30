-- Outfits belong to the household (the account), not to one child: any closet piece can go in one, and which children an
-- outfit fits is worked out from its pieces. Existing outfits keep their child (unused from now on). Safe to run twice.

alter table public.outfits add column if not exists owner_id uuid references auth.users (id) on delete cascade;
update public.outfits o set owner_id = c.owner_id from public.children c where c.id = o.child_id and o.owner_id is null;
alter table public.outfits alter column owner_id set default auth.uid();
alter table public.outfits alter column child_id drop not null;
-- Deleting a child no longer deletes outfits that were made under them.
alter table public.outfits drop constraint if exists outfits_child_id_fkey;
alter table public.outfits add constraint outfits_child_id_fkey foreign key (child_id) references public.children (id) on delete set null;
create index if not exists outfits_owner_idx on public.outfits (owner_id, created_at desc);

create or replace function public.owns_outfit(p_outfit uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.outfits o
    where o.id = p_outfit and (o.owner_id = auth.uid() or (o.child_id is not null and public.owns_child(o.child_id))))
$$;

drop policy if exists outfits_all on public.outfits;
create policy outfits_all on public.outfits for all to authenticated
  using (owner_id = auth.uid() or (child_id is not null and public.owns_child(child_id)))
  with check (owner_id = auth.uid() and (child_id is null or public.owns_child(child_id)));

-- An outfit may hold any piece from the same account's closet.
drop policy if exists outfit_items_all on public.outfit_items;
create policy outfit_items_all on public.outfit_items for all to authenticated
  using (public.owns_outfit(outfit_id))
  with check (
    public.owns_outfit(outfit_id)
    and exists (select 1 from public.inventory_items i where i.id = item_id and public.owns_child(i.child_id)));
