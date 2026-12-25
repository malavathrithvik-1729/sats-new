-- SATSS Incremental Migration: Real-Time Three-Device Support
-- Safe to run on an existing SATSS Supabase database (uses IF NOT EXISTS).

-- 1. Extend emergency_cases with route & ETA persistence
alter table public.emergency_cases
  add column if not exists selected_route_name text,
  add column if not exists remaining_distance_km double precision,
  add column if not exists eta_minutes integer;

-- 2. Extend ambulances with live route & ETA tracking
alter table public.ambulances
  add column if not exists current_route_id text,
  add column if not exists eta_minutes integer;

-- 3. Performance indexes for real-time queries
create index if not exists idx_emergency_cases_status on public.emergency_cases(status);
create index if not exists idx_emergency_cases_created_at on public.emergency_cases(created_at desc);
create index if not exists idx_messages_case_id_created on public.messages(case_id, created_at asc);
create index if not exists idx_vehicles_case_id on public.vehicles(case_id);
create index if not exists idx_ambulances_status on public.ambulances(status);

-- 4. Seed Verified Government Hospitals ONLY (idempotent)
insert into public.hospitals (id, name, address, lat, lng, type, is_government, beds_available, phone)
values
  ('GOV-H01', 'Osmania General Hospital', 'Afzal Gunj, Hyderabad, Telangana 500012', 17.3753, 78.4744, 'Government General Hospital', true, 42, '040-24600146'),
  ('GOV-H02', 'Gandhi Government Hospital', 'Musheerabad, Secunderabad, Telangana 500003', 17.4241, 78.5042, 'Government Medical College', true, 35, '040-27505566'),
  ('GOV-H03', 'Nizam’s Institute of Medical Sciences (NIMS)', 'Punjagutta, Hyderabad, Telangana 500082', 17.4216, 78.4517, 'Government Trauma Center', true, 18, '040-23489000'),
  ('GOV-H04', 'District Hospital King Koti', 'King Koti Rd, Abids, Hyderabad, Telangana 500001', 17.3887, 78.4797, 'District Hospital', true, 27, '040-24756199'),
  ('GOV-H05', 'Government Fever Hospital (Nallakunta)', 'Nallakunta, Hyderabad, Telangana 500044', 17.3965, 78.5098, 'Government General Hospital', true, 54, '040-27662111')
on conflict (id) do nothing;

-- 5. Seed Initial Ambulance Fleet (idempotent)
insert into public.ambulances (id, driver_name, driver_phone, status, lat, lng, assigned_case_id, vehicle_number, experience_years, rating, current_route_id, eta_minutes)
values
  ('AMB-101', 'Rajesh Kumar', '+91 98480 11201', 'available', 17.3960, 78.4680, null, 'TS-09-EG-1081', 7, 4.9, null, null),
  ('AMB-102', 'Srinivas Rao', '+91 98480 11202', 'available', 17.4120, 78.4950, null, 'TS-09-EG-1082', 5, 4.8, null, null),
  ('AMB-103', 'Venkatesh Reddy', '+91 98480 11203', 'available', 17.3720, 78.5020, null, 'TS-09-EG-1083', 9, 4.9, null, null),
  ('AMB-104', 'Mohammed Imran', '+91 98480 11204', 'offline', 17.4050, 78.4450, null, 'TS-09-EG-1084', 4, 4.7, null, null)
on conflict (id) do nothing;

-- 6. Seed Default System Status row
insert into public.system_status (id, database_connected, driver_sessions, user_sessions, map_service, weather_service, notification_sim)
values ('main', true, 3, 1, 'Operational', 'Simulated Fallback', 'Active')
on conflict (id) do nothing;

-- 7. Ensure Realtime publication covers all required tables
do $$
begin
  alter publication supabase_realtime add table public.hospitals;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.system_status;
exception when duplicate_object then null;
end $$;
