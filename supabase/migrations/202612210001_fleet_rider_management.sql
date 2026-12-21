-- Fleet and rider operations with organization-safe relationships.

begin;

insert into public.permissions (key, description) values
  ('manage_fleet','Create and update motorcycles and maintenance records'),
  ('manage_riders','Create and update riders, assignments, and attendance')
on conflict (key) do nothing;

alter table public.motorcycles
  drop constraint if exists motorcycles_status_check;
alter table public.motorcycles
  add constraint motorcycles_status_check
  check (status in ('active','maintenance','idle','retired','lost','archived'));
alter table public.motorcycles
  add column if not exists acquisition_cost numeric(14,2)
    check (acquisition_cost is null or acquisition_cost >= 0),
  add column if not exists acquisition_currency char(3) not null default 'KES'
    check (acquisition_currency ~ '^[A-Z]{3}$'),
  add column if not exists acquired_on date,
  add column if not exists current_odometer_km integer not null default 0
    check (current_odometer_km >= 0);

alter table public.riders
  drop constraint if exists riders_status_check;
alter table public.riders
  add constraint riders_status_check
  check (status in ('active','suspended','inactive','archived'));
alter table public.riders
  add column if not exists availability text not null default 'available'
    check (availability in ('available','assigned','unavailable','on_leave'));

alter table public.motorcycles
  add constraint motorcycles_id_organization_unique unique (id, organization_id);
alter table public.riders
  add constraint riders_id_organization_unique unique (id, organization_id);
alter table public.stakeholders
  add constraint stakeholders_id_organization_unique unique (id, organization_id);

alter table public.rider_assignments
  drop constraint if exists rider_assignments_rider_id_fkey,
  drop constraint if exists rider_assignments_motorcycle_id_fkey;
alter table public.rider_assignments
  add constraint rider_assignments_rider_organization_fkey
    foreign key (rider_id, organization_id)
    references public.riders (id, organization_id) on delete restrict,
  add constraint rider_assignments_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict;

alter table public.ownership_records
  drop constraint if exists ownership_records_motorcycle_id_fkey,
  drop constraint if exists ownership_records_stakeholder_id_fkey;
alter table public.ownership_records
  add constraint ownership_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict,
  add constraint ownership_stakeholder_organization_fkey
    foreign key (stakeholder_id, organization_id)
    references public.stakeholders (id, organization_id) on delete restrict;

alter table public.financial_transactions
  drop constraint if exists financial_transactions_motorcycle_id_fkey,
  drop constraint if exists financial_transactions_stakeholder_id_fkey;
alter table public.financial_transactions
  add column if not exists rider_id uuid,
  add constraint financial_transactions_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict,
  add constraint financial_transactions_stakeholder_organization_fkey
    foreign key (stakeholder_id, organization_id)
    references public.stakeholders (id, organization_id) on delete restrict,
  add constraint financial_transactions_rider_organization_fkey
    foreign key (rider_id, organization_id)
    references public.riders (id, organization_id) on delete restrict;

create table public.motorcycle_odometer_readings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  motorcycle_id uuid not null,
  recorded_at timestamptz not null default now(),
  odometer_km integer not null check (odometer_km >= 0),
  notes text,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint motorcycle_odometer_reading_unique unique (organization_id, motorcycle_id, recorded_at),
  constraint odometer_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict
);

