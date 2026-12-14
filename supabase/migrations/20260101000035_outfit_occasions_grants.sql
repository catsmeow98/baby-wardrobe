-- The occasions table was made without access for signed-in users (newer projects don't grant it by default), so every
-- read and write was refused. Row-level security still limits each account to its own occasions.
grant select, insert, update, delete on public.outfit_occasions to authenticated;
