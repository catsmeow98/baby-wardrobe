-- Outfit builder: pieces laid out on a board, occasions the account names, weather, and any number of children (or none).
-- Additive only, safe to run twice.

-- Where each piece sits on the board, as fractions of the board (0 to 1): left, top, and width. Empty = laid out by the
-- app. sort_order is the stacking order (later on top).
alter table public.outfit_items add column if not exists pos_x real check (pos_x is null or pos_x between -0.5 and 1.5);
alter table public.outfit_items add column if not exists pos_y real check (pos_y is null or pos_y between -0.5 and 1.5);
alter table public.outfit_items add column if not exists pos_w real check (pos_w is null or pos_w between 0.05 and 1.5);

-- Occasions the account names (Daycare, Outing, …), in its own order.
create table if not exists public.outfit_occasions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists outfit_occasions_name_idx on public.outfit_occasions (owner_id, lower(btrim(name)));
alter table public.outfit_occasions enable row level security;
drop policy if exists outfit_occasions_all on public.outfit_occasions;
create policy outfit_occasions_all on public.outfit_occasions for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- An outfit's occasion (removing the occasion keeps the outfit), weather, and who it is for (none = anyone).
alter table public.outfits add column if not exists occasion_id uuid references public.outfit_occasions (id) on delete set null;
alter table public.outfits add column if not exists weather text check (weather is null or weather in ('warm', 'cold', 'any'));
alter table public.outfits add column if not exists child_ids uuid[] not null default '{}';
