-- Daily rider operations, agreement-based remittance, and manager review.

begin;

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

alter table public.riders
  add constraint riders_organization_profile_unique unique (organization_id, profile_id);

alter table public.rider_agreements
  add column signed_at timestamptz;

alter table public.rider_agreements
  add constraint rider_agreements_id_organization_unique unique (id, organization_id);
alter table public.rider_documents
  add constraint rider_documents_path_organization_unique unique
    (storage_object_path, organization_id, rider_id);

create table public.rider_payment_arrangements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rider_id uuid not null,
  agreement_id uuid not null,
  frequency text not null check (frequency in ('daily','weekly')),
  method text not null check (method in ('fixed','percentage')),
  fixed_amount numeric(14,2),
  percentage_rate numeric(5,2),
  percentage_basis text check (percentage_basis in ('collections','collections_less_expenses')),
  currency char(3) not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  weekly_due_weekday smallint check (weekly_due_weekday between 1 and 7),
  effective_from date not null,
  effective_to date,
  status text not null default 'active' check (status in ('active','suspended','ended')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rider_arrangement_dates_valid
    check (effective_to is null or effective_to >= effective_from),
  constraint rider_arrangement_method_values_valid check (
    (method = 'fixed' and fixed_amount is not null and fixed_amount >= 0
      and percentage_rate is null and percentage_basis is null)
    or
    (method = 'percentage' and fixed_amount is null
      and percentage_rate is not null and percentage_basis is not null
      and percentage_rate > 0 and percentage_rate <= 100
    )
  ),
  constraint rider_arrangement_frequency_values_valid check (
    (frequency = 'weekly' and weekly_due_weekday is not null)
    or (frequency = 'daily' and weekly_due_weekday is null)
  ),
  constraint rider_arrangement_rider_organization_fkey
    foreign key (rider_id, organization_id)
    references public.riders (id, organization_id) on delete restrict,
  constraint rider_arrangement_agreement_organization_fkey
    foreign key (agreement_id, organization_id)
    references public.rider_agreements (id, organization_id) on delete restrict,
  constraint rider_payment_arrangements_id_organization_unique
    unique (id, organization_id)
);

create table public.daily_operation_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  rider_id uuid not null,
  motorcycle_id uuid not null,
  payment_arrangement_id uuid references public.rider_payment_arrangements(id) on delete restrict,
  report_date date not null,
  currency char(3) not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'open'
    check (status in ('open','submitted','approved','rejected')),
  opening_odometer integer not null check (opening_odometer >= 0),
  opening_fuel_level numeric(5,2) not null check (opening_fuel_level between 0 and 100),
  opening_condition text not null
    check (opening_condition in ('good','minor_faults','unsafe')),
  opening_faults text check (opening_faults is null or char_length(opening_faults) <= 2000),
  shift_started_at timestamptz not null default now(),
  closing_odometer integer check (closing_odometer is null or closing_odometer >= 0),
  declared_collections numeric(14,2) check (declared_collections is null or declared_collections >= 0),
  declared_expenses numeric(14,2) check (declared_expenses is null or declared_expenses >= 0),
  total_collections numeric(14,2),
  cash_collections numeric(14,2),
  mpesa_collections numeric(14,2),
  total_expenses numeric(14,2),
  expected_remittance numeric(14,2),
  actual_remittance numeric(14,2),
  outstanding_balance numeric(14,2),
  discrepancy_amount numeric(14,2),
  closing_notes text check (closing_notes is null or char_length(closing_notes) <= 2000),
  submitted_at timestamptz,
  submitted_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete restrict,
  review_note text check (review_note is null or char_length(review_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_report_unique_per_rider unique (organization_id, rider_id, report_date),
  constraint daily_operation_reports_id_organization_unique unique (id, organization_id),
  constraint daily_report_closing_odometer_valid check (
    closing_odometer is null or closing_odometer >= opening_odometer
  ),
  constraint daily_report_totals_complete check (
    status = 'open'
    or (
      closing_odometer is not null
      and declared_collections is not null
      and declared_expenses is not null
      and total_collections is not null
      and cash_collections is not null
      and mpesa_collections is not null
      and total_expenses is not null
      and actual_remittance is not null
      and discrepancy_amount is not null
    )
  ),
  constraint daily_report_remittance_complete check (
    (expected_remittance is null and outstanding_balance is null)
    or (expected_remittance is not null and outstanding_balance is not null)
  ),
  constraint daily_report_rider_organization_fkey
    foreign key (rider_id, organization_id)
    references public.riders (id, organization_id) on delete restrict,
  constraint daily_report_motorcycle_organization_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict,
  constraint daily_report_arrangement_organization_fkey
    foreign key (payment_arrangement_id, organization_id)
    references public.rider_payment_arrangements (id, organization_id) on delete restrict
);

create table public.daily_operation_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  report_id uuid not null,
  entry_type text not null check (entry_type in ('trip','service','collection','expense')),
  description text not null check (char_length(description) between 2 and 1000),
  quantity integer not null default 1 check (quantity between 1 and 10000),
  amount numeric(14,2) not null default 0 check (amount >= 0),
  currency char(3) not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  payment_method text check (payment_method in ('cash','mpesa','other')),
  expense_category text check (expense_category in ('fuel','repair','other')),
  evidence_path text,
  occurred_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint operation_entry_values_valid check (
    (entry_type = 'collection' and amount > 0 and payment_method is not null
      and expense_category is null)
    or (entry_type = 'expense' and amount > 0 and expense_category is not null
      and payment_method is null)
    or (entry_type in ('trip','service') and amount = 0
      and payment_method is null and expense_category is null)
  ),
  constraint operation_entry_report_organization_fkey
    foreign key (report_id, organization_id)
    references public.daily_operation_reports (id, organization_id) on delete restrict
);

