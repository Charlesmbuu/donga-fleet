-- Traceable energy-use, distance, emissions estimates, and downtime records.

begin;

alter table public.motorcycles
  add column powertrain_type text not null default 'combustion'
    check (powertrain_type in ('combustion', 'electric', 'hybrid', 'other')),
  add column battery_capacity_kwh numeric(8,2)
    check (battery_capacity_kwh is null or battery_capacity_kwh > 0),
  add column battery_health_percent numeric(5,2)
    check (battery_health_percent is null or battery_health_percent between 0 and 100),
  add column battery_notes text
    check (battery_notes is null or char_length(battery_notes) <= 1000);

create table public.motorcycle_emission_factors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  energy_source text not null check (energy_source in ('petrol', 'diesel', 'electric', 'other')),
  unit text not null check (unit in ('litre', 'kwh', 'other')),
  kg_co2e_per_unit numeric(12,6) not null check (kg_co2e_per_unit >= 0),
  effective_from date not null,
  source_description text not null check (char_length(source_description) between 3 and 500),
  source_url text check (
    source_url is null
    or (char_length(source_url) <= 2000 and source_url ~ '^https?://')
  ),
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint motorcycle_emission_factor_unit_source_check check (
    (energy_source in ('petrol', 'diesel') and unit = 'litre')
    or (energy_source = 'electric' and unit = 'kwh')
    or energy_source = 'other'
  ),
  constraint motorcycle_emission_factor_version_unique
    unique (organization_id, energy_source, effective_from)
);

create table public.motorcycle_energy_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  motorcycle_id uuid not null,
  energy_source text not null check (energy_source in ('petrol', 'diesel', 'electric', 'other')),
  unit text not null check (unit in ('litre', 'kwh', 'other')),
  quantity_used numeric(12,3) not null check (quantity_used > 0),
  odometer_km integer not null check (odometer_km > 0),
  distance_km integer not null default 0 check (distance_km >= 0),
  recorded_at timestamptz not null default now(),
  charge_location text check (charge_location is null or char_length(charge_location) <= 200),
  notes text check (notes is null or char_length(notes) <= 1000),
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint motorcycle_energy_unit_source_check check (
    (energy_source in ('petrol', 'diesel') and unit = 'litre')
    or (energy_source = 'electric' and unit = 'kwh')
    or energy_source = 'other'
  ),
  constraint motorcycle_energy_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict
);

create table public.motorcycle_downtime_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  motorcycle_id uuid not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  reason text not null check (char_length(reason) between 3 and 1000),
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint motorcycle_downtime_dates_check
    check (ended_at is null or ended_at >= started_at),
  constraint motorcycle_downtime_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict
);

create table public.sustainability_initiatives (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 160),
  description text check (description is null or char_length(description) <= 2000),
  status text not null default 'planned'
    check (status in ('planned', 'in_progress', 'completed', 'cancelled')),
  started_on date,
  target_date date,
  completed_at timestamptz,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint sustainability_initiative_dates_check
    check (target_date is null or started_on is null or target_date >= started_on),
  constraint sustainability_initiative_completion_check
    check ((status = 'completed' and completed_at is not null) or status <> 'completed')
);

create index motorcycle_energy_records_by_motorcycle
  on public.motorcycle_energy_records (organization_id, motorcycle_id, recorded_at desc);
create index motorcycle_downtime_records_by_motorcycle
  on public.motorcycle_downtime_records (organization_id, motorcycle_id, started_at desc);
create unique index motorcycle_one_open_downtime
  on public.motorcycle_downtime_records (organization_id, motorcycle_id)
  where ended_at is null;
create index motorcycle_emission_factors_effective
  on public.motorcycle_emission_factors (organization_id, energy_source, effective_from desc);
create index sustainability_initiatives_status
  on public.sustainability_initiatives (organization_id, status, target_date);

alter table public.motorcycle_emission_factors enable row level security;
alter table public.motorcycle_energy_records enable row level security;
alter table public.motorcycle_downtime_records enable row level security;
alter table public.sustainability_initiatives enable row level security;

create policy "emission_factors_member_select"
  on public.motorcycle_emission_factors
  for select to authenticated
  using (public.is_organization_member(organization_id));
create policy "emission_factors_fleet_insert"
  on public.motorcycle_emission_factors
  for insert to authenticated
  with check (
    public.has_organization_permission(organization_id, 'manage_fleet')
    and recorded_by = auth.uid()
  );

create policy "energy_records_member_select"
  on public.motorcycle_energy_records
  for select to authenticated
  using (public.is_organization_member(organization_id));
create policy "energy_records_fleet_insert"
  on public.motorcycle_energy_records
  for insert to authenticated
  with check (
    public.has_organization_permission(organization_id, 'manage_fleet')
    and recorded_by = auth.uid()
  );

