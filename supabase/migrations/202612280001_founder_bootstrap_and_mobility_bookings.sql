begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_record_id uuid;
begin
  if tg_op = 'DELETE' then
    v_org_id := (to_jsonb(old)->>'organization_id')::uuid;
    v_record_id := (to_jsonb(old)->>'id')::uuid;
  else
    v_org_id := (to_jsonb(new)->>'organization_id')::uuid;
    v_record_id := (to_jsonb(new)->>'id')::uuid;
  end if;

  insert into public.audit_logs (
    organization_id, actor_id, action, table_name, record_id, old_data, new_data
  ) values (
    v_org_id,
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    v_record_id,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else null end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create table private.organization_bootstrap_authorization (
  singleton boolean primary key default true check (singleton),
  authorized_user_id uuid not null references auth.users(id) on delete restrict,
  organization_id uuid references public.organizations(id) on delete restrict,
  initialized_at timestamptz,
  constraint organization_bootstrap_state_check check (
    (organization_id is null and initialized_at is null)
    or (organization_id is not null and initialized_at is not null)
  )
);

revoke all on private.organization_bootstrap_authorization
  from public, anon, authenticated;

create function private.booking_access_code_digest(p_access_code text)
returns bytea
language plpgsql
security definer
stable
set search_path = pg_catalog, private
as $$
declare
  v_extension_schema name;
  v_digest bytea;
begin
  select namespace.nspname into v_extension_schema
  from pg_extension extension
  join pg_namespace namespace on namespace.oid = extension.extnamespace
  where extension.extname = 'pgcrypto';
  if v_extension_schema is null then
    raise exception 'The pgcrypto extension is required for private booking access';
  end if;

  execute format('select %I.digest($1, $2)', v_extension_schema)
    into v_digest
    using lower(p_access_code), 'sha256';
  return v_digest;
end;
$$;
revoke all on function private.booking_access_code_digest(text)
  from public, anon, authenticated;

create or replace function public.bootstrap_dongafleet_organization()
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_authorization private.organization_bootstrap_authorization%rowtype;
  v_organization_id uuid;
  v_founder_role_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in with the authorized founder account';
  end if;

  select * into v_authorization
  from private.organization_bootstrap_authorization
  where singleton
  for update;

  if not found or v_authorization.authorized_user_id <> auth.uid() then
    raise exception 'This account is not authorized to initialize DongaFleet';
  end if;

  if v_authorization.initialized_at is not null then
    if exists (
      select 1
      from public.organization_memberships membership
      join public.roles role on role.id = membership.role_id
      where membership.organization_id = v_authorization.organization_id
        and membership.user_id = auth.uid()
        and membership.status = 'active'
        and role.is_founder
    ) then
      return v_authorization.organization_id;
    end if;
    raise exception 'DongaFleet bootstrap was already consumed; ask an existing founder to restore access';
  end if;

  insert into public.organizations (name, slug)
  values ('DongaFleet', 'dongafleet')
  on conflict (slug) do nothing
  returning id into v_organization_id;

  if v_organization_id is null then
    select id into strict v_organization_id
    from public.organizations
    where slug = 'dongafleet'
    for update;
  end if;

  insert into public.roles (organization_id, key, name, is_founder)
  values (v_organization_id, 'founder', 'Founder', true)
  on conflict (organization_id, key)
  do update set name = 'Founder', is_founder = true
  returning id into v_founder_role_id;

  insert into public.role_permissions (role_id, permission_id)
  select v_founder_role_id, permission.id
  from public.permissions permission
  on conflict do nothing;

  insert into public.organization_memberships (
    organization_id, user_id, role_id, status
  ) values (
    v_organization_id, auth.uid(), v_founder_role_id, 'active'
  )
  on conflict (organization_id, user_id)
  do update set
    role_id = excluded.role_id,
    status = 'active',
    updated_at = now();

  update private.organization_bootstrap_authorization
  set organization_id = v_organization_id,
      initialized_at = clock_timestamp()
  where singleton;

  return v_organization_id;
end;
$$;

revoke all on function public.bootstrap_dongafleet_organization()
  from public, anon;
grant execute on function public.bootstrap_dongafleet_organization()
  to authenticated;

alter table public.service_requests
  drop constraint service_requests_status_check;

alter table public.service_requests
  add column booking_reference text,
  add column mobility_booking boolean not null default false,
  add column pickup_location text,
  add column destination text,
  add column assigned_rider_id uuid,
  add column motorcycle_id uuid,
  add column completed_at timestamptz,
  add constraint service_requests_status_check check (
    status in (
      'new','triaged','assigned','assignment_declined','accepted',
      'in_progress','completed','closed','cancelled'
    )
  ),
  add constraint service_requests_booking_reference_unique
    unique (booking_reference),
  add constraint service_requests_assigned_rider_org_fkey
    foreign key (assigned_rider_id, organization_id)
    references public.riders(id, organization_id) on delete restrict,
  add constraint service_requests_motorcycle_org_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles(id, organization_id) on delete restrict,
  add constraint service_requests_pickup_length check (
    pickup_location is null or char_length(pickup_location) between 2 and 300
  ),
  add constraint service_requests_destination_length check (
    destination is null or char_length(destination) between 2 and 300
  ),
  add constraint service_requests_completed_at_check check (
    (status = 'completed' and completed_at is not null)
    or (status <> 'completed' and (completed_at is null or status = 'closed'))
  ) not valid;

create index service_requests_assigned_rider_status
  on public.service_requests (organization_id, assigned_rider_id, status, created_at desc)
  where assigned_rider_id is not null;
create unique index service_requests_one_active_job_per_rider
  on public.service_requests (organization_id, assigned_rider_id)
  where assigned_rider_id is not null
    and status in ('assigned','accepted','in_progress');
create unique index service_requests_one_active_job_per_motorcycle
  on public.service_requests (organization_id, motorcycle_id)
  where motorcycle_id is not null
    and status in ('assigned','accepted','in_progress');

create table private.service_booking_access (
  service_request_id uuid primary key
    references public.service_requests(id) on delete cascade,
  access_code_hash bytea not null unique
    check (octet_length(access_code_hash) = 32),
  created_at timestamptz not null default now()
);

revoke all on private.service_booking_access from public, anon, authenticated;

create table public.service_booking_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  service_request_id uuid not null,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  submitted_at timestamptz not null default now(),
  constraint service_booking_feedback_once unique (service_request_id),
  constraint service_booking_feedback_request_org_fkey
    foreign key (service_request_id, organization_id)
    references public.service_requests(id, organization_id) on delete restrict
);

