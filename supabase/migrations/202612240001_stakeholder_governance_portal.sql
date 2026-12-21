begin;

insert into public.permissions (key, description)
values (
  'manage_stakeholders',
  'Manage stakeholder records, relationship roles, and governance requests'
)
on conflict (key) do update set description = excluded.description;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key = 'manage_stakeholders'
where r.is_founder
on conflict do nothing;

alter table public.stakeholders
  add column portal_user_id uuid references auth.users(id) on delete set null;

create unique index stakeholders_one_portal_user_per_org
  on public.stakeholders (organization_id, portal_user_id)
  where portal_user_id is not null;

create or replace function public.prevent_stakeholder_identity_reassignment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.organization_id is distinct from old.organization_id then
    raise exception 'Stakeholders cannot be moved between organizations';
  end if;
  if auth.uid() is not null
    and (
      (tg_op = 'INSERT' and new.portal_user_id is not null)
      or (
        tg_op = 'UPDATE'
        and new.portal_user_id is distinct from old.portal_user_id
      )
    )
    and not public.is_organization_founder(new.organization_id) then
    raise exception 'Founder approval is required to link stakeholder portal accounts';
  end if;
  return new;
end;
$$;

create trigger stakeholders_identity_reassignment_guard
before insert or update on public.stakeholders
for each row execute function public.prevent_stakeholder_identity_reassignment();

create table public.stakeholder_relationship_roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  stakeholder_id uuid not null,
  role text not null check (role in (
    'founder',
    'shareholder',
    'motorcycle_asset_owner',
    'capital_contributor',
    'lender',
    'operational_partner',
    'other_contractual_stakeholder'
  )),
  effective_from date not null default current_date,
  effective_to date,
  created_at timestamptz not null default now(),
  constraint stakeholder_role_dates_valid
    check (effective_to is null or effective_to >= effective_from),
  constraint stakeholder_role_effective_unique
    unique (organization_id, stakeholder_id, role, effective_from),
  constraint stakeholder_role_org_fkey
    foreign key (stakeholder_id, organization_id)
    references public.stakeholders(id, organization_id) on delete restrict
);

alter table public.stakeholder_agreements
  add column arrangement_type text check (arrangement_type in (
    'ownership',
    'loan',
    'capital_commitment',
    'revenue_share',
    'fixed_payment',
    'operational_partnership',
    'other'
  )),
  add column payment_frequency text check (payment_frequency in (
    'daily','weekly','monthly','once','custom'
  )),
  add column payment_amount numeric(14,2) check (payment_amount is null or payment_amount >= 0),
  add column currency char(3) check (currency is null or currency ~ '^[A-Z]{3}$'),
  add column share_percentage numeric(5,2) check (
    share_percentage is null or share_percentage between 0 and 100
  ),
  add column share_basis text check (share_basis in (
    'gross_revenue','net_profit','other'
  )),
  add column capital_commitment numeric(14,2) check (
    capital_commitment is null or capital_commitment >= 0
  ),
  add column loan_principal numeric(14,2) check (
    loan_principal is null or loan_principal >= 0
  ),
  add column interest_rate numeric(7,4) check (
    interest_rate is null or interest_rate between 0 and 100
  ),
  add constraint agreement_percentage_basis_pair check (
    (share_percentage is null and share_basis is null)
    or (share_percentage is not null and share_basis is not null)
  ),
  add constraint stakeholder_agreements_id_organization_unique
    unique (id, organization_id),
  add constraint stakeholder_agreements_id_org_stakeholder_unique
    unique (id, organization_id, stakeholder_id);

create table public.stakeholder_agreement_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  agreement_id uuid not null,
  stakeholder_id uuid not null,
  action text not null check (action in ('created','updated')),
  actor_id uuid references auth.users(id) on delete set null,
  previous_data jsonb,
  current_data jsonb not null,
  created_at timestamptz not null default now(),
  constraint agreement_version_org_fkey
    foreign key (agreement_id, organization_id)
    references public.stakeholder_agreements(id, organization_id) on delete restrict,
  constraint agreement_version_stakeholder_org_fkey
    foreign key (stakeholder_id, organization_id)
    references public.stakeholders(id, organization_id) on delete restrict
);

