begin;

insert into public.permissions (key, description)
values (
  'manage_growth',
  'Manage public service listings, customers, service requests, partnerships, and recruitment'
)
on conflict (key) do update set description = excluded.description;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key = 'manage_growth'
where r.is_founder
on conflict do nothing;

create table public.public_business_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 160),
  tagline text,
  summary text not null check (char_length(summary) between 10 and 1200),
  contact_email text,
  contact_phone text,
  is_published boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint public_business_contact_present check (
    contact_email is not null or contact_phone is not null
  ),
  constraint public_business_email_valid check (
    contact_email is null
    or (char_length(contact_email) <= 254 and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
  ),
  constraint public_business_phone_valid check (
    contact_phone is null or char_length(contact_phone) between 7 and 40
  )
);

create unique index public_business_one_published_profile
  on public.public_business_profiles (is_published)
  where is_published;

create table public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  category text not null check (category in (
    'motorcycle_transport',
    'delivery',
    'fleet_services',
    'maintenance',
    'corporate_partnership',
    'other'
  )),
  summary text not null check (char_length(summary) between 10 and 600),
  service_details text,
  status text not null default 'draft' check (status in ('draft','active','paused','archived')),
  is_published boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_details_length check (
    service_details is null or char_length(service_details) <= 2000
  ),
  constraint service_catalog_org_id_unique unique (id, organization_id)
);

create table public.public_customer_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 160),
  email text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_contact_present check (email is not null or phone is not null),
  constraint customer_email_valid check (
    email is null or (char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
  ),
  constraint customer_phone_valid check (
    phone is null or char_length(phone) between 7 and 40
  ),
  constraint public_customer_org_id_unique unique (id, organization_id)
);

create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  service_id uuid not null,
  request_details text not null check (char_length(request_details) between 10 and 2000),
  status text not null default 'new'
    check (status in ('new','triaged','assigned','in_progress','completed','closed','cancelled')),
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_request_customer_org_fkey
    foreign key (customer_id, organization_id)
    references public.public_customer_records(id, organization_id) on delete restrict,
  constraint service_request_service_org_fkey
    foreign key (service_id, organization_id)
    references public.service_catalog(id, organization_id) on delete restrict,
  constraint service_request_id_org_unique unique (id, organization_id)
);