create unique index rider_payment_arrangements_one_active
  on public.rider_payment_arrangements (organization_id, rider_id)
  where status = 'active';
create index rider_payment_arrangements_effective
  on public.rider_payment_arrangements (organization_id, rider_id, effective_from desc);
create index daily_operation_reports_manager_queue
  on public.daily_operation_reports (organization_id, status, report_date desc);
create index daily_operation_reports_rider_history
  on public.daily_operation_reports (organization_id, rider_id, report_date desc);
create index daily_operation_reports_motorcycle_history
  on public.daily_operation_reports (organization_id, motorcycle_id, report_date desc);
create index daily_operation_entries_report_type
  on public.daily_operation_entries (organization_id, report_id, entry_type);
create index daily_operation_entries_evidence
  on public.daily_operation_entries (evidence_path) where evidence_path is not null;

alter table public.rider_payment_arrangements enable row level security;
alter table public.daily_operation_reports enable row level security;
alter table public.daily_operation_entries enable row level security;

create policy "payment_arrangements_manager_or_rider_select"
on public.rider_payment_arrangements for select to authenticated
using (
  public.has_organization_permission(organization_id,'manage_riders')
  or exists (
    select 1 from public.riders r
    where r.id = rider_id
      and r.organization_id = rider_payment_arrangements.organization_id
      and r.profile_id = auth.uid()
  )
);

create policy "daily_reports_manager_or_rider_select"
on public.daily_operation_reports for select to authenticated
using (
  public.has_organization_permission(organization_id,'manage_riders')
  or exists (
    select 1 from public.riders r
    where r.id = rider_id
      and r.organization_id = daily_operation_reports.organization_id
      and r.profile_id = auth.uid()
  )
);

create policy "daily_entries_manager_or_rider_select"
on public.daily_operation_entries for select to authenticated
using (
  public.has_organization_permission(organization_id,'manage_riders')
  or exists (
    select 1
    from public.daily_operation_reports dr
    join public.riders r
      on r.id = dr.rider_id and r.organization_id = dr.organization_id
    where dr.id = report_id
      and dr.organization_id = daily_operation_entries.organization_id
      and r.profile_id = auth.uid()
  )
);
create policy "daily_entries_rider_insert"
on public.daily_operation_entries for insert to authenticated
with check (
  created_by = auth.uid()
  and exists (
    select 1
    from public.daily_operation_reports dr
    join public.riders r
      on r.id = dr.rider_id and r.organization_id = dr.organization_id
    where dr.id = report_id
      and dr.organization_id = daily_operation_entries.organization_id
      and dr.status in ('open','rejected')
      and dr.currency = daily_operation_entries.currency
      and r.profile_id = auth.uid()
  )
);
create policy "daily_entries_rider_delete"
on public.daily_operation_entries for delete to authenticated
using (
  exists (
    select 1
    from public.daily_operation_reports dr
    join public.riders r
      on r.id = dr.rider_id and r.organization_id = dr.organization_id
    where dr.id = report_id
      and dr.organization_id = daily_operation_entries.organization_id
      and dr.status in ('open','rejected')
      and r.profile_id = auth.uid()
  )
);

create or replace function public.validate_signed_rider_agreement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'active' and (
    new.signed_at is null
    or new.document_path is null
    or not exists (
      select 1
      from public.rider_documents d
      where d.storage_object_path = new.document_path
        and d.organization_id = new.organization_id
        and d.rider_id = new.rider_id
        and d.document_type = 'signed_agreement'
    )
  ) then
    raise exception 'An active rider agreement requires a signature date and a stored signed_agreement document';
  end if;
  return new;
end;
$$;

create trigger rider_agreement_signature_guard
before insert or update on public.rider_agreements
for each row execute function public.validate_signed_rider_agreement();

create or replace function public.validate_rider_account_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.profile_id is not null and not exists (
    select 1
    from public.organization_memberships m
    where m.organization_id = new.organization_id
      and m.user_id = new.profile_id
      and m.status = 'active'
  ) then
    raise exception 'A linked rider account must be an active organization member';
  end if;
  return new;
end;
$$;

create trigger rider_account_membership_guard
before insert or update on public.riders
for each row execute function public.validate_rider_account_membership();

create or replace function public.validate_payment_arrangement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_agreement public.rider_agreements%rowtype;
begin
  if new.status <> 'active' then
    return new;
  end if;

  select * into v_agreement
  from public.rider_agreements a
  where a.id = new.agreement_id
    and a.organization_id = new.organization_id
    and a.rider_id = new.rider_id
  for update;

  if not found
    or v_agreement.status <> 'active'
    or v_agreement.signed_at is null
    or v_agreement.document_path is null
    or not exists (
      select 1 from public.rider_documents d
      where d.storage_object_path = v_agreement.document_path
        and d.organization_id = new.organization_id
        and d.rider_id = new.rider_id
        and d.document_type = 'signed_agreement'
    )
    or new.effective_from < v_agreement.effective_date
    or (v_agreement.expiry_date is not null and
      new.effective_from > v_agreement.expiry_date)
    or (new.effective_to is not null and v_agreement.expiry_date is not null and
      new.effective_to > v_agreement.expiry_date)
  then
    raise exception 'Payment terms must fall within a signed, active rider agreement';
  end if;

  return new;
end;
$$;

create trigger rider_payment_arrangement_guard
before insert or update on public.rider_payment_arrangements
for each row execute function public.validate_payment_arrangement();