create table public.motorcycle_maintenance_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  motorcycle_id uuid not null,
  service_type text not null check (char_length(service_type) between 2 and 100),
  description text,
  serviced_at date not null default current_date,
  odometer_km integer check (odometer_km is null or odometer_km >= 0),
  cost numeric(14,2) check (cost is null or cost >= 0),
  cost_currency char(3) not null default 'KES' check (cost_currency ~ '^[A-Z]{3}$'),
  provider text,
  next_service_due_odometer integer
    check (next_service_due_odometer is null or next_service_due_odometer >= 0),
  status text not null default 'completed'
    check (status in ('scheduled','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint maintenance_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict
);

create table public.motorcycle_compliance_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  motorcycle_id uuid not null,
  record_type text not null check (record_type in ('insurance','license')),
  provider text,
  reference_number text,
  issued_on date,
  expires_on date not null,
  document_path text,
  status text not null default 'active'
    check (status in ('active','expired','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint compliance_dates_valid check (issued_on is null or expires_on >= issued_on),
  constraint compliance_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict
);

create table public.rider_agreements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rider_id uuid not null,
  title text not null check (char_length(title) between 2 and 180),
  terms text,
  effective_date date not null,
  expiry_date date,
  status text not null default 'draft'
    check (status in ('draft','active','suspended','terminated')),
  document_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rider_agreement_dates_valid
    check (expiry_date is null or expiry_date >= effective_date),
  constraint rider_agreement_rider_organization_fkey
    foreign key (rider_id, organization_id)
    references public.riders (id, organization_id) on delete restrict
);

create table public.rider_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rider_id uuid not null,
  name text not null,
  document_type text not null check (char_length(document_type) between 2 and 80),
  storage_object_path text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (storage_object_path),
  constraint rider_document_rider_organization_fkey
    foreign key (rider_id, organization_id)
    references public.riders (id, organization_id) on delete restrict
);

create table public.rider_attendance (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rider_id uuid not null,
  attendance_date date not null default current_date,
  status text not null check (status in ('present','absent','late','excused')),
  notes text,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint rider_attendance_daily_unique unique (organization_id, rider_id, attendance_date),
  constraint rider_attendance_rider_organization_fkey
    foreign key (rider_id, organization_id)
    references public.riders (id, organization_id) on delete restrict
);

create table public.rider_incidents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rider_id uuid not null,
  motorcycle_id uuid,
  occurred_at timestamptz not null default now(),
  incident_type text not null check (char_length(incident_type) between 2 and 100),
  description text not null check (char_length(description) between 2 and 4000),
  severity text not null default 'low' check (severity in ('low','medium','high','critical')),
  status text not null default 'open' check (status in ('open','investigating','resolved','closed')),
  recorded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rider_incident_rider_organization_fkey
    foreign key (rider_id, organization_id)
    references public.riders (id, organization_id) on delete restrict,
  constraint rider_incident_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict
);

create unique index rider_assignments_one_active_per_rider
  on public.rider_assignments (organization_id, rider_id)
  where status = 'active';
create unique index rider_assignments_one_active_per_motorcycle
  on public.rider_assignments (organization_id, motorcycle_id)
  where status = 'active';
create unique index ownership_records_no_duplicate_active_owner
  on public.ownership_records (organization_id, motorcycle_id, stakeholder_id, effective_from)
  where status = 'active';
create index motorcycle_odometer_readings_latest
  on public.motorcycle_odometer_readings (organization_id, motorcycle_id, recorded_at desc);
create index motorcycle_maintenance_records_recent
  on public.motorcycle_maintenance_records (organization_id, motorcycle_id, serviced_at desc);
create index motorcycle_compliance_records_expiry
  on public.motorcycle_compliance_records (organization_id, expires_on);
create index rider_agreements_by_rider
  on public.rider_agreements (organization_id, rider_id, effective_date desc);
create index rider_documents_by_rider
  on public.rider_documents (organization_id, rider_id, created_at desc);
create index rider_attendance_by_rider
  on public.rider_attendance (organization_id, rider_id, attendance_date desc);
create index rider_incidents_by_rider
  on public.rider_incidents (organization_id, rider_id, occurred_at desc);
create index financial_transactions_by_rider
  on public.financial_transactions (organization_id, rider_id, occurred_at desc)
  where rider_id is not null;

alter table public.motorcycle_odometer_readings enable row level security;
alter table public.motorcycle_maintenance_records enable row level security;
alter table public.motorcycle_compliance_records enable row level security;
alter table public.rider_agreements enable row level security;
alter table public.rider_documents enable row level security;
alter table public.rider_attendance enable row level security;
alter table public.rider_incidents enable row level security;

create policy "odometer_member_select" on public.motorcycle_odometer_readings
  for select to authenticated using (public.is_organization_member(organization_id));
