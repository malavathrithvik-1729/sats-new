-- Smart Ambulance Traffic Signal System (SATSS) - Supabase Schema
-- Run this SQL in your Supabase SQL Editor to enable real-time cloud persistence.

create table if not exists public.hospitals (
  id text primary key,
  name text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  type text not null,
  is_government boolean not null default true,
  beds_available integer default 0,
  phone text
);

create table if not exists public.ambulances (
  id text primary key,
  driver_name text not null,
  driver_phone text not null,
  status text not null check (status in ('available', 'busy', 'offline')),
  lat double precision not null,
  lng double precision not null,
  assigned_case_id text,
  vehicle_number text not null,
  experience_years integer default 5,
  rating double precision default 4.8
);

create table if not exists public.emergency_cases (
  id text primary key,
  user_location text not null,
  lat double precision not null,
  lng double precision not null,
  victims integer not null default 1,
  description text not null,
  status text not null check (status in (
    'NEW', 'Assigned', 'Route selected', 'Journey started',
    'Approaching location', 'Reached emergency location',
    'Patient onboard', 'Hospital reached', 'Completed'
  )),
  assigned_ambulance_id text references public.ambulances(id),
  target_hospital_id text references public.hospitals(id),
  selected_route_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vehicles (
  id text primary key,
  lat double precision not null,
  lng double precision not null,
  route_id text,
  notification_status text not null default 'Pending' check (
    notification_status in ('Pending', 'Sent', 'Delivered', 'Acknowledged', 'Not connected')
  ),
  notification_time timestamptz,
  ack_time timestamptz,
  ambulance_id text,
  case_id text
);

create table if not exists public.messages (
  id text primary key,
  case_id text not null references public.emergency_cases(id) on delete cascade,
  sender text not null check (sender in ('user', 'driver', 'system')),
  sender_name text not null,
  text text not null,
  status text not null default 'sent' check (status in ('sent', 'delivered', 'read')),
  created_at timestamptz not null default now()
);

create table if not exists public.system_status (
  id text primary key default 'main',
  database_connected boolean default true,
  driver_sessions integer default 4,
  user_sessions integer default 1,
  map_service text default 'Operational',
  weather_service text default 'Simulated Fallback',
  notification_sim text default 'Active',
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (permissive demo policies - tighten for production)
alter table public.hospitals enable row level security;
alter table public.ambulances enable row level security;
alter table public.emergency_cases enable row level security;
alter table public.vehicles enable row level security;
alter table public.messages enable row level security;
alter table public.system_status enable row level security;

create policy "Allow public read hospitals" on public.hospitals for select using (true);
create policy "Allow public read ambulances" on public.ambulances for select using (true);
create policy "Allow public write ambulances" on public.ambulances for all using (true);
create policy "Allow public all cases" on public.emergency_cases for all using (true);
create policy "Allow public all vehicles" on public.vehicles for all using (true);
create policy "Allow public all messages" on public.messages for all using (true);
create policy "Allow public all system_status" on public.system_status for all using (true);

-- Enable Realtime replication
alter publication supabase_realtime add table public.emergency_cases;
alter publication supabase_realtime add table public.ambulances;
alter publication supabase_realtime add table public.vehicles;
alter publication supabase_realtime add table public.messages;