create trigger rider_payment_arrangements_set_updated_at
before update on public.rider_payment_arrangements
for each row execute function public.set_updated_at();

create or replace function public.list_rider_identity_candidates(
  p_organization_id uuid
)
returns table (
  profile_id uuid,
  email text,
  display_name text,
  linked_rider_id uuid
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_organization_permission(p_organization_id, 'manage_riders') then
    raise exception 'Rider management permission required';
  end if;

  return query
  select m.user_id, u.email::text,
    coalesce(
      p.display_name,
      nullif(u.raw_user_meta_data ->> 'full_name', ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Organization member'
    ),
    r.id
  from public.organization_memberships m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  left join public.riders r
    on r.profile_id = m.user_id and r.organization_id = p_organization_id
  where m.organization_id = p_organization_id
    and m.status = 'active'
    and not exists (
      select 1
      from public.riders linked
      where linked.profile_id = m.user_id
        and linked.organization_id = p_organization_id
        and linked.id is distinct from r.id
    )
  order by coalesce(p.display_name, u.email), u.email;
end;
$$;

revoke execute on function public.list_rider_identity_candidates(uuid) from public, anon;
grant execute on function public.list_rider_identity_candidates(uuid) to authenticated;

create or replace function public.link_rider_identity(
  p_organization_id uuid,
  p_rider_id uuid,
  p_profile_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auth_user auth.users%rowtype;
  v_display_name text;
begin
  if not public.has_organization_permission(p_organization_id, 'manage_riders') then
    raise exception 'Rider management permission required';
  end if;
  if p_profile_id is null or not exists (
    select 1 from public.organization_memberships m
    where m.organization_id = p_organization_id
      and m.user_id = p_profile_id
      and m.status = 'active'
  ) then
    raise exception 'The rider account must be an active organization member';
  end if;

  select * into v_auth_user
  from auth.users
  where id = p_profile_id;
  if not found then
    raise exception 'The rider account does not exist in Supabase Auth';
  end if;

  v_display_name := coalesce(
    nullif(left(v_auth_user.raw_user_meta_data ->> 'full_name', 120), ''),
    nullif(left(split_part(coalesce(v_auth_user.email, ''), '@', 1), 120), '')
  );
  if char_length(coalesce(v_display_name, '')) < 2 then
    v_display_name := 'Rider ' || left(p_profile_id::text, 8);
  end if;
  insert into public.profiles (id, display_name)
  values (p_profile_id, v_display_name)
  on conflict (id) do nothing;

  update public.riders
  set profile_id = p_profile_id
  where id = p_rider_id
    and organization_id = p_organization_id;
  if not found then
    raise exception 'Rider not found';
  end if;
end;
$$;

revoke execute on function public.link_rider_identity(uuid,uuid,uuid) from public, anon;
grant execute on function public.link_rider_identity(uuid,uuid,uuid) to authenticated;

create or replace function public.replace_rider_payment_arrangement(
  p_organization_id uuid,
  p_rider_id uuid,
  p_agreement_id uuid,
  p_frequency text,
  p_method text,
  p_fixed_amount numeric,
  p_percentage_rate numeric,
  p_percentage_basis text,
  p_currency text,
  p_weekly_due_weekday smallint,
  p_effective_from date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_arrangement_id uuid;
  v_agreement_expiry date;
begin
  if not public.has_organization_permission(p_organization_id, 'manage_riders') then
    raise exception 'Rider management permission required';
  end if;
  if p_currency !~ '^[A-Z]{3}$' then
    raise exception 'Currency must be an uppercase three-letter code';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_organization_id::text));
  if exists (
    select 1 from public.rider_payment_arrangements
    where organization_id = p_organization_id
      and rider_id = p_rider_id
      and status = 'active'
      and effective_from > p_effective_from
  ) then
    raise exception 'A future payment arrangement already exists';
  end if;

  if not exists (
    select 1 from public.riders r
    where r.id = p_rider_id
      and r.organization_id = p_organization_id
      and r.status <> 'archived'
  ) then
    raise exception 'Active rider not found';
  end if;

  select expiry_date into v_agreement_expiry
  from public.rider_agreements
  where id = p_agreement_id
    and organization_id = p_organization_id
    and rider_id = p_rider_id;

  update public.rider_payment_arrangements
  set status = 'ended',
      effective_to = least(
        case
          when effective_from < p_effective_from then p_effective_from - 1
          else effective_from
        end,
        coalesce(effective_to, 'infinity'::date)
      ),
      updated_at = now()
  where organization_id = p_organization_id
    and rider_id = p_rider_id
    and status = 'active'
    and effective_from <= p_effective_from;

  if exists (
    select 1 from public.rider_payment_arrangements
    where organization_id = p_organization_id
      and rider_id = p_rider_id
      and status = 'active'
  ) then
    raise exception 'End or replace the current arrangement on its effective date or later';
  end if;

  insert into public.rider_payment_arrangements (
    organization_id, rider_id, agreement_id, frequency, method,
    fixed_amount, percentage_rate, percentage_basis, currency,
    weekly_due_weekday, effective_from, effective_to, created_by
  ) values (
    p_organization_id, p_rider_id, p_agreement_id, p_frequency, p_method,
    p_fixed_amount, p_percentage_rate, p_percentage_basis, p_currency,
    p_weekly_due_weekday, p_effective_from, v_agreement_expiry, auth.uid()
  ) returning id into v_arrangement_id;

  return v_arrangement_id;
end;
$$;

revoke execute on function public.replace_rider_payment_arrangement(uuid,uuid,uuid,text,text,numeric,numeric,text,text,smallint,date) from public, anon;
grant execute on function public.replace_rider_payment_arrangement(uuid,uuid,uuid,text,text,numeric,numeric,text,text,smallint,date) to authenticated;

create or replace function public.start_daily_operation_report(
  p_organization_id uuid,
  p_report_date date,
  p_opening_odometer integer,
  p_opening_fuel_level numeric,
  p_opening_condition text,
  p_opening_faults text default null,
  p_currency text default 'KES'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rider public.riders%rowtype;
  v_motorcycle public.motorcycles%rowtype;
  v_minimum_odometer integer;
  v_arrangement_currency text;
  v_report_id uuid;
begin
  if not public.is_organization_member(p_organization_id) then
    raise exception 'Organization membership required';
  end if;
  if p_report_date > current_date then
    raise exception 'A future daily report cannot be opened';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_organization_id::text));
  select * into v_rider
  from public.riders
  where organization_id = p_organization_id
    and profile_id = auth.uid()
    and status = 'active'
  for update;
  if not found then
    raise exception 'No active rider profile is linked to your account';
  end if;

  select id into v_report_id
  from public.daily_operation_reports
  where organization_id = p_organization_id
    and rider_id = v_rider.id
    and report_date = p_report_date;
  if found then
    return v_report_id;
  end if;

  if exists (
    select 1
    from public.daily_operation_reports
    where organization_id = p_organization_id
      and rider_id = v_rider.id
      and report_date <> p_report_date
      and status in ('open','rejected')
  ) then
    raise exception 'Complete or correct the existing daily report before opening another shift';
  end if;

  if p_opening_odometer < 0
    or p_opening_fuel_level < 0
    or p_opening_fuel_level > 100
    or p_opening_condition not in ('good','minor_faults','unsafe')
    or p_currency !~ '^[A-Z]{3}$'
    or char_length(coalesce(p_opening_faults, '')) > 2000
  then
    raise exception 'Opening report details are invalid';
  end if;

  select btrim(a.currency) into v_arrangement_currency
  from public.rider_payment_arrangements a
  join public.rider_agreements g
    on g.id = a.agreement_id
    and g.organization_id = a.organization_id
    and g.rider_id = a.rider_id
  where a.organization_id = p_organization_id
    and a.rider_id = v_rider.id
    and a.status in ('active','ended')
    and a.effective_from <= p_report_date
    and (a.effective_to is null or a.effective_to >= p_report_date)
    and g.status = 'active'
    and g.signed_at is not null
  order by (a.status = 'active') desc, a.effective_from desc
  limit 1;
  if found and v_arrangement_currency <> p_currency then
    raise exception 'Report currency must match the signed payment arrangement currency';
  end if;

  select m.* into v_motorcycle
  from public.rider_assignments a
  join public.motorcycles m
    on m.id = a.motorcycle_id and m.organization_id = a.organization_id
  where a.organization_id = p_organization_id
    and a.rider_id = v_rider.id
    and a.status = 'active'
    and m.status in ('active','idle')
  for update of m;
  if not found then
    raise exception 'No operational motorcycle is assigned to this rider';
  end if;

  select greatest(
    v_motorcycle.current_odometer_km,
    coalesce(max(closing_odometer), v_motorcycle.current_odometer_km)
  )
  into v_minimum_odometer
  from public.daily_operation_reports
  where organization_id = p_organization_id
    and motorcycle_id = v_motorcycle.id
    and report_date < p_report_date
    and status in ('submitted','approved')
    and closing_odometer is not null;

  if p_opening_odometer < v_minimum_odometer then
    raise exception 'Opening odometer cannot be below the latest verified motorcycle reading';
  end if;

  insert into public.daily_operation_reports (
    organization_id, rider_id, motorcycle_id, report_date, currency,
    opening_odometer, opening_fuel_level, opening_condition, opening_faults
  ) values (
    p_organization_id, v_rider.id, v_motorcycle.id, p_report_date, p_currency,
    p_opening_odometer, p_opening_fuel_level, p_opening_condition,
    nullif(trim(p_opening_faults), '')
  )
  on conflict (organization_id, rider_id, report_date) do nothing
  returning id into v_report_id;

  if v_report_id is null then
    select id into v_report_id
    from public.daily_operation_reports
    where organization_id = p_organization_id
      and rider_id = v_rider.id
      and report_date = p_report_date;
  end if;

  return v_report_id;
end;
$$;

revoke execute on function public.start_daily_operation_report(uuid,date,integer,numeric,text,text,text) from public, anon;
grant execute on function public.start_daily_operation_report(uuid,date,integer,numeric,text,text,text) to authenticated;

create or replace function public.submit_daily_operation_report(
  p_organization_id uuid,
  p_report_id uuid,
  p_opening_odometer integer,
  p_opening_fuel_level numeric,
  p_opening_condition text,
  p_opening_faults text,
  p_closing_odometer integer,
  p_declared_collections numeric,
  p_declared_expenses numeric,
  p_actual_remittance numeric,
  p_closing_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.daily_operation_reports%rowtype;
  v_rider public.riders%rowtype;
  v_arrangement public.rider_payment_arrangements%rowtype;
  v_arrangement_found boolean;
  v_total_collections numeric(14,2);
  v_cash_collections numeric(14,2);
  v_mpesa_collections numeric(14,2);
  v_total_expenses numeric(14,2);
  v_percent_base numeric(14,2);
  v_week_start date;
  v_week_actual numeric(14,2);
  v_current_odometer integer;
  v_minimum_odometer integer;
  v_expected numeric(14,2);
  v_outstanding numeric(14,2);
  v_discrepancy numeric(14,2);
begin
  select * into v_report
  from public.daily_operation_reports
  where id = p_report_id
    and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'Daily report not found';
  end if;

  select * into v_rider
  from public.riders
  where id = v_report.rider_id
    and organization_id = p_organization_id
    and profile_id = auth.uid();
  if not found then
    raise exception 'Only the linked rider can submit this report';
  end if;
  if v_report.status not in ('open','rejected') then
    raise exception 'Only an open or rejected report can be submitted';
  end if;
  if p_opening_odometer < 0
    or p_closing_odometer < p_opening_odometer
    or p_opening_fuel_level < 0
    or p_opening_fuel_level > 100
    or p_opening_condition not in ('good','minor_faults','unsafe')
    or p_declared_collections < 0
    or p_declared_expenses < 0
    or p_actual_remittance < 0
    or char_length(coalesce(p_opening_faults, '')) > 2000
    or char_length(coalesce(p_closing_notes, '')) > 2000
  then
    raise exception 'Closing report values are invalid';
  end if;

  select current_odometer_km into v_current_odometer
  from public.motorcycles
  where id = v_report.motorcycle_id
    and organization_id = p_organization_id
  for update;
  if not found then
    raise exception 'Assigned motorcycle not found';
  end if;

  select greatest(
    v_current_odometer,
    coalesce(max(closing_odometer), v_current_odometer)
  )
  into v_minimum_odometer
  from public.daily_operation_reports
  where organization_id = p_organization_id
    and motorcycle_id = v_report.motorcycle_id
    and report_date < v_report.report_date
    and status in ('submitted','approved')
    and closing_odometer is not null;

  if p_opening_odometer < v_minimum_odometer then
    raise exception 'Opening odometer cannot be below the latest verified motorcycle reading';
  end if;
  if p_opening_odometer < v_report.opening_odometer
    and v_report.status = 'open' then
    raise exception 'Opening odometer cannot be reduced after the shift starts';
  end if;

  select
    coalesce(sum(amount) filter (where entry_type = 'collection'), 0),
    coalesce(sum(amount) filter (where entry_type = 'collection' and payment_method = 'cash'), 0),
    coalesce(sum(amount) filter (where entry_type = 'collection' and payment_method = 'mpesa'), 0),
    coalesce(sum(amount) filter (where entry_type = 'expense'), 0)
  into v_total_collections, v_cash_collections, v_mpesa_collections, v_total_expenses
  from public.daily_operation_entries
  where report_id = p_report_id
    and organization_id = p_organization_id;

  if exists (
    select 1 from public.daily_operation_entries
    where report_id = p_report_id
      and organization_id = p_organization_id
      and currency <> v_report.currency
  ) then
    raise exception 'All report activity must use the report currency';
  end if;

  select a.* into v_arrangement
  from public.rider_payment_arrangements a
  join public.rider_agreements g
    on g.id = a.agreement_id
    and g.organization_id = a.organization_id
    and g.rider_id = a.rider_id
  where a.organization_id = p_organization_id
    and a.rider_id = v_report.rider_id
    and a.status in ('active','ended')
    and a.effective_from <= v_report.report_date
    and (a.effective_to is null or a.effective_to >= v_report.report_date)
    and g.status = 'active'
    and g.signed_at is not null
  order by (a.status = 'active') desc, a.effective_from desc
  limit 1
  for share of a;
  v_arrangement_found := found;

  v_expected := null;
  v_outstanding := null;
  if v_arrangement_found then
    if btrim(v_arrangement.currency) <> btrim(v_report.currency) then
      raise exception 'Report currency must match the signed payment arrangement currency';
    end if;

    if v_arrangement.frequency = 'daily' then
      if v_arrangement.method = 'fixed' then
        v_expected := v_arrangement.fixed_amount;
      else
        v_percent_base := case v_arrangement.percentage_basis
          when 'collections_less_expenses'
            then greatest(v_total_collections - v_total_expenses, 0)
          else v_total_collections
        end;
        v_expected := round(v_percent_base * v_arrangement.percentage_rate / 100, 2);
      end if;
      v_outstanding := greatest(v_expected - p_actual_remittance, 0);
    elsif extract(isodow from v_report.report_date)::integer =
      v_arrangement.weekly_due_weekday
    then
      v_week_start := date_trunc('week', v_report.report_date)::date;
      select
        coalesce(sum(r.total_collections), 0),
        coalesce(sum(r.total_expenses), 0),
        coalesce(sum(r.actual_remittance), 0)
      into v_total_collections, v_total_expenses, v_week_actual
      from public.daily_operation_reports r
      where r.organization_id = p_organization_id
        and r.rider_id = v_report.rider_id
        and r.report_date >= v_week_start
        and r.report_date < v_report.report_date
        and r.status in ('submitted','approved')
        and r.currency = v_report.currency;

      select
        v_total_collections + coalesce(sum(e.amount) filter (where e.entry_type = 'collection'),0),
        v_total_expenses + coalesce(sum(e.amount) filter (where e.entry_type = 'expense'),0)
      into v_total_collections, v_total_expenses
      from public.daily_operation_entries e
      where e.report_id = p_report_id
        and e.organization_id = p_organization_id;

      if v_arrangement.method = 'fixed' then
        v_expected := v_arrangement.fixed_amount;
      else
        v_percent_base := case v_arrangement.percentage_basis
          when 'collections_less_expenses'
            then greatest(v_total_collections - v_total_expenses, 0)
          else v_total_collections
        end;
        v_expected := round(v_percent_base * v_arrangement.percentage_rate / 100, 2);
      end if;
      v_outstanding := greatest(v_expected - coalesce(v_week_actual, 0) - p_actual_remittance, 0);
    else
      v_expected := 0;
      v_outstanding := 0;
    end if;
  end if;

  v_discrepancy :=
    abs(p_declared_collections - (
      select coalesce(sum(amount),0)
      from public.daily_operation_entries
      where report_id = p_report_id
        and organization_id = p_organization_id
        and entry_type = 'collection'
    ))
    + abs(p_declared_expenses - (
      select coalesce(sum(amount),0)
      from public.daily_operation_entries
      where report_id = p_report_id
        and organization_id = p_organization_id
        and entry_type = 'expense'
    ));

  update public.daily_operation_reports
  set opening_odometer = p_opening_odometer,
      opening_fuel_level = p_opening_fuel_level,
      opening_condition = p_opening_condition,
      opening_faults = nullif(trim(p_opening_faults), ''),
      closing_odometer = p_closing_odometer,
      declared_collections = p_declared_collections,
      declared_expenses = p_declared_expenses,
      total_collections = (
        select coalesce(sum(amount),0)
        from public.daily_operation_entries
        where report_id = p_report_id
          and organization_id = p_organization_id
          and entry_type = 'collection'
      ),
      cash_collections = v_cash_collections,
      mpesa_collections = v_mpesa_collections,
      total_expenses = (
        select coalesce(sum(amount),0)
        from public.daily_operation_entries
        where report_id = p_report_id
          and organization_id = p_organization_id
          and entry_type = 'expense'
      ),
      payment_arrangement_id = case when v_arrangement_found then v_arrangement.id else null end,
      expected_remittance = v_expected,
      actual_remittance = p_actual_remittance,
      outstanding_balance = v_outstanding,
      discrepancy_amount = v_discrepancy,
      closing_notes = nullif(trim(p_closing_notes), ''),
      status = 'submitted',
      submitted_at = now(),
      submitted_by = auth.uid(),
      reviewed_at = null,
      reviewed_by = null,
      review_note = null,
      updated_at = now()
  where id = p_report_id
    and organization_id = p_organization_id;

  return p_report_id;
end;
$$;

revoke execute on function public.submit_daily_operation_report(uuid,uuid,integer,numeric,text,text,integer,numeric,numeric,numeric,text) from public, anon;
grant execute on function public.submit_daily_operation_report(uuid,uuid,integer,numeric,text,text,integer,numeric,numeric,numeric,text) to authenticated;

create or replace function public.review_daily_operation_report(
  p_organization_id uuid,
  p_report_id uuid,
  p_decision text,
  p_review_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.daily_operation_reports%rowtype;
begin
  if not public.has_organization_permission(p_organization_id, 'manage_riders') then
    raise exception 'Rider management permission required';
  end if;
  if p_decision not in ('approve','reject') then
    raise exception 'Choose approve or reject';
  end if;

  select * into v_report
  from public.daily_operation_reports
  where id = p_report_id
    and organization_id = p_organization_id
  for update;
  if not found or v_report.status <> 'submitted' then
    raise exception 'Only submitted reports can be reviewed';
  end if;
  if p_decision = 'reject' and char_length(trim(coalesce(p_review_note,''))) < 2 then
    raise exception 'A reason is required when rejecting a report';
  end if;
  if p_decision = 'approve'
    and (coalesce(v_report.discrepancy_amount,0) > 0.01
      or coalesce(v_report.outstanding_balance,0) > 0.01
      or v_report.expected_remittance is null)
    and char_length(trim(coalesce(p_review_note,''))) < 2
  then
    raise exception 'A review note is required to approve a discrepancy or outstanding remittance';
  end if;

  update public.daily_operation_reports
  set status = case when p_decision = 'approve' then 'approved' else 'rejected' end,
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      review_note = nullif(trim(p_review_note), ''),
      updated_at = now()
  where id = p_report_id
    and organization_id = p_organization_id;

  if p_decision = 'approve' then
    update public.motorcycles
    set current_odometer_km = greatest(current_odometer_km, v_report.closing_odometer),
        updated_at = now()
    where id = v_report.motorcycle_id
      and organization_id = p_organization_id;

    insert into public.motorcycle_odometer_readings (
      organization_id, motorcycle_id, recorded_at, odometer_km, notes, recorded_by
    ) values (
      p_organization_id, v_report.motorcycle_id, clock_timestamp(),
      v_report.closing_odometer,
      'Daily report ' || v_report.report_date::text || ' approved',
      coalesce(v_report.submitted_by, auth.uid())
    );
  end if;
end;
$$;

revoke execute on function public.review_daily_operation_report(uuid,uuid,text,text) from public, anon;
grant execute on function public.review_daily_operation_report(uuid,uuid,text,text) to authenticated;

create or replace function public.prevent_approved_daily_report_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'approved' then
      raise exception 'Approved daily reports are immutable';
    end if;
    return old;
  end if;
  if old.status = 'approved' and row(old.*) is distinct from row(new.*) then
    raise exception 'Approved daily reports are immutable';
  end if;
  return new;
end;
$$;

create trigger daily_report_mutation_guard
before update or delete on public.daily_operation_reports
for each row execute function public.prevent_approved_daily_report_mutation();

create or replace function public.guard_daily_operation_entry_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report_id uuid;
  v_report_status text;
begin
  v_report_id := case when tg_op = 'DELETE' then old.report_id else new.report_id end;
  select status into v_report_status
  from public.daily_operation_reports
  where id = v_report_id
    and organization_id = case when tg_op = 'DELETE' then old.organization_id else new.organization_id end
  for update;

  if not found or v_report_status not in ('open','rejected') then
    raise exception 'Activity can only be changed on an open or rejected report';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger daily_operation_entry_mutation_guard
before insert or update or delete on public.daily_operation_entries
for each row execute function public.guard_daily_operation_entry_mutation();

create or replace function public.guard_assignment_during_open_report()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rider_id uuid;
  v_organization_id uuid;
begin
  if tg_op = 'INSERT' then
    return new;
  end if;
  if old.status <> 'active' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.status = 'active'
      and new.motorcycle_id is not distinct from old.motorcycle_id
      and new.rider_id is not distinct from old.rider_id then
      return new;
    end if;
  end if;

  v_rider_id := old.rider_id;
  v_organization_id := old.organization_id;
  perform pg_advisory_xact_lock(hashtext(v_organization_id::text));
  if exists (
    select 1 from public.daily_operation_reports r
    where r.organization_id = v_organization_id
      and r.rider_id = v_rider_id
      and r.motorcycle_id = old.motorcycle_id
      and r.status in ('open','submitted','rejected')
  ) then
    raise exception 'Complete or review the open daily report before changing this rider assignment';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger rider_assignment_daily_report_guard
before insert or update or delete on public.rider_assignments
for each row execute function public.guard_assignment_during_open_report();

create or replace function public.prevent_deactivating_rider_during_report()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status <> 'active' and old.status = 'active'
    and exists (
      select 1 from public.daily_operation_reports r
      where r.organization_id = new.organization_id
        and r.rider_id = new.id
        and r.status in ('open','submitted','rejected')
    )
  then
    raise exception 'Complete or review the open daily report before deactivating this rider';
  end if;
  return new;
end;
$$;

create trigger rider_daily_report_status_guard
before update of status on public.riders
for each row execute function public.prevent_deactivating_rider_during_report();

create or replace function public.set_daily_report_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger daily_operation_reports_set_updated_at
before update on public.daily_operation_reports
for each row execute function public.set_daily_report_updated_at();

drop policy if exists "organization_documents_storage_delete" on storage.objects;
create policy "organization_documents_storage_delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'organization-documents'
  and not coalesce(
    array_length(storage.foldername(name),1) = 3
    and (storage.foldername(name))[2] in ('riders','daily-operations'),
    false
  )
  and public.is_organization_founder(
    (storage.foldername(name))[1]::uuid
  )
);

drop policy if exists "rider_documents_storage_delete" on storage.objects;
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
  and not exists (
    select 1
    from public.rider_agreements a
    where a.organization_id = (storage.foldername(name))[1]::uuid
      and a.document_path = storage.objects.name
      and a.status = 'active'
  )
);

do $$
declare
  audit_table text;
begin
  foreach audit_table in array array[
    'rider_payment_arrangements','daily_operation_reports','daily_operation_entries'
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

create policy "daily_operation_evidence_select"
on storage.objects for select to authenticated
using (
  bucket_id = 'organization-documents'
  and array_length(storage.foldername(name),1) = 3
  and (storage.foldername(name))[2] = 'daily-operations'
  and exists (
    select 1
    from public.daily_operation_entries e
    join public.daily_operation_reports r on r.id = e.report_id
      and r.organization_id = e.organization_id
    join public.riders rider on rider.id = r.rider_id
      and rider.organization_id = r.organization_id
    where e.evidence_path = storage.objects.name
      and r.organization_id = (storage.foldername(name))[1]::uuid
      and r.id = (storage.foldername(name))[3]::uuid
      and (
        public.has_organization_permission(r.organization_id,'manage_riders')
        or rider.profile_id = auth.uid()
      )
  )
);
create policy "daily_operation_evidence_insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'organization-documents'
  and array_length(storage.foldername(name),1) = 3
  and (storage.foldername(name))[2] = 'daily-operations'
  and exists (
    select 1
    from public.daily_operation_reports r
    join public.riders rider on rider.id = r.rider_id
      and rider.organization_id = r.organization_id
    where r.organization_id = (storage.foldername(name))[1]::uuid
      and r.id = (storage.foldername(name))[3]::uuid
      and r.status in ('open','rejected')
      and rider.profile_id = auth.uid()
  )
);
create policy "daily_operation_evidence_delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'organization-documents'
  and array_length(storage.foldername(name),1) = 3
  and (storage.foldername(name))[2] = 'daily-operations'
  and exists (
    select 1
    from public.daily_operation_reports r
    join public.riders rider on rider.id = r.rider_id
      and rider.organization_id = r.organization_id
    where r.organization_id = (storage.foldername(name))[1]::uuid
      and r.id = (storage.foldername(name))[3]::uuid
      and rider.profile_id = auth.uid()
      and not exists (
        select 1
        from public.daily_operation_entries e
        where e.organization_id = r.organization_id
          and e.evidence_path = storage.objects.name
      )
  )
);

