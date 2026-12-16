-- DongaFleet database foundation

create extension if not exists "pgcrypto";

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  status text not null default 'active' check (status in ('active','suspended','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 120),
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  key text not null check (key ~ '^[a-z_]+$'),
  name text not null,
  is_founder boolean not null default false,
  unique (organization_id, key)
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  description text not null
);

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table if not exists public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete restrict,
  status text not null default 'active' check (status in ('invited','active','suspended','removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table if not exists public.stakeholders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 160),
  stakeholder_type text not null check (stakeholder_type in ('individual','company','trust','partner')),
  email text,
  phone text,
  status text not null default 'active' check (status in ('active','suspended','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stakeholder_agreements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  stakeholder_id uuid not null references public.stakeholders(id) on delete restrict,
  title text not null check (char_length(title) between 2 and 180),
  terms text,
  effective_date date not null,
  expiry_date date,
  status text not null default 'draft' check (status in ('draft','active','suspended','terminated')),
  document_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agreement_dates_valid check (expiry_date is null or expiry_date >= effective_date)
);

create table if not exists public.motorcycles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  registration_number text not null,
  make text,
  model text,
  year smallint check (year between 1980 and 2100),
  status text not null default 'active' check (status in ('active','maintenance','idle','retired','lost')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, registration_number)
);

create table if not exists public.ownership_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  motorcycle_id uuid not null references public.motorcycles(id) on delete restrict,
  stakeholder_id uuid not null references public.stakeholders(id) on delete restrict,
  ownership_percentage numeric(5,2) not null check (ownership_percentage > 0 and ownership_percentage <= 100),
  effective_from date not null,
  effective_to date,
  status text not null default 'active' check (status in ('active','ended','disputed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ownership_dates_valid check (effective_to is null or effective_to >= effective_from)
);

create table if not exists public.riders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  full_name text not null,
  phone text,
  license_number text,
  status text not null default 'active' check (status in ('active','suspended','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rider_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rider_id uuid not null references public.riders(id) on delete restrict,
  motorcycle_id uuid not null references public.motorcycles(id) on delete restrict,
  assigned_from timestamptz not null default now(),
  assigned_to timestamptz,
  status text not null default 'active' check (status in ('active','ended','cancelled')),
  created_at timestamptz not null default now(),
  constraint assignment_dates_valid check (assigned_to is null or assigned_to >= assigned_from)
);

create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  motorcycle_id uuid references public.motorcycles(id) on delete restrict,
  stakeholder_id uuid references public.stakeholders(id) on delete restrict,
  type text not null check (type in ('income','expense','distribution','capital','refund')),
  amount numeric(14,2) not null check (amount > 0),
  currency char(3) not null default 'KES',
  occurred_at timestamptz not null default now(),
  description text,
  status text not null default 'draft' check (status in ('draft','pending','approved','posted','rejected','void')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint approved_record_complete check (
    (status in ('approved','posted') and approved_by is not null and approved_at is not null)
    or status not in ('approved','posted')
  )
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  table_name text not null,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.financial_targets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  target_amount numeric(14,2) not null check (target_amount >= 0),
  currency char(3) not null default 'KES',
  period_start date not null,
  period_end date not null,
  status text not null default 'active' check (status in ('active','achieved','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint target_period_valid check (period_end >= period_start)
);

create table if not exists public.financial_milestones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  target_id uuid not null references public.financial_targets(id) on delete cascade,
  name text not null,
  amount numeric(14,2) not null check (amount >= 0),
  due_date date,
  achieved_at timestamptz,
  status text not null default 'pending' check (status in ('pending','achieved','missed','cancelled')),
  created_at timestamptz not null default now(),
  constraint milestone_completion_valid check (
    (status = 'achieved' and achieved_at is not null) or (status != 'achieved')
  )
);

create table if not exists public.organization_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  storage_bucket text not null default 'organization-documents',
  storage_object_path text not null,
  name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (storage_bucket, storage_object_path)
);

create index on public.organization_memberships (organization_id, user_id);
create index on public.organization_memberships (user_id, status);
create index on public.stakeholders (organization_id);
create index on public.stakeholder_agreements (organization_id, stakeholder_id);
create index on public.motorcycles (organization_id, status);
create index on public.ownership_records (organization_id, motorcycle_id);
create index on public.ownership_records (organization_id, stakeholder_id);
create index on public.rider_assignments (organization_id, rider_id);
create index on public.rider_assignments (organization_id, motorcycle_id);
create index on public.financial_transactions (organization_id, status);
create index on public.financial_transactions (organization_id, occurred_at desc);
create index on public.audit_logs (organization_id, created_at desc);
create index on public.notifications (organization_id, user_id, read_at);
create index on public.financial_targets (organization_id, status);
create index on public.financial_milestones (organization_id, target_id);
create index on public.organization_documents (organization_id, created_at desc);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), split_part(new.email, '@', 1), 'DongaFleet User')
  )
  on conflict (id) do update
    set display_name = excluded.display_name,
        updated_at = now();
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();