create table public.stakeholder_governance_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  stakeholder_id uuid,
  agreement_id uuid,
  request_type text not null check (request_type in (
    'new_arrangement',
    'agreement_change',
    'ownership_change',
    'capital_withdrawal',
    'profit_distribution',
    'major_expenditure'
  )),
  motorcycle_id uuid,
  amount numeric(14,2) check (amount is null or amount > 0),
  currency char(3) check (currency is null or currency ~ '^[A-Z]{3}$'),
  details jsonb not null default '{}'::jsonb check (
    jsonb_typeof(details) = 'object' and jsonb_object_length(details) > 0
  ),
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  submitted_by uuid not null references auth.users(id) on delete restrict,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  constraint governance_stakeholder_org_fkey
    foreign key (stakeholder_id, organization_id)
    references public.stakeholders(id, organization_id) on delete restrict,
  constraint governance_agreement_org_fkey
    foreign key (agreement_id, organization_id)
    references public.stakeholder_agreements(id, organization_id) on delete restrict,
  constraint governance_agreement_stakeholder_org_fkey
    foreign key (agreement_id, organization_id, stakeholder_id)
    references public.stakeholder_agreements(id, organization_id, stakeholder_id) on delete restrict,
  constraint governance_motorcycle_org_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles(id, organization_id) on delete restrict,
  constraint governance_review_complete check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null)
  ),
  constraint governance_request_subject_valid check (
    (request_type in (
      'new_arrangement','agreement_change','ownership_change',
      'capital_withdrawal','profit_distribution'
    ) and stakeholder_id is not null)
    or request_type = 'major_expenditure'
  ),
  constraint governance_request_link_valid check (
    (request_type = 'agreement_change' and agreement_id is not null)
    or (request_type <> 'agreement_change' and agreement_id is null)
  ),
  constraint governance_request_motorcycle_valid check (
    (request_type = 'ownership_change' and motorcycle_id is not null)
    or (request_type <> 'ownership_change' and motorcycle_id is null)
  ),
  constraint governance_request_amount_valid check (
    (request_type in (
      'capital_withdrawal','profit_distribution','major_expenditure'
    ) and amount is not null and currency is not null)
    or (
      request_type not in (
        'capital_withdrawal','profit_distribution','major_expenditure'
      ) and amount is null and currency is null
    )
  ),
  constraint stakeholder_governance_request_id_org_unique unique (id, organization_id)
);

create table public.stakeholder_approval_history (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  request_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('submitted','approved','rejected')),
  note text,
  created_at timestamptz not null default now(),
  constraint stakeholder_approval_request_org_fkey
    foreign key (request_id, organization_id)
    references public.stakeholder_governance_requests(id, organization_id) on delete restrict
);

create index stakeholder_relationship_roles_org_stakeholder
  on public.stakeholder_relationship_roles (organization_id, stakeholder_id);
create index stakeholder_governance_requests_org_status
  on public.stakeholder_governance_requests (organization_id, status, created_at desc);
create index stakeholder_agreement_versions_org_agreement
  on public.stakeholder_agreement_versions (organization_id, agreement_id, created_at desc);

create or replace function public.record_stakeholder_request_submission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.stakeholder_approval_history (
    organization_id, request_id, actor_id, action, note
  ) values (
    new.organization_id, new.id, auth.uid(), 'submitted', null
  );
  return new;
end;
$$;

create trigger stakeholder_request_submission_history
after insert on public.stakeholder_governance_requests
for each row execute function public.record_stakeholder_request_submission();

create or replace function public.record_stakeholder_agreement_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Stakeholder agreements cannot be deleted';
  end if;

  insert into public.stakeholder_agreement_versions (
    organization_id, agreement_id, stakeholder_id, action, actor_id,
    previous_data, current_data
  ) values (
    new.organization_id,
    new.id,
    new.stakeholder_id,
    case when tg_op = 'INSERT' then 'created' else 'updated' end,
    auth.uid(),
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,
    to_jsonb(new)
  );
  return new;
end;
$$;