drop policy if exists "odometer_fleet_insert" on public.motorcycle_odometer_readings;
drop policy if exists "assignments_writer_insert" on public.rider_assignments;
drop policy if exists "assignments_writer_update" on public.rider_assignments;

create policy "maintenance_member_select" on public.motorcycle_maintenance_records
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "maintenance_fleet_insert" on public.motorcycle_maintenance_records
  for insert to authenticated with check (public.has_organization_permission(organization_id,'manage_fleet'));
create policy "maintenance_fleet_update" on public.motorcycle_maintenance_records
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_fleet'))
  with check (public.has_organization_permission(organization_id,'manage_fleet'));

create policy "compliance_member_select" on public.motorcycle_compliance_records
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "compliance_fleet_insert" on public.motorcycle_compliance_records
  for insert to authenticated with check (public.has_organization_permission(organization_id,'manage_fleet'));
create policy "compliance_fleet_update" on public.motorcycle_compliance_records
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_fleet'))
  with check (public.has_organization_permission(organization_id,'manage_fleet'));

create policy "rider_agreements_member_select" on public.rider_agreements
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "rider_agreements_manager_insert" on public.rider_agreements
  for insert to authenticated with check (public.has_organization_permission(organization_id,'manage_riders'));
create policy "rider_agreements_manager_update" on public.rider_agreements
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_riders'))
  with check (public.has_organization_permission(organization_id,'manage_riders'));

create policy "rider_documents_member_select" on public.rider_documents
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "rider_documents_manager_insert" on public.rider_documents
  for insert to authenticated with check (
    public.has_organization_permission(organization_id,'manage_riders')
    and uploaded_by = auth.uid()
  );

create policy "rider_attendance_member_select" on public.rider_attendance
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "rider_attendance_manager_insert" on public.rider_attendance
  for insert to authenticated with check (
    public.has_organization_permission(organization_id,'manage_riders')
    and recorded_by = auth.uid()
  );
create policy "rider_attendance_manager_update" on public.rider_attendance
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_riders'))
  with check (public.has_organization_permission(organization_id,'manage_riders'));

create policy "rider_incidents_member_select" on public.rider_incidents
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "rider_incidents_manager_insert" on public.rider_incidents
  for insert to authenticated with check (
    public.has_organization_permission(organization_id,'manage_riders')
    and recorded_by = auth.uid()
  );
create policy "rider_incidents_manager_update" on public.rider_incidents
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_riders'))
  with check (public.has_organization_permission(organization_id,'manage_riders'));

create or replace function public.enforce_motorcycle_ownership_total()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_total numeric(7,2);
begin
  if new.status <> 'active' then
    return new;
  end if;

  perform 1
  from public.motorcycles
  where id = new.motorcycle_id
    and organization_id = new.organization_id
  for update;

  select coalesce(sum(ownership_percentage), 0)
  into v_existing_total
  from public.ownership_records current_record
  where current_record.organization_id = new.organization_id
    and current_record.motorcycle_id = new.motorcycle_id
    and current_record.status = 'active'
    and current_record.id is distinct from new.id
    and daterange(
      current_record.effective_from,
      coalesce(current_record.effective_to, 'infinity'::date),
      '[]'
    ) && daterange(
      new.effective_from,
      coalesce(new.effective_to, 'infinity'::date),
      '[]'
    );

  if v_existing_total + new.ownership_percentage > 100 then
    raise exception 'Active ownership percentages cannot exceed 100%% for overlapping dates';
  end if;

  return new;
end;
$$;

create trigger motorcycle_ownership_total_guard
before insert or update on public.ownership_records
for each row execute function public.enforce_motorcycle_ownership_total();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger motorcycles_set_updated_at
before update on public.motorcycles
for each row execute function public.set_updated_at();
create trigger riders_set_updated_at
before update on public.riders
for each row execute function public.set_updated_at();
create trigger ownership_records_set_updated_at
before update on public.ownership_records
for each row execute function public.set_updated_at();
create trigger motorcycle_maintenance_set_updated_at
before update on public.motorcycle_maintenance_records
for each row execute function public.set_updated_at();
create trigger motorcycle_compliance_set_updated_at
before update on public.motorcycle_compliance_records
for each row execute function public.set_updated_at();
create trigger rider_agreements_set_updated_at
before update on public.rider_agreements
for each row execute function public.set_updated_at();
create trigger rider_incidents_set_updated_at
before update on public.rider_incidents
for each row execute function public.set_updated_at();

