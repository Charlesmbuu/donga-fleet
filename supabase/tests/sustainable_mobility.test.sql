begin;

create extension if not exists pgtap;

insert into public.organizations (id, name, slug)
values (
  'e8000000-0000-4000-8000-000000000001',
  'Sustainability Test',
  'sustainability-test'
);

insert into public.roles (id, organization_id, key, name, is_founder)
values
  ('e8100000-0000-4000-8000-000000000001','e8000000-0000-4000-8000-000000000001','founder','Founder',true),
  ('e8100000-0000-4000-8000-000000000002','e8000000-0000-4000-8000-000000000001','viewer','Viewer',false);

insert into auth.users (id, aud, role, email)
values
  ('e8200000-0000-4000-8000-000000000001','authenticated','authenticated','founder@sustainability.test'),
  ('e8200000-0000-4000-8000-000000000002','authenticated','authenticated','viewer@sustainability.test'),
  ('e8200000-0000-4000-8000-000000000003','authenticated','authenticated','outsider@sustainability.test');

insert into public.organization_memberships (organization_id, user_id, role_id, status)
values
  ('e8000000-0000-4000-8000-000000000001','e8200000-0000-4000-8000-000000000001','e8100000-0000-4000-8000-000000000001','active'),
  ('e8000000-0000-4000-8000-000000000001','e8200000-0000-4000-8000-000000000002','e8100000-0000-4000-8000-000000000002','active');

insert into public.role_permissions (role_id, permission_id)
select 'e8100000-0000-4000-8000-000000000001', id
from public.permissions
where key = 'manage_fleet'
on conflict do nothing;

insert into public.motorcycles (
  id, organization_id, registration_number, current_odometer_km
)
values (
  'e8300000-0000-4000-8000-000000000001',
  'e8000000-0000-4000-8000-000000000001',
  'SUS-TEST-001',
  100
);

select plan(7);

set local role authenticated;
set local request.jwt.claim.sub = 'e8200000-0000-4000-8000-000000000001';

insert into public.motorcycle_energy_records (
  organization_id, motorcycle_id, energy_source, unit, quantity_used,
  odometer_km, recorded_by
)
values (
  'e8000000-0000-4000-8000-000000000001',
  'e8300000-0000-4000-8000-000000000001',
  'petrol',
  'litre',
  4,
  200,
  'e8200000-0000-4000-8000-000000000001'
);

select is(
  (select distance_km from public.motorcycle_energy_records limit 1),
  100,
  'energy record distance is derived from the verified prior odometer'
);

select is(
  (
    select energy_per_100_km
    from public.motorcycle_sustainability_monthly
    where motorcycle_id = 'e8300000-0000-4000-8000-000000000001'
  ),
  4::numeric,
  'fuel consumption per 100 km uses recorded quantity and distance'
);

select is(
  (
    select estimated_emissions_kg_co2e
    from public.motorcycle_sustainability_monthly
    where motorcycle_id = 'e8300000-0000-4000-8000-000000000001'
  ),
  null::numeric,
  'emissions remain unavailable without a configured factor'
);

insert into public.motorcycle_emission_factors (
  organization_id, energy_source, unit, kg_co2e_per_unit,
  effective_from, source_description, recorded_by
)
values (
  'e8000000-0000-4000-8000-000000000001',
  'petrol',
  'litre',
  2.31,
  current_date,
  'Test-only emissions factor',
  'e8200000-0000-4000-8000-000000000001'
);

insert into public.motorcycle_energy_records (
  organization_id, motorcycle_id, energy_source, unit, quantity_used,
  odometer_km, recorded_by
)
values (
  'e8000000-0000-4000-8000-000000000001',
  'e8300000-0000-4000-8000-000000000001',
  'petrol',
  'litre',
  5,
  300,
  'e8200000-0000-4000-8000-000000000001'
);

select is(
  (
    select energy_per_100_km
    from public.motorcycle_sustainability_monthly
    where motorcycle_id = 'e8300000-0000-4000-8000-000000000001'
  ),
  4.5::numeric,
  'monthly consumption aggregates energy and distance before calculating efficiency'
);

select is(
  (
    select estimated_emissions_kg_co2e
    from public.motorcycle_sustainability_monthly
    where motorcycle_id = 'e8300000-0000-4000-8000-000000000001'
  ),
  20.79::numeric,
  'emissions estimate uses the effective documented factor'
);

select is(
  (select current_odometer_km from public.motorcycles
   where id = 'e8300000-0000-4000-8000-000000000001'),
  300,
  'recording energy use advances the motorcycle odometer atomically'
);

set local request.jwt.claim.sub = 'e8200000-0000-4000-8000-000000000003';

select is(
  (select count(*)::integer from public.motorcycle_sustainability_monthly),
  0,
  'an outsider cannot read sustainability records'
);

select * from finish();
rollback;
