-- How far a child runs from the size chart, in inches of length (positive: they wear a smaller size than the chart says
-- for their length; negative: a bigger one). Set when the size on the child is chosen or confirmed, from their length
-- then; the forecast shifts by it so "next size" follows the size the parent set. Additive and safe to run twice.
alter table public.children add column if not exists fit_offset_in numeric;