create or replace function public.prevent_archiving_assigned_assets()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'archived' and old.status <> 'archived' then
    if tg_table_name = 'motorcycles' and exists (
      select 1 from public.rider_assignments
      where organization_id = new.organization_id
        and motorcycle_id = new.id
        and status = 'active'
    ) then
      raise exception 'End the active rider assignment before archiving this motorcycle';
    end if;

    if tg_table_name = 'riders' and exists (
      select 1 from public.rider_assignments
      where organization_id = new.organization_id
        and rider_id = new.id
        and status = 'active'
    ) then
      raise exception 'End the active motorcycle assignment before archiving this rider';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.prevent_invalid_asset_assignment_state()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'motorcycles'
    and new.status not in ('active', 'idle')
    and exists (
      select 1 from public.rider_assignments
      where organization_id = new.organization_id
        and motorcycle_id = new.id
        and status = 'active'
    ) then
    raise exception 'End the active rider assignment before changing this motorcycle status';
  end if;

  if tg_table_name = 'riders' then
    if new.status <> 'active' and exists (
      select 1 from public.rider_assignments
      where organization_id = new.organization_id
        and rider_id = new.id
        and status = 'active'
    ) then
      raise exception 'End the active motorcycle assignment before changing this rider status';
    end if;

    if (new.availability = 'assigned') is distinct from exists (
      select 1 from public.rider_assignments
      where organization_id = new.organization_id
        and rider_id = new.id
        and status = 'active'
    ) then
      raise exception 'Rider availability must match the active assignment history';
    end if;
  end if;

  return new;
end;
$$;

create trigger motorcycle_archive_assignment_guard
before update of status on public.motorcycles
for each row execute function public.prevent_archiving_assigned_assets();
create trigger rider_archive_assignment_guard
before update of status on public.riders
for each row execute function public.prevent_archiving_assigned_assets();
create trigger motorcycle_assignment_state_guard
before update of status on public.motorcycles
for each row execute function public.prevent_invalid_asset_assignment_state();
create trigger rider_assignment_state_guard
before update of status, availability on public.riders
for each row execute function public.prevent_invalid_asset_assignment_state();

update public.riders r
set availability = 'assigned'
where exists (
  select 1 from public.rider_assignments a
  where a.organization_id = r.organization_id
    and a.rider_id = r.id
    and a.status = 'active'
);
update public.riders r
set availability = 'available'
where r.availability = 'assigned'
  and not exists (
    select 1 from public.rider_assignments a
    where a.organization_id = r.organization_id
      and a.rider_id = r.id
      and a.status = 'active'
  );

create policy "rider_documents_storage_select"
on storage.objects for select to authenticated
using (
  bucket_id = 'organization-documents'
  and exists (
    select 1
    from public.rider_documents d
    where d.storage_object_path = storage.objects.name
      and public.is_organization_member(d.organization_id)
  )
);
create policy "rider_documents_storage_insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'organization-documents'
  and array_length(storage.foldername(name), 1) = 3
  and (storage.foldername(name))[2] = 'riders'
  and exists (
    select 1
    from public.riders r
    where r.organization_id = (storage.foldername(name))[1]::uuid
      and r.id = (storage.foldername(name))[3]::uuid
      and public.has_organization_permission(r.organization_id, 'manage_riders')
  )
);
create policy "rider_documents_storage_delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'organization-documents'
  and array_length(storage.foldername(name), 1) = 3
  and (storage.foldername(name))[2] = 'riders'
  and exists (
    select 1
    from public.riders r
    where r.organization_id = (storage.foldername(name))[1]::uuid
      and r.id = (storage.foldername(name))[3]::uuid
      and public.has_organization_permission(r.organization_id, 'manage_riders')
  )
);