create trigger stakeholder_agreement_version_log
after insert or update or delete on public.stakeholder_agreements
for each row execute function public.record_stakeholder_agreement_version();

create or replace function public.prevent_stakeholder_history_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'Stakeholder approval and agreement history is immutable';
end;
$$;

create trigger stakeholder_agreement_versions_immutable
before update or delete on public.stakeholder_agreement_versions
for each row execute function public.prevent_stakeholder_history_mutation();
create trigger stakeholder_approval_history_immutable
before update or delete on public.stakeholder_approval_history
for each row execute function public.prevent_stakeholder_history_mutation();

create trigger stakeholder_roles_audit
after insert or update or delete on public.stakeholder_relationship_roles
for each row execute function public.write_audit_log();
create trigger stakeholder_requests_audit
after insert or update on public.stakeholder_governance_requests
for each row execute function public.write_audit_log();

alter table public.stakeholder_relationship_roles enable row level security;
alter table public.stakeholder_agreement_versions enable row level security;
alter table public.stakeholder_governance_requests enable row level security;
alter table public.stakeholder_approval_history enable row level security;

drop policy if exists "stakeholders_member_select" on public.stakeholders;
create policy "stakeholders_authorized_select" on public.stakeholders
  for select to authenticated using (
    public.is_organization_founder(organization_id)
    or public.has_organization_permission(organization_id, 'manage_stakeholders')
    or portal_user_id = auth.uid()
  );

drop policy if exists "agreements_member_select" on public.stakeholder_agreements;
drop policy if exists "agreements_writer_insert" on public.stakeholder_agreements;
drop policy if exists "agreements_writer_update" on public.stakeholder_agreements;
create policy "agreements_authorized_select" on public.stakeholder_agreements
  for select to authenticated using (
    public.is_organization_founder(organization_id)
    or public.has_organization_permission(organization_id, 'manage_stakeholders')
    or exists (
      select 1 from public.stakeholders s
      where s.id = stakeholder_agreements.stakeholder_id
        and s.organization_id = stakeholder_agreements.organization_id
        and s.portal_user_id = auth.uid()
    )
  );

drop policy if exists "ownership_member_select" on public.ownership_records;
drop policy if exists "ownership_founder_insert" on public.ownership_records;
drop policy if exists "ownership_founder_update" on public.ownership_records;
create policy "ownership_authorized_select" on public.ownership_records
  for select to authenticated using (
    public.is_organization_founder(organization_id)
    or public.has_organization_permission(organization_id, 'manage_stakeholders')
    or exists (
      select 1 from public.stakeholders s
      where s.id = ownership_records.stakeholder_id
        and s.organization_id = ownership_records.organization_id
        and s.portal_user_id = auth.uid()
    )
  );

create policy "stakeholder_roles_authorized_select"
on public.stakeholder_relationship_roles for select to authenticated using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_stakeholders')
  or exists (
    select 1 from public.stakeholders s
    where s.id = stakeholder_relationship_roles.stakeholder_id
      and s.organization_id = stakeholder_relationship_roles.organization_id
      and s.portal_user_id = auth.uid()
  )
);
create policy "stakeholder_roles_manager_insert"
on public.stakeholder_relationship_roles for insert to authenticated with check (
  public.has_organization_permission(organization_id, 'manage_stakeholders')
);
create policy "stakeholder_roles_manager_update"
on public.stakeholder_relationship_roles for update to authenticated
using (public.has_organization_permission(organization_id, 'manage_stakeholders'))
with check (public.has_organization_permission(organization_id, 'manage_stakeholders'));

create policy "agreement_versions_authorized_select"
on public.stakeholder_agreement_versions for select to authenticated using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_stakeholders')
  or exists (
    select 1 from public.stakeholders s
    where s.id = stakeholder_agreement_versions.stakeholder_id
      and s.organization_id = stakeholder_agreement_versions.organization_id
      and s.portal_user_id = auth.uid()
  )
);

