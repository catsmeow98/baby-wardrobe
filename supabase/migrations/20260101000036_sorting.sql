-- Sorting pieces (moving up, packing away, unpacking): "Remind me later" is saved per piece to the account, so it carries
-- across phone and computer and comes back on its own date. A prompt only shows pieces that aren't snoozed, so new pieces
-- bring it back sooner.
create table if not exists public.item_snoozes (
  item_id uuid not null references public.inventory_items (id) on delete cascade,
  kind text not null check (kind in ('sort', 'unpack')),
  until timestamptz not null,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (item_id, kind)
);

alter table public.item_snoozes enable row level security;
drop policy if exists item_snoozes_all on public.item_snoozes;
create policy item_snoozes_all on public.item_snoozes for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
grant select, insert, update, delete on public.item_snoozes to authenticated;

-- "Outgrown" is no longer a status (it reads as "got rid of it"). Pieces marked Outgrown are still with the family: Stored.
update public.inventory_items set status = 'stored' where status = 'outgrown';