create or replace function public.record_motorcycle_odometer(
  p_organization_id uuid,
  p_motorcycle_id uuid,
  p_odometer_km integer,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_odometer integer;
  v_motorcycle_status text;
  v_reading_id uuid;
begin
  if not public.has_organization_permission(p_organization_id, 'manage_fleet') then
    raise exception 'Fleet management permission required';
  end if;

  if p_odometer_km < 0 then
    raise exception 'Odometer reading cannot be negative';
  end if;

  select current_odometer_km, status
  into v_current_odometer, v_motorcycle_status
  from public.motorcycles
  where id = p_motorcycle_id and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'Motorcycle not found';
  end if;
  if v_motorcycle_status = 'archived' then
    raise exception 'Archived motorcycles cannot receive odometer readings';
  end if;
  if p_odometer_km < v_current_odometer then
    raise exception 'Odometer reading cannot be lower than the current reading';
  end if;

  insert into public.motorcycle_odometer_readings (
    organization_id, motorcycle_id, odometer_km, notes, recorded_by
  ) values (
    p_organization_id, p_motorcycle_id, p_odometer_km, nullif(trim(p_notes), ''), auth.uid()
  ) returning id into v_reading_id;

  update public.motorcycles
  set current_odometer_km = p_odometer_km, updated_at = now()
  where id = p_motorcycle_id and organization_id = p_organization_id;

  return v_reading_id;
end;
$$;

revoke execute on function public.record_motorcycle_odometer(uuid,uuid,integer,text) from public, anon;
grant execute on function public.record_motorcycle_odometer(uuid,uuid,integer,text) to authenticated;

create or replace function public.archive_motorcycle(
  p_organization_id uuid,
  p_motorcycle_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_organization_permission(p_organization_id, 'manage_fleet') then
    raise exception 'Fleet management permission required';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_organization_id::text));
  perform 1
  from public.motorcycles
  where id = p_motorcycle_id and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'Motorcycle not found';
  end if;

  if exists (
    select 1 from public.rider_assignments
    where organization_id = p_organization_id
      and motorcycle_id = p_motorcycle_id
      and status = 'active'
  ) and not public.has_organization_permission(p_organization_id, 'manage_riders') then
    raise exception 'Rider management permission required to archive an assigned motorcycle';
  end if;

  with ended_assignments as (
    update public.rider_assignments
    set assigned_to = now(), status = 'ended'
    where organization_id = p_organization_id
      and motorcycle_id = p_motorcycle_id
      and status = 'active'
    returning rider_id
  )
  update public.riders
  set availability = 'available', updated_at = now()
  where organization_id = p_organization_id
    and status = 'active'
    and availability = 'assigned'
    and id in (select rider_id from ended_assignments);

  update public.motorcycles
  set status = 'archived', updated_at = now()
  where id = p_motorcycle_id and organization_id = p_organization_id;

  if not found then
    raise exception 'Motorcycle not found';
  end if;
end;
$$;

revoke execute on function public.archive_motorcycle(uuid,uuid) from public, anon;
grant execute on function public.archive_motorcycle(uuid,uuid) to authenticated;

create or replace function public.archive_rider(
  p_organization_id uuid,
  p_rider_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_organization_permission(p_organization_id, 'manage_riders') then
    raise exception 'Rider management permission required';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_organization_id::text));
  perform 1
  from public.riders
  where id = p_rider_id and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'Rider not found';
  end if;

  if exists (
    select 1 from public.rider_assignments
    where organization_id = p_organization_id
      and rider_id = p_rider_id
      and status = 'active'
  ) and not public.has_organization_permission(p_organization_id, 'manage_fleet') then
    raise exception 'Fleet management permission required to archive an assigned rider';
  end if;

  update public.rider_assignments
  set assigned_to = now(), status = 'ended'
  where organization_id = p_organization_id
    and rider_id = p_rider_id
    and status = 'active';

  update public.riders
  set status = 'archived', availability = 'unavailable', updated_at = now()
  where id = p_rider_id and organization_id = p_organization_id;

  if not found then
    raise exception 'Rider not found';
  end if;
