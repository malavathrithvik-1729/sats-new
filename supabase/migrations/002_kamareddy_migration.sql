-- SATSS Geographical Migration: Hyderabad -> Kamareddy, Telangana, India
-- Safe to run on an existing Supabase project. Uses UPSERT (ON CONFLICT DO UPDATE).

-- 1. Update Government Hospitals to verified Kamareddy facilities
insert into public.hospitals (id, name, address, lat, lng, type, is_government, beds_available, phone)
values
  ('GOV-H01', 'Government General Hospital, Kamareddy', 'Devunipally, Kamareddy, Telangana 503111', 18.3168, 78.3414, 'Government General Hospital', true, 48, '08468-220108'),
  ('GOV-H02', 'Mother & Child Hospital (MCH), Kamareddy', 'Near Government General Hospital, Kamareddy, Telangana 503111', 18.3176, 78.3438, 'District Hospital', true, 32, '08468-220112'),
  ('GOV-H03', 'Government Medical College, Kamareddy', 'Collectorate Road, Adloor, Kamareddy, Telangana 503111', 18.3342, 78.3465, 'Government Medical College', true, 60, '08468-220200'),
  ('GOV-H04', 'Primary Health Centre (PHC), Rajampet', 'Rajampet, Kamareddy District, Telangana 503111', 18.3085, 78.3264, 'Government General Hospital', true, 14, '08468-224108'),
  ('GOV-H05', 'Community Health Centre (CHC), Bhiknoor', 'NH-44 Road, Bhiknoor, Kamareddy District, Telangana 503101', 18.2345, 78.4192, 'Government Trauma Center', true, 22, '08468-245108')
on conflict (id) do update set
  name = excluded.name,
  address = excluded.address,
  lat = excluded.lat,
  lng = excluded.lng,
  type = excluded.type,
  is_government = excluded.is_government,
  beds_available = excluded.beds_available,
  phone = excluded.phone;

-- 2. Update Ambulance Fleet starting locations to Kamareddy
insert into public.ambulances (id, driver_name, driver_phone, status, lat, lng, assigned_case_id, vehicle_number, experience_years, rating, current_route_id, eta_minutes)
values
  ('AMB-101', 'Rajesh Kumar', '+91 98480 11201', 'available', 18.3228, 78.3352, null, 'TS-16-EG-1081', 7, 4.9, null, null),
  ('AMB-102', 'Srinivas Rao', '+91 98480 11202', 'available', 18.3295, 78.3484, null, 'TS-16-EG-1082', 5, 4.8, null, null),
  ('AMB-103', 'Venkatesh Reddy', '+91 98480 11203', 'available', 18.3134, 78.3396, null, 'TS-16-EG-1083', 9, 4.9, null, null),
  ('AMB-104', 'Mohammed Imran', '+91 98480 11204', 'offline', 18.3198, 78.3521, null, 'TS-16-EG-1084', 4, 4.7, null, null)
on conflict (id) do update set
  lat = excluded.lat,
  lng = excluded.lng,
  vehicle_number = excluded.vehicle_number;

-- 3. Update sample completed case to Kamareddy Bus Stand Circle
update public.emergency_cases
set
  user_location = 'Kamareddy Bus Stand Circle, NH-44 Approach',
  lat = 18.3219,
  lng = 78.3426,
  description = 'Minor two-wheeler skid near Bus Stand junction; rider conscious.',
  target_hospital_id = 'GOV-H01'
where id = 'SATSS-1001';