alter table public.service_booking_feedback enable row level security;
create trigger audit_service_booking_feedback
  after insert or update or delete on public.service_booking_feedback
  for each row execute function public.write_audit_log();
create policy "service_booking_feedback_manager_select"
  on public.service_booking_feedback
  for select to authenticated
  using (
    public.is_organization_founder(organization_id)
    or public.has_organization_permission(organization_id, 'manage_growth')
  );
revoke all on public.service_booking_feedback from public, anon, authenticated;
grant select on public.service_booking_feedback to authenticated;

create or replace function public.create_public_mobility_booking(
  p_service_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_pickup_location text,
  p_destination text,
  p_request_details text,
  p_access_code text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, private, extensions
as $$
declare
  v_organization_id uuid := public.get_published_business_organization();
  v_customer_id uuid;
  v_request_id uuid;
  v_booking_reference text;
  v_access_hash bytea;
  v_category text;
begin
  if p_access_code is null or p_access_code !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'A valid one-time booking access code is required';
  end if;
  if char_length(trim(coalesce(p_request_details, ''))) not between 10 and 2000 then
    raise exception 'Describe the service request in 10 to 2000 characters';
  end if;
  if char_length(trim(coalesce(p_pickup_location, ''))) not between 2 and 300
    or char_length(trim(coalesce(p_destination, ''))) not between 2 and 300 then
    raise exception 'Enter pickup and destination details';
  end if;

  select service.category into v_category
  from public.service_catalog service
  where service.id = p_service_id
    and service.organization_id = v_organization_id
    and service.status = 'active'
    and service.is_published
    and service.category in ('motorcycle_transport', 'delivery');

  if not found then
    raise exception 'The selected mobility service is not currently available';
  end if;

  v_access_hash := private.booking_access_code_digest(p_access_code);

  select request.booking_reference into v_booking_reference
  from private.service_booking_access access
  join public.service_requests request
    on request.id = access.service_request_id
  where access.access_code_hash = v_access_hash;

  if v_booking_reference is not null then
    return v_booking_reference;
  end if;

  v_customer_id := public.ensure_growth_customer(
    v_organization_id, p_full_name, p_email, p_phone
  );

  loop
    v_booking_reference := 'DFB-' || to_char(current_date, 'YYMM') || '-'
      || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
    exit when not exists (
      select 1 from public.service_requests
      where booking_reference = v_booking_reference
    );
  end loop;

  insert into public.service_requests (
    organization_id,
    customer_id,
    service_id,
    request_details,
    booking_reference,
    mobility_booking,
    pickup_location,
    destination
  ) values (
    v_organization_id,
    v_customer_id,
    p_service_id,
    trim(p_request_details),
    v_booking_reference,
    true,
    trim(p_pickup_location),
    trim(p_destination)
  )
  returning id into v_request_id;

  insert into private.service_booking_access (service_request_id, access_code_hash)
  values (v_request_id, v_access_hash);

  insert into public.growth_activity (
    organization_id, subject_type, subject_id, new_status, note
  ) values (
    v_organization_id,
    'service_request',
    v_request_id,
    'new',
    'Mobility booking submitted through public booking flow'
  );

  return v_booking_reference;
end;
$$;

revoke all on function public.create_public_mobility_booking(
  uuid,text,text,text,text,text,text,text
) from public;
grant execute on function public.create_public_mobility_booking(
  uuid,text,text,text,text,text,text,text
) to anon, authenticated;

create or replace function public.lookup_public_mobility_booking(
  p_booking_reference text,
  p_access_code text
)
returns jsonb
language plpgsql
security definer
stable
set search_path = pg_catalog, public, private, extensions
as $$
declare
  v_booking jsonb;
begin
  if p_booking_reference is null
    or char_length(trim(p_booking_reference)) not between 8 and 40
    or p_access_code is null
    or p_access_code !~ '^[0-9a-fA-F]{64}$' then
    return null;
  end if;

  select jsonb_build_object(
    'booking_reference', request.booking_reference,
    'service_name', service.name,
    'category', service.category,
    'status', request.status,
    'pickup_location', request.pickup_location,
    'destination', request.destination,
    'request_details', request.request_details,
    'created_at', request.created_at,
    'completed_at', request.completed_at
  )
  into v_booking
  from public.service_requests request
  join public.service_catalog service
    on service.id = request.service_id
    and service.organization_id = request.organization_id
  join private.service_booking_access access
    on access.service_request_id = request.id
  where upper(request.booking_reference) = upper(trim(p_booking_reference))
    and access.access_code_hash = private.booking_access_code_digest(p_access_code);

  return v_booking;
end;
$$;

revoke all on function public.lookup_public_mobility_booking(text,text)
  from public;
grant execute on function public.lookup_public_mobility_booking(text,text)
  to anon, authenticated;

create or replace function public.cancel_public_mobility_booking(
  p_booking_reference text,
  p_access_code text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private, extensions
as $$
declare
  v_request public.service_requests%rowtype;
begin
  if p_booking_reference is null or p_access_code is null
    or p_access_code !~ '^[0-9a-fA-F]{64}$' then
    return false;
  end if;

  select request.* into v_request
  from public.service_requests request
  join private.service_booking_access access
    on access.service_request_id = request.id
  where upper(request.booking_reference) = upper(trim(p_booking_reference))
    and access.access_code_hash = private.booking_access_code_digest(p_access_code)
  for update of request;

  if not found or v_request.status not in ('new','triaged','assigned','assignment_declined') then
    return false;
  end if;

  update public.service_requests
  set status = 'cancelled',
      assigned_to = null,
      assigned_rider_id = null,
      motorcycle_id = null,
      updated_at = now()
  where id = v_request.id;

  if v_request.assigned_rider_id is not null then
    update public.riders
    set availability = 'available',
        updated_at = now()
    where id = v_request.assigned_rider_id
      and organization_id = v_request.organization_id;
  end if;

  insert into public.growth_activity (
    organization_id, subject_type, subject_id, previous_status, new_status, note
  ) values (
    v_request.organization_id,
    'service_request',
    v_request.id,
    v_request.status,
    'cancelled',
    'Cancelled by customer using booking access code'
  );

  return true;
end;
$$;

revoke all on function public.cancel_public_mobility_booking(text,text)
  from public;
grant execute on function public.cancel_public_mobility_booking(text,text)
  to anon, authenticated;

create or replace function public.submit_public_mobility_feedback(
  p_booking_reference text,
  p_access_code text,
  p_rating smallint,
  p_comment text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_request public.service_requests%rowtype;
  v_feedback_id uuid;
begin
  if p_access_code is null or p_access_code !~ '^[0-9a-fA-F]{64}$'
    or p_rating not between 1 and 5
    or char_length(coalesce(p_comment, '')) > 1000 then
    raise exception 'Check the feedback details';
  end if;

  select request.* into v_request
  from public.service_requests request
  join private.service_booking_access access
    on access.service_request_id = request.id
  where upper(request.booking_reference) = upper(trim(p_booking_reference))
    and access.access_code_hash = private.booking_access_code_digest(p_access_code)
    and request.status in ('completed','closed')
    and request.completed_at is not null
  for update of request;

  if not found then
    raise exception 'Completed booking not found or access code is incorrect';
  end if;

  insert into public.service_booking_feedback (
    organization_id, service_request_id, rating, comment
  ) values (
    v_request.organization_id,
    v_request.id,
    p_rating,
    nullif(trim(p_comment), '')
  )
  returning id into v_feedback_id;

  return v_feedback_id;
end;
$$;

revoke all on function public.submit_public_mobility_feedback(text,text,smallint,text)
  from public;
grant execute on function public.submit_public_mobility_feedback(text,text,smallint,text)
  to anon, authenticated;

create or replace function public.assign_mobility_booking_to_rider(
  p_service_request_id uuid,
  p_rider_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.service_requests%rowtype;
  v_rider public.riders%rowtype;
  v_motorcycle_id uuid;
begin
  select * into v_request
  from public.service_requests
  where id = p_service_request_id
  for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  if not (
    public.is_organization_founder(v_request.organization_id)
    or public.has_organization_permission(v_request.organization_id, 'manage_growth')
  ) then
    raise exception 'Booking dispatch permission required';
  end if;
  if v_request.status not in ('new','triaged','assignment_declined') then
    raise exception 'Only a new, triaged, or declined booking can be assigned';
  end if;
  if not v_request.mobility_booking then
    raise exception 'This request is not a motorcycle mobility booking';
  end if;

  select * into v_rider
  from public.riders rider
  where rider.id = p_rider_id
    and rider.organization_id = v_request.organization_id
    and rider.status = 'active'
    and rider.availability = 'available'
    and rider.profile_id is not null
  for update;
  if not found or not exists (
    select 1 from public.organization_memberships membership
    where membership.organization_id = v_request.organization_id
      and membership.user_id = v_rider.profile_id
      and membership.status = 'active'
  ) then
    raise exception 'Choose an active rider linked to an active organization account';
  end if;

  select assignment.motorcycle_id into v_motorcycle_id
  from public.rider_assignments assignment
  join public.motorcycles motorcycle
    on motorcycle.id = assignment.motorcycle_id
    and motorcycle.organization_id = assignment.organization_id
  where assignment.organization_id = v_request.organization_id
    and assignment.rider_id = v_rider.id
    and assignment.status = 'active'
    and motorcycle.status = 'active'
  for update of motorcycle;
  if v_motorcycle_id is null then
    raise exception 'The selected rider needs an active motorcycle assignment';
  end if;

  update public.service_requests
  set status = 'assigned',
      assigned_to = v_rider.profile_id,
      assigned_rider_id = v_rider.id,
      motorcycle_id = v_motorcycle_id,
      updated_at = now()
  where id = v_request.id;

  update public.riders
  set availability = 'assigned',
      updated_at = now()
  where id = v_rider.id
    and organization_id = v_request.organization_id;

  insert into public.growth_activity (
    organization_id, subject_type, subject_id, previous_status, new_status,
    actor_id, note
  ) values (
    v_request.organization_id, 'service_request', v_request.id,
    v_request.status, 'assigned', auth.uid(),
    'Assigned to rider ' || v_rider.id::text || ' and motorcycle ' || v_motorcycle_id::text
  );
end;
$$;

revoke all on function public.assign_mobility_booking_to_rider(uuid,uuid)
  from public, anon;
grant execute on function public.assign_mobility_booking_to_rider(uuid,uuid)
  to authenticated;

create or replace function public.get_my_mobility_bookings()
returns table (
  service_request_id uuid,
  booking_reference text,
  service_name text,
  category text,
  status text,
  pickup_location text,
  destination text,
  request_details text,
  motorcycle_registration text,
  created_at timestamptz,
  completed_at timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  select
    request.id,
    request.booking_reference,
    service.name,
    service.category,
    request.status,
    request.pickup_location,
    request.destination,
    request.request_details,
    motorcycle.registration_number,
    request.created_at,
    request.completed_at
  from public.service_requests request
  join public.service_catalog service
    on service.id = request.service_id
    and service.organization_id = request.organization_id
  left join public.motorcycles motorcycle
    on motorcycle.id = request.motorcycle_id
    and motorcycle.organization_id = request.organization_id
  where request.assigned_to = auth.uid()
    and request.assigned_rider_id is not null
    and public.is_organization_member(request.organization_id)
  order by request.created_at desc
  limit 100;
$$;

revoke all on function public.get_my_mobility_bookings()
  from public, anon;
grant execute on function public.get_my_mobility_bookings()
  to authenticated;

create or replace function public.respond_to_mobility_booking(
  p_service_request_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.service_requests%rowtype;
  v_next_status text;
begin
  if auth.uid() is null then
    raise exception 'Sign in as the assigned rider';
  end if;

  select * into v_request
  from public.service_requests
  where id = p_service_request_id
    and assigned_to = auth.uid()
  for update;
  if not found or v_request.status <> 'assigned' then
    raise exception 'Assigned booking not found or no longer awaiting response';
  end if;

  v_next_status := case when p_accept then 'accepted' else 'assignment_declined' end;
  update public.service_requests
  set status = v_next_status,
      updated_at = now()
  where id = v_request.id;

  if not p_accept then
    update public.riders
    set availability = 'available',
        updated_at = now()
    where id = v_request.assigned_rider_id
      and organization_id = v_request.organization_id;
  end if;

  insert into public.growth_activity (
    organization_id, subject_type, subject_id, previous_status, new_status,
    actor_id, note
  ) values (
    v_request.organization_id, 'service_request', v_request.id,
    v_request.status, v_next_status, auth.uid(),
    case when p_accept then 'Rider accepted the booking'
      else 'Rider declined the booking; operations can reassign it' end
  );
end;
$$;

revoke all on function public.respond_to_mobility_booking(uuid,boolean)
  from public, anon;
grant execute on function public.respond_to_mobility_booking(uuid,boolean)
  to authenticated;

create or replace function public.update_my_mobility_booking(
  p_service_request_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.service_requests%rowtype;
  v_completed_at timestamptz;
begin
  if p_status not in ('in_progress','completed') then
    raise exception 'Choose a supported rider job status';
  end if;

  select * into v_request
  from public.service_requests
  where id = p_service_request_id
    and assigned_to = auth.uid()
  for update;
  if not found
    or (v_request.status = 'accepted' and p_status <> 'in_progress')
    or (v_request.status = 'in_progress' and p_status <> 'completed')
    or v_request.status not in ('accepted','in_progress') then
    raise exception 'Invalid rider booking status transition';
  end if;

  if p_status = 'completed' then
    v_completed_at := clock_timestamp();
  end if;

  update public.service_requests
  set status = p_status,
      completed_at = v_completed_at,
      updated_at = now()
  where id = v_request.id;

  if p_status = 'completed' then
    update public.riders
    set availability = 'available',
        updated_at = now()
    where id = v_request.assigned_rider_id
      and organization_id = v_request.organization_id;
  end if;

  insert into public.growth_activity (
    organization_id, subject_type, subject_id, previous_status, new_status,
    actor_id, note
  ) values (
    v_request.organization_id, 'service_request', v_request.id,
    v_request.status, p_status, auth.uid(), 'Rider updated booking lifecycle'
  );
end;
$$;

revoke all on function public.update_my_mobility_booking(uuid,text)
  from public, anon;
grant execute on function public.update_my_mobility_booking(uuid,text)
  to authenticated;

alter table public.service_requests
  add constraint service_requests_mobility_assignment_check check (
    (assigned_rider_id is null and motorcycle_id is null)
    or (assigned_rider_id is not null and motorcycle_id is not null and assigned_to is not null)
  );

create policy "service_requests_assigned_rider_select"
  on public.service_requests
  for select to authenticated
  using (
    assigned_to = auth.uid()
    and assigned_rider_id is not null
    and public.is_organization_member(organization_id)
  );

revoke all on function public.update_service_request_status(uuid,text,uuid,text)
  from public, anon;

create or replace function public.update_service_request_status(
  p_request_id uuid,
  p_status text,
  p_assigned_to uuid default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.service_requests%rowtype;
  v_allowed boolean;
begin
  select * into v_request
  from public.service_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Service request not found';
  end if;
  if not (
    public.is_organization_founder(v_request.organization_id)
    or public.has_organization_permission(v_request.organization_id, 'manage_growth')
  ) then
    raise exception 'Growth management permission required';
  end if;

  if v_request.mobility_booking
    and p_status in ('assigned','accepted','in_progress','completed') then
    raise exception 'Use the mobility dispatch and rider workflow for this booking';
  end if;

  v_allowed := case v_request.status
    when 'new' then p_status in ('triaged','cancelled')
    when 'triaged' then p_status in ('assigned','in_progress','closed','cancelled')
    when 'assigned' then p_status in ('triaged','in_progress','cancelled')
    when 'assignment_declined' then p_status in ('triaged','cancelled')
    when 'accepted' then p_status in ('triaged','cancelled')
    when 'in_progress' then p_status in ('completed','triaged','cancelled')
    when 'completed' then p_status = 'closed'
    else false
  end;
  if not v_allowed then
    raise exception 'Invalid service request status transition: % to %',
      v_request.status, p_status;
  end if;
  if v_request.mobility_booking then
    if p_assigned_to is not null then
      raise exception 'Assign mobility jobs using assign_mobility_booking_to_rider';
    end if;
  else
    if p_status = 'assigned' and p_assigned_to is null then
      raise exception 'Choose an active organization member before assigning this request';
    end if;
    if p_assigned_to is not null and not exists (
      select 1 from public.organization_memberships membership
      where membership.organization_id = v_request.organization_id
        and membership.user_id = p_assigned_to
        and membership.status = 'active'
    ) then
      raise exception 'The assignee must be an active organization member';
    end if;
  end if;

  update public.service_requests
  set status = p_status,
      assigned_to = case when v_request.mobility_booking
        then null else coalesce(p_assigned_to, assigned_to) end,
      assigned_rider_id = case when v_request.mobility_booking
        then null else assigned_rider_id end,
      motorcycle_id = case when v_request.mobility_booking
        then null else motorcycle_id end,
      completed_at = case
        when p_status = 'completed' then coalesce(completed_at, now())
        when p_status = 'closed' then completed_at
        else null
      end,
      updated_at = now()
  where id = p_request_id;

  if v_request.mobility_booking
    and v_request.assigned_rider_id is not null then
    update public.riders
    set availability = 'available',
        updated_at = now()
    where id = v_request.assigned_rider_id
      and organization_id = v_request.organization_id;
  end if;

  insert into public.growth_activity (
    organization_id, subject_type, subject_id, previous_status, new_status,
    actor_id, note
  ) values (
    v_request.organization_id, 'service_request', p_request_id,
    v_request.status, p_status, auth.uid(), nullif(trim(p_note), '')
  );
end;
$$;

grant execute on function public.update_service_request_status(uuid,text,uuid,text)
  to authenticated;

alter table public.financial_transactions
  add column source_service_request_id uuid,
  add constraint financial_transactions_source_service_request_unique
    unique (source_service_request_id),
  add constraint financial_transactions_source_service_request_org_fkey
    foreign key (source_service_request_id, organization_id)
    references public.service_requests(id, organization_id) on delete restrict;

create or replace function public.record_completed_booking_revenue(
  p_service_request_id uuid,
  p_amount numeric,
  p_currency text,
  p_payment_method text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.service_requests%rowtype;
  v_transaction_id uuid;
  v_existing_amount numeric;
  v_existing_currency text;
  v_existing_payment_method text;
begin
  select * into v_request
  from public.service_requests
  where id = p_service_request_id
  for update;

  if not found
    or not v_request.mobility_booking
    or v_request.status not in ('completed','closed')
    or v_request.completed_at is null then
    raise exception 'Only a completed mobility booking can be linked to revenue';
  end if;
  if not public.has_organization_permission(
    v_request.organization_id, 'create_transactions'
  ) then
    raise exception 'Transaction creation permission required';
  end if;
  if p_payment_method not in ('cash','mpesa','bank') then
    raise exception 'Choose the actual cash, M-Pesa, or bank channel received';
  end if;

  select id, amount, currency, payment_method
  into v_transaction_id, v_existing_amount, v_existing_currency, v_existing_payment_method
  from public.financial_transactions
  where source_service_request_id = v_request.id;
  if v_transaction_id is not null then
    if v_existing_amount is distinct from p_amount
      or v_existing_currency is distinct from p_currency
      or v_existing_payment_method is distinct from p_payment_method then
      raise exception 'A different pending transaction is already linked to this booking';
    end if;
    return v_transaction_id;
  end if;

  v_transaction_id := public.submit_financial_transaction(
    v_request.organization_id,
    'other_revenue',
    p_amount,
    p_currency,
    p_payment_method,
    'Completed mobility booking ' || v_request.booking_reference,
    coalesce(v_request.completed_at, v_request.updated_at),
    null,
    v_request.assigned_rider_id,
    v_request.motorcycle_id,
    null,
    v_request.booking_reference,
    null,
    null,
    null
  );

  update public.financial_transactions
  set source_service_request_id = v_request.id
  where id = v_transaction_id;

  return v_transaction_id;
end;
$$;

revoke all on function public.record_completed_booking_revenue(uuid,numeric,text,text)
  from public, anon;
grant execute on function public.record_completed_booking_revenue(uuid,numeric,text,text)
  to authenticated;

grant select on public.service_booking_feedback to authenticated;

commit;