create view public.rider_daily_statements
with (security_invoker = true)
as
select
  r.id as report_id,
  r.organization_id,
  r.rider_id,
  r.motorcycle_id,
  r.report_date,
  r.currency,
  r.status,
  r.total_collections,
  r.cash_collections,
  r.mpesa_collections,
  r.total_expenses,
  r.expected_remittance,
  r.actual_remittance,
  r.outstanding_balance,
  r.discrepancy_amount,
  r.review_note
from public.daily_operation_reports r;

create view public.motorcycle_daily_activity
with (security_invoker = true)
as
select
  r.organization_id,
  r.motorcycle_id,
  m.registration_number,
  r.report_date,
  r.rider_id,
  rider.full_name as rider_name,
  r.status,
  r.opening_odometer,
  r.closing_odometer,
  r.total_collections,
  r.total_expenses,
  r.currency
from public.daily_operation_reports r
join public.motorcycles m on m.id = r.motorcycle_id
  and m.organization_id = r.organization_id
join public.riders rider on rider.id = r.rider_id
  and rider.organization_id = r.organization_id;

create view public.daily_operations_alerts
with (security_invoker = true)
as
with report_days as (
  select generate_series(current_date - 6, current_date, interval '1 day')::date as report_date
),
missing_reports as (
  select distinct on (a.organization_id, a.rider_id, d.report_date)
    a.organization_id,
    a.rider_id,
    a.motorcycle_id,
    d.report_date,
    'missing_report'::text as alert_type,
    'Daily report has not been submitted'::text as description,
    null::numeric(14,2) as amount,
    'KES'::char(3) as currency
  from public.rider_assignments a
  join report_days d on a.assigned_from::date <= d.report_date
    and (a.assigned_to is null or a.assigned_to::date >= d.report_date)
  join public.riders rider on rider.id = a.rider_id
    and rider.organization_id = a.organization_id
  where public.has_organization_permission(a.organization_id,'manage_riders')
    and not exists (
      select 1 from public.daily_operation_reports r
      where r.organization_id = a.organization_id
        and r.rider_id = a.rider_id
        and r.report_date = d.report_date
        and r.status in ('submitted','approved')
    )
  order by a.organization_id, a.rider_id, d.report_date desc,
    (a.status = 'active') desc, a.assigned_from desc
),
overdue_submitted_reports as (
  select
    r.organization_id,
    r.rider_id,
    r.motorcycle_id,
    r.report_date,
    'overdue_remittance'::text as alert_type,
    'Expected remittance is still outstanding'::text as description,
    r.outstanding_balance as amount,
    r.currency
  from public.daily_operation_reports r
  where public.has_organization_permission(r.organization_id,'manage_riders')
    and r.status in ('submitted','approved')
    and r.expected_remittance is not null
    and r.outstanding_balance > 0.01
    and r.report_date < current_date
),
fixed_due_days as (
  select
    a.organization_id,
    a.rider_id,
    a.id as arrangement_id,
    d.report_date,
    a.currency,
    a.fixed_amount as expected_amount
  from public.rider_payment_arrangements a
  cross join report_days d
  where public.has_organization_permission(a.organization_id,'manage_riders')
    and a.status in ('active','ended')
    and a.method = 'fixed'
    and a.frequency = 'daily'
    and a.effective_from <= d.report_date
    and (a.effective_to is null or a.effective_to >= d.report_date)
),
overdue_missing_fixed_daily as (
  select
    d.organization_id,
    d.rider_id,
    null::uuid as motorcycle_id,
    d.report_date,
    'overdue_remittance'::text as alert_type,
    'Fixed daily remittance is overdue; the daily report is missing'::text as description,
    d.expected_amount as amount,
    d.currency
  from fixed_due_days d
  where d.report_date < current_date
    and not exists (
      select 1 from public.daily_operation_reports r
      where r.organization_id = d.organization_id
        and r.rider_id = d.rider_id
        and r.report_date = d.report_date
        and r.status in ('submitted','approved')
    )
),
weekly_due_days as (
  select
    a.organization_id,
    a.rider_id,
    a.id as arrangement_id,
    (week_start.week_start::date + (a.weekly_due_weekday - 1)) as due_date,
    week_start.week_start::date as week_start,
    a.currency,
    a.fixed_amount as expected_amount
  from public.rider_payment_arrangements a
  cross join lateral generate_series(
    date_trunc('week', current_date - interval '7 weeks'),
    date_trunc('week', current_date),
    interval '1 week'
  ) as week_start(week_start)
  where public.has_organization_permission(a.organization_id,'manage_riders')
    and a.status in ('active','ended')
    and a.method = 'fixed'
    and a.frequency = 'weekly'
    and a.effective_from <=
      (week_start.week_start::date + (a.weekly_due_weekday - 1))
    and (a.effective_to is null or
      a.effective_to >=
        (week_start.week_start::date + (a.weekly_due_weekday - 1)))
),
overdue_missing_fixed_weekly as (
  select
    d.organization_id,
    d.rider_id,
    null::uuid as motorcycle_id,
    d.due_date as report_date,
    'overdue_remittance'::text as alert_type,
    'Fixed weekly remittance is overdue'::text as description,
    greatest(
      d.expected_amount - coalesce((
        select sum(r.actual_remittance)
        from public.daily_operation_reports r
        where r.organization_id = d.organization_id
          and r.rider_id = d.rider_id
          and r.report_date >= d.week_start
          and r.report_date <= d.due_date
          and r.status in ('submitted','approved')
      ),0),
      0
    ) as amount,
    d.currency
  from weekly_due_days d
  where d.due_date < current_date
    and not exists (
      select 1 from public.daily_operation_reports r
      where r.organization_id = d.organization_id
        and r.rider_id = d.rider_id
        and r.report_date = d.due_date
        and r.status in ('submitted','approved')
    )
)
select * from missing_reports
union all
select * from overdue_submitted_reports
union all
select * from overdue_missing_fixed_daily
union all
select * from overdue_missing_fixed_weekly;

grant select on public.rider_daily_statements to authenticated;
grant select on public.motorcycle_daily_activity to authenticated;
grant select on public.daily_operations_alerts to authenticated;

commit;