end;
$$;

revoke execute on function public.archive_rider(uuid,uuid) from public, anon;
grant execute on function public.archive_rider(uuid,uuid) to authenticated;

create or replace function public.end_rider_assignment(
  p_organization_id uuid,
  p_rider_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_organization_permission(p_organization_id, 'manage_riders')
    or not public.has_organization_permission(p_organization_id, 'manage_fleet') then
    raise exception 'Fleet and rider management permissions required';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_organization_id::text));
  perform 1
  from public.riders
  where id = p_rider_id and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'Rider not found';
  end if;

  update public.rider_assignments
  set assigned_to = now(), status = 'ended'
  where organization_id = p_organization_id
    and rider_id = p_rider_id
    and status = 'active';

  if not found then
    raise exception 'Active rider assignment not found';
  end if;

  update public.riders
  set availability = 'available', updated_at = now()
  where id = p_rider_id and organization_id = p_organization_id;
end;
$$;

revoke execute on function public.end_rider_assignment(uuid,uuid) from public, anon;
grant execute on function public.end_rider_assignment(uuid,uuid) to authenticated;

create or replace function public.assign_motorcycle_to_rider(
  p_organization_id uuid,
  p_rider_id uuid,
  p_motorcycle_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rider_status text;
  v_motorcycle_status text;
  v_assignment_id uuid;
begin
  if not public.has_organization_permission(p_organization_id, 'manage_riders')
    or not public.has_organization_permission(p_organization_id, 'manage_fleet') then
    raise exception 'Fleet and rider management permissions required';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_organization_id::text));

  select status into v_rider_status
  from public.riders
  where id = p_rider_id and organization_id = p_organization_id
  for update;
  if not found or v_rider_status != 'active' then
    raise exception 'Rider not found or inactive';
  end if;

  select status into v_motorcycle_status
  from public.motorcycles
  where id = p_motorcycle_id and organization_id = p_organization_id
  for update;
  if not found or v_motorcycle_status not in ('active','idle') then
    raise exception 'Motorcycle not found or unavailable';
  end if;

  with ended_assignments as (
    update public.rider_assignments
    set assigned_to = now(), status = 'ended'
    where organization_id = p_organization_id
      and status = 'active'
      and (rider_id = p_rider_id or motorcycle_id = p_motorcycle_id)
    returning rider_id
  )
  update public.riders
  set availability = 'available', updated_at = now()
  where organization_id = p_organization_id
    and availability = 'assigned'
    and id <> p_rider_id
    and id in (select rider_id from ended_assignments);

  insert into public.rider_assignments (
    organization_id, rider_id, motorcycle_id, status
  ) values (
    p_organization_id, p_rider_id, p_motorcycle_id, 'active'
  ) returning id into v_assignment_id;

  update public.riders
  set availability = 'assigned', updated_at = now()
  where id = p_rider_id and organization_id = p_organization_id;

  return v_assignment_id;
end;
$$;

revoke execute on function public.assign_motorcycle_to_rider(uuid,uuid,uuid) from public, anon;
grant execute on function public.assign_motorcycle_to_rider(uuid,uuid,uuid) to authenticated;

do $$
declare
  founder_role record;
begin
  for founder_role in
    select id from public.roles where is_founder
  loop
    insert into public.role_permissions (role_id, permission_id)
    select founder_role.id, p.id
    from public.permissions p
    where p.key in ('manage_fleet','manage_riders')
    on conflict do nothing;
  end loop;
end;
$$;

do $$
declare
  audit_table text;
begin
  foreach audit_table in array array[
    'motorcycle_odometer_readings','motorcycle_maintenance_records',
    'motorcycle_compliance_records','rider_agreements','rider_documents',
    'rider_attendance','rider_incidents'
  ]
  loop
    execute format(
      'create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',
      audit_table,
      audit_table
    );
  end loop;
end;
$$;

commit;
