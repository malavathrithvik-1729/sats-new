-- SATSS Exact Kamareddy Fleet & Hospitals (2 Hospitals + 3 Ambulances)
-- 1. First upsert the 2 target Government Hospitals so FK reassignment succeeds
insert into public.hospitals (id, name, address, lat, lng, type, is_government, beds_available, phone)
values
  ('GOV-H01', 'Government Area Hospital, Kamareddy', 'Kamareddy Town, Telangana 503111', 18.32278280254398, 78.3374715842639, 'Government General Hospital', true, 48, '08468-220108'),
  ('GOV-H02', 'Government Medical College, Kamareddy', 'Adloor, Kamareddy, Telangana 503111', 18.333859703137854, 78.35327189676102, 'Government Medical College', true, 60, '08468-220200')
on conflict (id) do update set
  name = excluded.name,
  address = excluded.address,
  lat = excluded.lat,
  lng = excluded.lng,
  type = excluded.type,
  is_government = true;

-- 2. Reassign any existing emergency_cases referencing old hospitals/ambulances
update public.emergency_cases
set target_hospital_id = 'GOV-H01'
where target_hospital_id not in ('GOV-H01', 'GOV-H02');

update public.emergency_cases
set assigned_ambulance_id = null
where assigned_ambulance_id not in ('AMB-101', 'AMB-102', 'AMB-103');

-- 3. Remove extra hospitals & ambulances safely
delete from public.hospitals where id not in ('GOV-H01', 'GOV-H02');
delete from public.ambulances where id not in ('AMB-101', 'AMB-102', 'AMB-103');

-- 4. Upsert the exact 3 ambulances in Kamareddy
insert into public.ambulances (id, driver_name, driver_phone, status, lat, lng, assigned_case_id, vehicle_number, experience_years, rating, current_route_id, eta_minutes)
values
  ('AMB-101', 'Rajesh Kumar', '+91 98480 11201', 'available', 18.322590167570482, 78.32572999587136, null, 'TS-16-EG-1081', 7, 4.9, null, null),
  ('AMB-102', 'Srinivas Rao', '+91 98480 11202', 'available', 18.32885259008248, 78.34047229433035, null, 'TS-16-EG-1082', 5, 4.8, null, null),
  ('AMB-103', 'Venkatesh Reddy', '+91 98480 11203', 'available', 18.315008634734404, 78.33676068756857, null, 'TS-16-EG-1083', 9, 4.9, null, null)
on conflict (id) do update set
  lat = excluded.lat,
  lng = excluded.lng,
  status = 'available',
  assigned_case_id = null;
