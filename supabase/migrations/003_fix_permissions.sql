-- SATSS Permissions Fix for Supabase (Clears 401 Unauthorized on REST & Realtime)
-- Run this in your Supabase SQL Editor once.

grant usage on schema public to anon, authenticated;

grant select on public.hospitals to anon, authenticated;
grant select, insert, update, delete on public.ambulances to anon, authenticated;
grant select, insert, update, delete on public.emergency_cases to anon, authenticated;
grant select, insert, update, delete on public.vehicles to anon, authenticated;
grant select, insert, update, delete on public.messages to anon, authenticated;
grant select, insert, update, delete on public.system_status to anon, authenticated;

-- Reset and ensure clean RLS policies for the simulation
drop policy if exists "Allow public read hospitals" on public.hospitals;
drop policy if exists "Allow public read ambulances" on public.ambulances;
drop policy if exists "Allow public write ambulances" on public.ambulances;
drop policy if exists "Allow public all cases" on public.emergency_cases;
drop policy if exists "Allow public all vehicles" on public.vehicles;
drop policy if exists "Allow public all messages" on public.messages;
drop policy if exists "Allow public all system_status" on public.system_status;

alter table public.hospitals enable row level security;
alter table public.ambulances enable row level security;
alter table public.emergency_cases enable row level security;
alter table public.vehicles enable row level security;
alter table public.messages enable row level security;
alter table public.system_status enable row level security;

create policy "Allow public read hospitals" on public.hospitals for select to anon, authenticated using (true);
create policy "Allow public all ambulances" on public.ambulances for all to anon, authenticated using (true) with check (true);
create policy "Allow public all cases" on public.emergency_cases for all to anon, authenticated using (true) with check (true);
create policy "Allow public all vehicles" on public.vehicles for all to anon, authenticated using (true) with check (true);
create policy "Allow public all messages" on public.messages for all to anon, authenticated using (true) with check (true);
create policy "Allow public all system_status" on public.system_status for all to anon, authenticated using (true) with check (true);