create table public.partnership_enquiries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  organization_name text not null check (char_length(organization_name) between 2 and 180),
  contact_name text not null check (char_length(contact_name) between 2 and 160),
  email text,
  phone text,
  enquiry text not null check (char_length(enquiry) between 10 and 2000),
  status text not null default 'new' check (status in ('new','reviewing','approved','rejected','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint partnership_contact_present check (email is not null or phone is not null),
  constraint partnership_email_valid check (
    email is null or (char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
  ),
  constraint partnership_phone_valid check (
    phone is null or char_length(phone) between 7 and 40
  )
);

create table public.rider_recruitment_applications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 160),
  email text,
  phone text,
  license_number text,
  years_experience smallint check (years_experience is null or years_experience between 0 and 60),
  availability text,
  application_note text,
  status text not null default 'new'
    check (status in ('new','screening','shortlisted','interview','accepted','rejected','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rider_application_contact_present check (email is not null or phone is not null),
  constraint rider_application_email_valid check (
    email is null or (char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
  ),
  constraint rider_application_phone_valid check (
    phone is null or char_length(phone) between 7 and 40
  ),
  constraint rider_application_license_length check (
    license_number is null or char_length(license_number) <= 120
  ),
  constraint rider_application_availability_length check (
    availability is null or char_length(availability) <= 500
  ),
  constraint rider_application_note_length check (
    application_note is null or char_length(application_note) <= 2000
  )
);

create table public.growth_activity (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  subject_type text not null check (subject_type in (
    'service_request','partnership_enquiry','rider_application'
  )),
  subject_id uuid not null,
  previous_status text,
  new_status text not null,
  actor_id uuid references auth.users(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create index service_catalog_org_status
  on public.service_catalog (organization_id, status, is_published);
create index public_customer_records_org_created
  on public.public_customer_records (organization_id, created_at desc);
create index service_requests_org_status
  on public.service_requests (organization_id, status, created_at desc);
create index partnership_enquiries_org_status
  on public.partnership_enquiries (organization_id, status, created_at desc);
create index rider_applications_org_status
  on public.rider_recruitment_applications (organization_id, status, created_at desc);
create index growth_activity_org_subject
  on public.growth_activity (organization_id, subject_type, subject_id, created_at desc);

create or replace view public.organization_member_directory
as
select
  membership.organization_id,
  membership.user_id,
  profile.display_name,
  role.name as role_name
from public.organization_memberships membership
join public.profiles profile on profile.id = membership.user_id
join public.roles role on role.id = membership.role_id
where membership.status = 'active'
  and public.is_organization_member(membership.organization_id);

revoke all on public.organization_member_directory from public, anon;
grant select on public.organization_member_directory to authenticated;

create or replace function public.set_growth_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.prevent_growth_organization_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'Growth records cannot be moved between organizations';
  end if;
  return new;
end;
$$;

create trigger public_business_profiles_org_immutable
before update on public.public_business_profiles
for each row execute function public.prevent_growth_organization_change();
create trigger service_catalog_org_immutable
before update on public.service_catalog
for each row execute function public.prevent_growth_organization_change();
create trigger customer_records_org_immutable
before update on public.public_customer_records
for each row execute function public.prevent_growth_organization_change();
create trigger service_requests_org_immutable
before update on public.service_requests
for each row execute function public.prevent_growth_organization_change();
create trigger partnership_enquiries_org_immutable
before update on public.partnership_enquiries
for each row execute function public.prevent_growth_organization_change();
create trigger rider_applications_org_immutable
before update on public.rider_recruitment_applications
for each row execute function public.prevent_growth_organization_change();

create trigger public_business_profiles_set_updated_at
before update on public.public_business_profiles
for each row execute function public.set_growth_updated_at();
create trigger service_catalog_set_updated_at
before update on public.service_catalog
for each row execute function public.set_growth_updated_at();
create trigger customer_records_set_updated_at
before update on public.public_customer_records
for each row execute function public.set_growth_updated_at();
create trigger service_requests_set_updated_at
before update on public.service_requests
for each row execute function public.set_growth_updated_at();
create trigger partnership_enquiries_set_updated_at
before update on public.partnership_enquiries
for each row execute function public.set_growth_updated_at();
create trigger rider_applications_set_updated_at
before update on public.rider_recruitment_applications
for each row execute function public.set_growth_updated_at();

create trigger public_business_profiles_audit
after insert or update on public.public_business_profiles
for each row execute function public.write_audit_log();
create trigger service_catalog_audit
after insert or update on public.service_catalog
for each row execute function public.write_audit_log();
create trigger customer_records_audit
after insert or update on public.public_customer_records
for each row execute function public.write_audit_log();

alter table public.public_business_profiles enable row level security;
alter table public.service_catalog enable row level security;
alter table public.public_customer_records enable row level security;
alter table public.service_requests enable row level security;
alter table public.partnership_enquiries enable row level security;
alter table public.rider_recruitment_applications enable row level security;
alter table public.growth_activity enable row level security;

create policy "public_business_profile_public_read"
on public.public_business_profiles for select to anon, authenticated
using (is_published);
create policy "public_business_profile_manager_read"
on public.public_business_profiles for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
);
create policy "public_business_profile_founder_insert"
on public.public_business_profiles for insert to authenticated
with check (public.is_organization_founder(organization_id) and updated_by = auth.uid());
create policy "public_business_profile_founder_update"
on public.public_business_profiles for update to authenticated
using (public.is_organization_founder(organization_id))
with check (public.is_organization_founder(organization_id) and updated_by = auth.uid());

create policy "service_catalog_public_read"
on public.service_catalog for select to anon, authenticated
using (
  status = 'active'
  and is_published
  and exists (
    select 1 from public.public_business_profiles profile
    where profile.organization_id = service_catalog.organization_id
      and profile.is_published
  )
);
create policy "service_catalog_manager_read"
on public.service_catalog for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
);
create policy "service_catalog_manager_insert"
on public.service_catalog for insert to authenticated
with check (
  (public.is_organization_founder(organization_id)
   or public.has_organization_permission(organization_id, 'manage_growth'))
  and created_by = auth.uid()
);
create policy "service_catalog_manager_update"
on public.service_catalog for update to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
)
with check (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
);

create policy "customer_records_manager_select"
on public.public_customer_records for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
);
create policy "customer_records_manager_update"
on public.public_customer_records for update to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
)
with check (
  (public.is_organization_founder(organization_id)
   or public.has_organization_permission(organization_id, 'manage_growth'))
  and (email is not null or phone is not null)
);