create policy "governance_requests_authorized_select"
on public.stakeholder_governance_requests for select to authenticated using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_stakeholders')
  or exists (
    select 1 from public.stakeholders s
    where s.id = stakeholder_governance_requests.stakeholder_id
      and s.organization_id = stakeholder_governance_requests.organization_id
      and s.portal_user_id = auth.uid()
  )
);
create policy "governance_requests_manager_insert"
on public.stakeholder_governance_requests for insert to authenticated with check (
  public.has_organization_permission(organization_id, 'manage_stakeholders')
  and submitted_by = auth.uid()
  and status = 'pending'
);

create policy "stakeholder_approval_history_authorized_select"
on public.stakeholder_approval_history for select to authenticated using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'manage_stakeholders')
  or exists (
    select 1
    from public.stakeholder_governance_requests g
    join public.stakeholders s on s.id = g.stakeholder_id
      and s.organization_id = g.organization_id
    where g.id = stakeholder_approval_history.request_id
      and g.organization_id = stakeholder_approval_history.organization_id
      and s.portal_user_id = auth.uid()
  )
);

drop policy if exists "transactions_financial_or_rider_select"
  on public.financial_transactions;
create policy "transactions_financial_rider_or_stakeholder_select"
on public.financial_transactions for select to authenticated using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'view_financial_reports')
  or public.has_organization_permission(organization_id, 'create_transactions')
  or public.has_organization_permission(organization_id, 'modify_transactions')
  or (
    financial_transactions.rider_id is not null
    and public.has_organization_permission(organization_id, 'manage_riders')
  )
  or exists (
    select 1 from public.riders r
    where r.id = financial_transactions.rider_id
      and r.organization_id = financial_transactions.organization_id
      and r.profile_id = auth.uid()
  )
  or exists (
    select 1 from public.stakeholders s
    where s.id = financial_transactions.stakeholder_id
      and s.organization_id = financial_transactions.organization_id
      and s.portal_user_id = auth.uid()
  )
);

drop policy if exists "financial_journal_entries_member_select"
  on public.financial_journal_entries;
create policy "financial_journal_entries_authorized_select"
on public.financial_journal_entries for select to authenticated using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'view_financial_reports')
  or public.has_organization_permission(organization_id, 'create_transactions')
  or public.has_organization_permission(organization_id, 'modify_transactions')
  or exists (
    select 1 from public.financial_journal_lines line
    where line.journal_entry_id = financial_journal_entries.id
      and line.organization_id = financial_journal_entries.organization_id
      and line.stakeholder_id is not null
      and exists (
        select 1 from public.stakeholders s
        where s.id = line.stakeholder_id
          and s.organization_id = line.organization_id
          and s.portal_user_id = auth.uid()
      )
  )
);

drop policy if exists "financial_journal_lines_member_select"
  on public.financial_journal_lines;
create policy "financial_journal_lines_authorized_select"
on public.financial_journal_lines for select to authenticated using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'view_financial_reports')
  or public.has_organization_permission(organization_id, 'create_transactions')
  or public.has_organization_permission(organization_id, 'modify_transactions')
  or (
    stakeholder_id is not null
    and exists (
      select 1 from public.stakeholders s
      where s.id = financial_journal_lines.stakeholder_id
        and s.organization_id = financial_journal_lines.organization_id
        and s.portal_user_id = auth.uid()
    )
  )
);

create or replace view public.stakeholder_financial_statement
with (security_invoker = true)
as
select
  txn.stakeholder_id,
  txn.organization_id,
  txn.id as transaction_id,
  txn.occurred_at,
  txn.description,
  txn.type,
  txn.financial_kind,
  txn.amount,
  txn.currency,
  txn.payment_method,
  entry.entry_date as posted_date
from public.financial_transactions txn
join public.financial_journal_entries entry
  on entry.source_transaction_id = txn.id
  and entry.organization_id = txn.organization_id
where txn.status = 'posted'
  and txn.stakeholder_id is not null
  and entry.status = 'posted';

revoke all on public.stakeholder_financial_statement from public, anon;
grant select on public.stakeholder_financial_statement to authenticated;