create policy "downtime_records_member_select"
  on public.motorcycle_downtime_records
  for select to authenticated
  using (public.is_organization_member(organization_id));
create policy "downtime_records_fleet_insert"
  on public.motorcycle_downtime_records
  for insert to authenticated
  with check (
    public.has_organization_permission(organization_id, 'manage_fleet')
    and recorded_by = auth.uid()
  );
create policy "downtime_records_fleet_update"
  on public.motorcycle_downtime_records
  for update to authenticated
  using (public.has_organization_permission(organization_id, 'manage_fleet'))
  with check (public.has_organization_permission(organization_id, 'manage_fleet'));

create policy "sustainability_initiatives_member_select"
  on public.sustainability_initiatives
  for select to authenticated
  using (public.is_organization_member(organization_id));
create policy "sustainability_initiatives_fleet_insert"
  on public.sustainability_initiatives
  for insert to authenticated
  with check (
    public.has_organization_permission(organization_id, 'manage_fleet')
    and recorded_by = auth.uid()
  );
create policy "sustainability_initiatives_fleet_update"
  on public.sustainability_initiatives
  for update to authenticated
  using (public.has_organization_permission(organization_id, 'manage_fleet'))
  with check (public.has_organization_permission(organization_id, 'manage_fleet'));

create or replace function public.record_motorcycle_energy_use()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_odometer integer;
  v_status text;
begin
  if not public.has_organization_permission(new.organization_id, 'manage_fleet') then
    raise exception 'Fleet management permission required';
  end if;

  select current_odometer_km, status
    into v_current_odometer, v_status
  from public.motorcycles
  where id = new.motorcycle_id
    and organization_id = new.organization_id
  for update;

  if not found or v_status in ('retired', 'lost', 'archived') then
    raise exception 'Active motorcycle not found';
  end if;

  if new.odometer_km <= v_current_odometer then
    raise exception 'Energy-use odometer must exceed the latest verified motorcycle reading';
  end if;

  new.distance_km := new.odometer_km - v_current_odometer;

  insert into public.motorcycle_odometer_readings (
    organization_id, motorcycle_id, recorded_at, odometer_km, notes, recorded_by
  ) values (
    new.organization_id, new.motorcycle_id, new.recorded_at, new.odometer_km,
    'Sustainability energy-use record', new.recorded_by
  );

  update public.motorcycles
  set current_odometer_km = new.odometer_km,
      updated_at = now()
  where id = new.motorcycle_id
    and organization_id = new.organization_id;

  return new;
end;
$$;

revoke execute on function public.record_motorcycle_energy_use() from public, anon, authenticated;
create trigger motorcycle_energy_records_odometer
  before insert on public.motorcycle_energy_records
  for each row execute function public.record_motorcycle_energy_use();

create view public.motorcycle_sustainability_monthly
with (security_invoker = true)
as
select
  record.organization_id,
  date_trunc('month', record.recorded_at)::date as month_start,
  record.motorcycle_id,
  motorcycle.registration_number,
  motorcycle.powertrain_type,
  record.energy_source,
  record.unit,
  sum(record.quantity_used)::numeric(14,3) as energy_used,
  sum(record.distance_km)::integer as distance_km,
  case
    when sum(record.distance_km) = 0 then null
    else round(100 * sum(record.quantity_used) / sum(record.distance_km), 3)
  end as energy_per_100_km,
  case
    when bool_and(factor.kg_co2e_per_unit is not null)
      then sum(record.quantity_used * factor.kg_co2e_per_unit)::numeric(14,3)
    else null
  end as estimated_emissions_kg_co2e
from public.motorcycle_energy_records record
join public.motorcycles motorcycle
  on motorcycle.id = record.motorcycle_id
  and motorcycle.organization_id = record.organization_id
left join lateral (
  select configured.kg_co2e_per_unit
  from public.motorcycle_emission_factors configured
  where configured.organization_id = record.organization_id
    and configured.energy_source = record.energy_source
    and configured.unit = record.unit
    and configured.effective_from <= record.recorded_at::date
  order by configured.effective_from desc
  limit 1
) factor on true
group by
  record.organization_id,
  date_trunc('month', record.recorded_at)::date,
  record.motorcycle_id,
  motorcycle.registration_number,
  motorcycle.powertrain_type,
  record.energy_source,
  record.unit;

grant select on public.motorcycle_emission_factors to authenticated;
grant select, insert on public.motorcycle_energy_records to authenticated;
grant select, insert, update on public.motorcycle_downtime_records to authenticated;
grant select, insert, update on public.sustainability_initiatives to authenticated;
grant select on public.motorcycle_sustainability_monthly to authenticated;

commit;