create policy "service_requests_manager_select"
on public.service_requests for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
);

create policy "partnership_enquiries_manager_select"
on public.partnership_enquiries for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
);

create policy "rider_applications_manager_select"
on public.rider_recruitment_applications for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
);

create policy "growth_activity_manager_select"
on public.growth_activity for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_growth')
);

create or replace function public.get_published_business_organization()
returns uuid
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_organization_id uuid;
begin
  select organization_id into v_organization_id
  from public.public_business_profiles
  where is_published;
  if v_organization_id is null then
    raise exception 'Public customer intake is not configured';
  end if;
  return v_organization_id;
end;
$$;

revoke execute on function public.get_published_business_organization()
  from public;
grant execute on function public.get_published_business_organization()
  to anon, authenticated;

create or replace function public.ensure_growth_customer(
  p_organization_id uuid,
  p_full_name text,
  p_email text,
  p_phone text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer_id uuid;
  v_email text := nullif(lower(trim(p_email)), '');
  v_phone text := nullif(trim(p_phone), '');
begin
  if char_length(trim(p_full_name)) not between 2 and 160
    or (v_email is null and v_phone is null) then
    raise exception 'Enter a name and at least one contact method';
  end if;
  if v_email is not null and (
    char_length(v_email) > 254
    or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ) then
    raise exception 'Enter a valid email address';
  end if;
  if v_phone is not null and char_length(v_phone) not between 7 and 40 then
    raise exception 'Enter a phone number between 7 and 40 characters';
  end if;

  if v_email is not null then
    select id into v_customer_id
    from public.public_customer_records
    where organization_id = p_organization_id and lower(email) = v_email
    limit 1;
  end if;
  if v_customer_id is null and v_phone is not null then
    select id into v_customer_id
    from public.public_customer_records
    where organization_id = p_organization_id and phone = v_phone
    limit 1;
  end if;

  if v_customer_id is null then
    insert into public.public_customer_records (
      organization_id, full_name, email, phone
    ) values (
      p_organization_id, trim(p_full_name), v_email, v_phone
    ) returning id into v_customer_id;
  end if;
  return v_customer_id;
end;
$$;

revoke execute on function public.ensure_growth_customer(uuid,text,text,text)
  from public, anon, authenticated;

create or replace function public.register_public_customer(
  p_full_name text,
  p_email text default null,
  p_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_organization_id uuid := public.get_published_business_organization();
begin
  return public.ensure_growth_customer(
    v_organization_id, p_full_name, p_email, p_phone
  );
end;
$$;

create or replace function public.submit_public_service_request(
  p_service_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_request_details text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_organization_id uuid := public.get_published_business_organization();
  v_customer_id uuid;
  v_request_id uuid;
begin
  if char_length(trim(p_request_details)) not between 10 and 2000 then
    raise exception 'Describe your service request in 10 to 2000 characters';
  end if;
  if not exists (
    select 1 from public.service_catalog service
    where service.id = p_service_id
      and service.organization_id = v_organization_id
      and service.status = 'active'
      and service.is_published
  ) then
    raise exception 'The selected service is not currently available';
  end if;

  v_customer_id := public.ensure_growth_customer(
    v_organization_id, p_full_name, p_email, p_phone
  );
  insert into public.service_requests (
    organization_id, customer_id, service_id, request_details
  ) values (
    v_organization_id, v_customer_id, p_service_id, trim(p_request_details)
  ) returning id into v_request_id;

  insert into public.growth_activity (
    organization_id, subject_type, subject_id, new_status, note
  ) values (
    v_organization_id, 'service_request', v_request_id, 'new', 'Submitted through public service form'
  );
  return v_request_id;
end;
$$;

create or replace function public.submit_public_partnership_enquiry(
  p_organization_name text,
  p_contact_name text,
  p_email text,
  p_phone text,
  p_enquiry text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_organization_id uuid := public.get_published_business_organization();
  v_enquiry_id uuid;
  v_email text := nullif(lower(trim(p_email)), '');
  v_phone text := nullif(trim(p_phone), '');
begin
  if char_length(trim(p_organization_name)) not between 2 and 180
    or char_length(trim(p_contact_name)) not between 2 and 160
    or (v_email is null and v_phone is null)
    or char_length(trim(p_enquiry)) not between 10 and 2000 then
    raise exception 'Complete the organization, contact, and enquiry fields';
  end if;
  if (v_email is not null and (
      char_length(v_email) > 254
      or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    ))
    or (v_phone is not null and char_length(v_phone) not between 7 and 40) then
    raise exception 'Enter a valid email or phone number';
  end if;
  insert into public.partnership_enquiries (
    organization_id, organization_name, contact_name, email, phone, enquiry
  ) values (
    v_organization_id, trim(p_organization_name), trim(p_contact_name),
    v_email, v_phone, trim(p_enquiry)
  ) returning id into v_enquiry_id;
  insert into public.growth_activity (
    organization_id, subject_type, subject_id, new_status, note
  ) values (
    v_organization_id, 'partnership_enquiry', v_enquiry_id, 'new',
    'Submitted through public partnership form'
  );
  return v_enquiry_id;
end;
$$;

create or replace function public.submit_rider_recruitment_application(
  p_full_name text,
  p_email text,
  p_phone text,
  p_license_number text,
  p_years_experience smallint,
  p_availability text,
  p_application_note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_organization_id uuid := public.get_published_business_organization();
  v_application_id uuid;
  v_email text := nullif(lower(trim(p_email)), '');
  v_phone text := nullif(trim(p_phone), '');
begin
  if char_length(trim(p_full_name)) not between 2 and 160
    or (v_email is null and v_phone is null)
    or (p_years_experience is not null and p_years_experience not between 0 and 60)
    or char_length(coalesce(p_application_note, '')) > 2000 then
    raise exception 'Complete your name and contact details; check the application limits';
  end if;
  if (v_email is not null and (
      char_length(v_email) > 254
      or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    ))
    or (v_phone is not null and char_length(v_phone) not between 7 and 40) then
    raise exception 'Enter a valid email or phone number';
  end if;
  insert into public.rider_recruitment_applications (
    organization_id, full_name, email, phone, license_number,
    years_experience, availability, application_note
  ) values (
    v_organization_id, trim(p_full_name), v_email,
    v_phone, nullif(trim(p_license_number), ''),
    p_years_experience, nullif(trim(p_availability), ''),
    nullif(trim(p_application_note), '')
  ) returning id into v_application_id;
  insert into public.growth_activity (
    organization_id, subject_type, subject_id, new_status, note
  ) values (
    v_organization_id, 'rider_application', v_application_id, 'new',
    'Submitted through public rider application form'
  );
  return v_application_id;
end;
$$;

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
  select * into v_request from public.service_requests
  where id = p_request_id for update;
  if not found then
    raise exception 'Service request not found';
  end if;
  if not (
    public.is_organization_founder(v_request.organization_id)
    or public.has_organization_permission(v_request.organization_id, 'manage_growth')
  ) then
    raise exception 'Growth management permission required';
  end if;

  v_allowed := case v_request.status
    when 'new' then p_status in ('triaged','cancelled')
    when 'triaged' then p_status in ('assigned','in_progress','closed','cancelled')
    when 'assigned' then p_status in ('triaged','in_progress','cancelled')
    when 'in_progress' then p_status in ('completed','triaged','cancelled')
    when 'completed' then p_status = 'closed'
    else false
  end;
  if not v_allowed then
    raise exception 'Invalid service request status transition: % to %', v_request.status, p_status;
  end if;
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

  update public.service_requests
  set status = p_status,
      assigned_to = coalesce(p_assigned_to, assigned_to),
      updated_at = now()
  where id = p_request_id;
  insert into public.growth_activity (
    organization_id, subject_type, subject_id, previous_status, new_status, actor_id, note
  ) values (
    v_request.organization_id, 'service_request', p_request_id,
    v_request.status, p_status, auth.uid(), nullif(trim(p_note), '')
  );
end;
$$;

create or replace function public.update_partnership_enquiry_status(
  p_enquiry_id uuid,
  p_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enquiry public.partnership_enquiries%rowtype;
begin
  select * into v_enquiry from public.partnership_enquiries
  where id = p_enquiry_id for update;
  if not found then
    raise exception 'Partnership enquiry not found';
  end if;
  if not (
    public.is_organization_founder(v_enquiry.organization_id)
    or public.has_organization_permission(v_enquiry.organization_id, 'manage_growth')
  ) then
    raise exception 'Growth management permission required';
  end if;
  if not (
    (v_enquiry.status = 'new' and p_status in ('reviewing','rejected','closed'))
    or (v_enquiry.status = 'reviewing' and p_status in ('approved','rejected','closed'))
    or (v_enquiry.status in ('approved','rejected') and p_status = 'closed')
  ) then
    raise exception 'Invalid partnership enquiry status transition: % to %', v_enquiry.status, p_status;
  end if;

  update public.partnership_enquiries
  set status = p_status, updated_at = now()
  where id = p_enquiry_id;
  insert into public.growth_activity (
    organization_id, subject_type, subject_id, previous_status, new_status, actor_id, note
  ) values (
    v_enquiry.organization_id, 'partnership_enquiry', p_enquiry_id,
    v_enquiry.status, p_status, auth.uid(), nullif(trim(p_note), '')
  );
end;
$$;

create or replace function public.update_rider_application_status(
  p_application_id uuid,
  p_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_application public.rider_recruitment_applications%rowtype;
begin
  select * into v_application from public.rider_recruitment_applications
  where id = p_application_id for update;
  if not found then
    raise exception 'Rider application not found';
  end if;
  if not (
    public.is_organization_founder(v_application.organization_id)
    or public.has_organization_permission(v_application.organization_id, 'manage_growth')
  ) then
    raise exception 'Growth management permission required';
  end if;
  if not (
    (v_application.status = 'new' and p_status in ('screening','rejected','withdrawn'))
    or (v_application.status = 'screening' and p_status in ('shortlisted','interview','rejected','withdrawn'))
    or (v_application.status = 'shortlisted' and p_status in ('interview','accepted','rejected','withdrawn'))
    or (v_application.status = 'interview' and p_status in ('accepted','rejected','withdrawn'))
  ) then
    raise exception 'Invalid application status transition: % to %', v_application.status, p_status;
  end if;

  update public.rider_recruitment_applications
  set status = p_status, updated_at = now()
  where id = p_application_id;
  insert into public.growth_activity (
    organization_id, subject_type, subject_id, previous_status, new_status, actor_id, note
  ) values (
    v_application.organization_id, 'rider_application', p_application_id,
    v_application.status, p_status, auth.uid(), nullif(trim(p_note), '')
  );
end;
$$;

revoke execute on function public.register_public_customer(text,text,text)
  from public;
revoke execute on function public.submit_public_service_request(uuid,text,text,text,text)
  from public;
revoke execute on function public.submit_public_partnership_enquiry(text,text,text,text,text)
  from public;
revoke execute on function public.submit_rider_recruitment_application(text,text,text,text,smallint,text,text)
  from public;
revoke execute on function public.update_service_request_status(uuid,text,uuid,text)
  from public, anon;
revoke execute on function public.update_partnership_enquiry_status(uuid,text,text)
  from public, anon;
revoke execute on function public.update_rider_application_status(uuid,text,text)
  from public, anon;

grant execute on function public.register_public_customer(text,text,text)
  to anon, authenticated;
grant execute on function public.submit_public_service_request(uuid,text,text,text,text)
  to anon, authenticated;
grant execute on function public.submit_public_partnership_enquiry(text,text,text,text,text)
  to anon, authenticated;
grant execute on function public.submit_rider_recruitment_application(text,text,text,text,smallint,text,text)
  to anon, authenticated;
grant execute on function public.update_service_request_status(uuid,text,uuid,text)
  to authenticated;
grant execute on function public.update_partnership_enquiry_status(uuid,text,text)
  to authenticated;
grant execute on function public.update_rider_application_status(uuid,text,text)
  to authenticated;

revoke all on public.public_business_profiles, public.service_catalog,
  public.public_customer_records, public.service_requests,
  public.partnership_enquiries, public.rider_recruitment_applications,
  public.growth_activity
  from public, anon;
grant select, insert, update on public.public_business_profiles to authenticated;
grant select, insert, update on public.service_catalog to authenticated;
grant select on public.public_business_profiles, public.service_catalog to anon;
grant select, update on public.public_customer_records to authenticated;
grant select on public.service_requests,
  public.partnership_enquiries, public.rider_recruitment_applications,
  public.growth_activity to authenticated;

commit;