create or replace view public.stakeholder_owned_assets
as
select
  ownership.stakeholder_id,
  ownership.organization_id,
  ownership.motorcycle_id,
  motorcycle.registration_number,
  motorcycle.make,
  motorcycle.model,
  motorcycle.year,
  motorcycle.status as motorcycle_status,
  ownership.ownership_percentage,
  ownership.effective_from,
  ownership.effective_to,
  ownership.status
from public.ownership_records ownership
join public.stakeholders stakeholder
  on stakeholder.id = ownership.stakeholder_id
  and stakeholder.organization_id = ownership.organization_id
join public.motorcycles motorcycle
  on motorcycle.id = ownership.motorcycle_id
  and motorcycle.organization_id = ownership.organization_id
where stakeholder.portal_user_id = auth.uid();

revoke all on public.stakeholder_owned_assets from public, anon;
grant select on public.stakeholder_owned_assets to authenticated;

create or replace function public.link_stakeholder_portal_user(
  p_organization_id uuid,
  p_stakeholder_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_organization_founder(p_organization_id) then
    raise exception 'Founder permission required to link a stakeholder account';
  end if;
  if p_user_id is null then
    raise exception 'An existing authenticated user is required';
  end if;
  if not exists (
    select 1 from public.stakeholders s
    where s.id = p_stakeholder_id
      and s.organization_id = p_organization_id
  ) then
    raise exception 'Stakeholder not found in this organization';
  end if;

  update public.stakeholders
  set portal_user_id = p_user_id,
      updated_at = now()
  where id = p_stakeholder_id
    and organization_id = p_organization_id;
end;
$$;

revoke execute on function public.link_stakeholder_portal_user(uuid,uuid,uuid)
  from public, anon;
grant execute on function public.link_stakeholder_portal_user(uuid,uuid,uuid)
  to authenticated;

create or replace function public.review_stakeholder_governance_request(
  p_request_id uuid,
  p_approve boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.stakeholder_governance_requests%rowtype;
  v_title text;
  v_arrangement_type text;
  v_effective_date date;
  v_expiry_date date;
  v_motorcycle_id uuid;
  v_ownership_percentage numeric(5,2);
  v_supersede_id uuid;
  v_document_path text;
begin
  select * into v_request
  from public.stakeholder_governance_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Governance request not found';
  end if;
  if not public.is_organization_founder(v_request.organization_id) then
    raise exception 'Founder approval required';
  end if;
  if v_request.status <> 'pending' then
    raise exception 'Only pending requests can be reviewed';
  end if;
  if not p_approve and nullif(trim(p_note), '') is null then
    raise exception 'A reason is required when rejecting a request';
  end if;

  if p_approve and v_request.request_type in ('new_arrangement','agreement_change') then
    if (v_request.details ? 'payment_amount'
        and nullif(v_request.details->>'payment_amount', '') is not null
        and (v_request.details->>'payment_amount') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$')
      or (v_request.details ? 'capital_commitment'
        and nullif(v_request.details->>'capital_commitment', '') is not null
        and (v_request.details->>'capital_commitment') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$')
      or (v_request.details ? 'loan_principal'
        and nullif(v_request.details->>'loan_principal', '') is not null
        and (v_request.details->>'loan_principal') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$')
      or (v_request.details ? 'share_percentage'
        and nullif(v_request.details->>'share_percentage', '') is not null
        and (v_request.details->>'share_percentage') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$')
      or (v_request.details ? 'interest_rate'
        and nullif(v_request.details->>'interest_rate', '') is not null
        and (v_request.details->>'interest_rate') !~ '^[0-9]{1,3}([.][0-9]{1,4})?$') then
      raise exception 'Agreement financial values must use supported decimal precision';
    end if;

    v_document_path := nullif(v_request.details->>'document_path', '');
    if v_document_path is not null and (
      v_document_path not like (
        v_request.organization_id::text || '/stakeholders/' ||
        v_request.stakeholder_id::text || '/%'
      )
      or not exists (
        select 1
        from public.organization_documents document
        join storage.objects stored_file
          on stored_file.bucket_id = document.storage_bucket
          and stored_file.name = document.storage_object_path
        where document.organization_id = v_request.organization_id
          and document.storage_bucket = 'organization-documents'
          and document.storage_object_path = v_document_path
      )
    ) then
      raise exception 'Agreement document must be stored for this stakeholder in private organization storage';
    end if;
  end if;

  if p_approve and v_request.request_type in (
    'capital_withdrawal','profit_distribution','major_expenditure'
  ) and nullif(trim(v_request.details->>'description'), '') is null then
    raise exception 'Describe the financial governance request before approval';
  end if;

  if p_approve and v_request.request_type = 'new_arrangement' then
    v_title := nullif(trim(v_request.details->>'title'), '');
    v_arrangement_type := v_request.details->>'arrangement_type';
    v_effective_date := (v_request.details->>'effective_date')::date;
    v_expiry_date := nullif(v_request.details->>'expiry_date', '')::date;
    if v_title is null or char_length(v_title) > 180 then
      raise exception 'A valid agreement title is required';
    end if;
    if v_arrangement_type is null or v_arrangement_type not in (
      'ownership','loan','capital_commitment','revenue_share',
      'fixed_payment','operational_partnership','other'
    ) then
      raise exception 'A valid arrangement type is required';
    end if;
    if v_effective_date is null then
      raise exception 'An effective date is required';
    end if;

    insert into public.stakeholder_agreements (
      organization_id, stakeholder_id, title, terms, effective_date, expiry_date,
      status, arrangement_type, payment_frequency, payment_amount, currency,
      share_percentage, share_basis, capital_commitment, loan_principal, interest_rate,
      document_path
    ) values (
      v_request.organization_id,
      v_request.stakeholder_id,
      v_title,
      nullif(trim(v_request.details->>'terms'), ''),
      v_effective_date,
      v_expiry_date,
      'active',
      v_arrangement_type,
      nullif(v_request.details->>'payment_frequency', ''),
      nullif(v_request.details->>'payment_amount', '')::numeric,
      nullif(v_request.details->>'currency', ''),
      nullif(v_request.details->>'share_percentage', '')::numeric,
      nullif(v_request.details->>'share_basis', ''),
      nullif(v_request.details->>'capital_commitment', '')::numeric,
      nullif(v_request.details->>'loan_principal', '')::numeric,
      nullif(v_request.details->>'interest_rate', '')::numeric,
      nullif(v_request.details->>'document_path', '')
    );
  elsif p_approve and v_request.request_type = 'agreement_change' then
    update public.stakeholder_agreements agreement
    set title = coalesce(nullif(trim(v_request.details->>'title'), ''), agreement.title),
        terms = case when v_request.details ? 'terms'
          then nullif(trim(v_request.details->>'terms'), '') else agreement.terms end,
        effective_date = coalesce(
          nullif(v_request.details->>'effective_date', '')::date,
          agreement.effective_date
        ),
        expiry_date = case when v_request.details ? 'expiry_date'
          then nullif(v_request.details->>'expiry_date', '')::date else agreement.expiry_date end,
        arrangement_type = coalesce(
          nullif(v_request.details->>'arrangement_type', ''),
          agreement.arrangement_type
        ),
        payment_frequency = case when v_request.details ? 'payment_frequency'
          then nullif(v_request.details->>'payment_frequency', '')
          else agreement.payment_frequency end,
        payment_amount = case when v_request.details ? 'payment_amount'
          then nullif(v_request.details->>'payment_amount', '')::numeric
          else agreement.payment_amount end,
        currency = case when v_request.details ? 'currency'
          then nullif(v_request.details->>'currency', '') else agreement.currency end,
        share_percentage = case when v_request.details ? 'share_percentage'
          then nullif(v_request.details->>'share_percentage', '')::numeric
          else agreement.share_percentage end,
        share_basis = case when v_request.details ? 'share_basis'
          then nullif(v_request.details->>'share_basis', '') else agreement.share_basis end,
        capital_commitment = case when v_request.details ? 'capital_commitment'
          then nullif(v_request.details->>'capital_commitment', '')::numeric
          else agreement.capital_commitment end,
        loan_principal = case when v_request.details ? 'loan_principal'
          then nullif(v_request.details->>'loan_principal', '')::numeric
          else agreement.loan_principal end,
        interest_rate = case when v_request.details ? 'interest_rate'
          then nullif(v_request.details->>'interest_rate', '')::numeric
          else agreement.interest_rate end,
        document_path = coalesce(
          nullif(v_request.details->>'document_path', ''),
          agreement.document_path
        ),
        updated_at = now()
    where agreement.id = v_request.agreement_id
      and agreement.organization_id = v_request.organization_id
      and agreement.status <> 'terminated';

    if not found then
      raise exception 'Agreement not found or already terminated';
    end if;
  elsif p_approve and v_request.request_type = 'ownership_change' then
    v_motorcycle_id := (v_request.details->>'motorcycle_id')::uuid;
    v_effective_date := (v_request.details->>'effective_from')::date;
    v_ownership_percentage := (v_request.details->>'ownership_percentage')::numeric;
    v_supersede_id := nullif(v_request.details->>'supersede_ownership_id', '')::uuid;

    if v_motorcycle_id is distinct from v_request.motorcycle_id
      or v_effective_date is null
      or v_ownership_percentage is null
      or v_ownership_percentage <= 0
      or v_ownership_percentage > 100 then
      raise exception 'Valid motorcycle, effective date, and ownership share are required';
    end if;

    if v_supersede_id is not null then
      update public.ownership_records
      set effective_to = v_effective_date - 1,
          status = 'ended',
          updated_at = now()
      where id = v_supersede_id
        and organization_id = v_request.organization_id
        and motorcycle_id = v_motorcycle_id
        and status = 'active';
      if not found then
        raise exception 'The ownership record to replace is not active for this motorcycle';
      end if;
    end if;

    insert into public.ownership_records (
      organization_id, motorcycle_id, stakeholder_id,
      ownership_percentage, effective_from, status
    ) values (
      v_request.organization_id, v_motorcycle_id, v_request.stakeholder_id,
      v_ownership_percentage, v_effective_date, 'active'
    );
  end if;

  update public.stakeholder_governance_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = nullif(trim(p_note), '')
  where id = v_request.id;

  insert into public.stakeholder_approval_history (
    organization_id, request_id, actor_id, action, note
  ) values (
    v_request.organization_id,
    v_request.id,
    auth.uid(),
    case when p_approve then 'approved' else 'rejected' end,
    nullif(trim(p_note), '')
  );
end;
$$;

revoke execute on function public.review_stakeholder_governance_request(uuid,boolean,text)
  from public, anon;
grant execute on function public.review_stakeholder_governance_request(uuid,boolean,text)
  to authenticated;

create policy "stakeholder_agreement_documents_select"
on storage.objects for select to authenticated using (
  bucket_id = 'organization-documents'
  and exists (
    select 1
    from public.stakeholder_agreements agreement
    join public.stakeholders stakeholder
      on stakeholder.id = agreement.stakeholder_id
      and stakeholder.organization_id = agreement.organization_id
    where agreement.document_path = storage.objects.name
      and stakeholder.portal_user_id = auth.uid()
  )
  or (
    bucket_id = 'organization-documents'
    and exists (
      select 1
      from public.stakeholder_agreement_versions version
      join public.stakeholders stakeholder
        on stakeholder.id = version.stakeholder_id
        and stakeholder.organization_id = version.organization_id
      where stakeholder.portal_user_id = auth.uid()
        and (
          version.current_data->>'document_path' = storage.objects.name
          or version.previous_data->>'document_path' = storage.objects.name
        )
    )
  )
);

revoke all on public.stakeholders, public.stakeholder_agreements,
  public.ownership_records, public.stakeholder_relationship_roles,
  public.stakeholder_agreement_versions, public.stakeholder_governance_requests,
  public.stakeholder_approval_history
  from public, anon;
grant select, insert, update on public.stakeholders to authenticated;
grant select on public.stakeholder_agreements, public.ownership_records
  to authenticated;
grant select, insert, update on public.stakeholder_relationship_roles
  to authenticated;
grant select, insert on public.stakeholder_governance_requests to authenticated;
grant select on public.stakeholder_agreement_versions,
  public.stakeholder_approval_history to authenticated;

commit;
