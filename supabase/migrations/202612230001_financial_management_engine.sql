-- Verified financial postings, reconciliation, reporting, and target history.

begin;

insert into public.permissions (key, description)
values (
  'view_financial_reports',
  'View verified financial statements and rider performance summaries'
)
on conflict (key) do update set description = excluded.description;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key = 'view_financial_reports'
where r.is_founder
  or exists (
    select 1
    from public.role_permissions existing_role_permission
    join public.permissions existing_permission
      on existing_permission.id = existing_role_permission.permission_id
    where existing_role_permission.role_id = r.id
      and existing_permission.key in ('create_transactions','modify_transactions')
  )
on conflict do nothing;

drop policy if exists "transactions_finance_insert"
  on public.financial_transactions;
drop policy if exists "transactions_finance_update"
  on public.financial_transactions;
drop policy if exists "transactions_member_select"
  on public.financial_transactions;

create policy "transactions_financial_or_rider_select"
on public.financial_transactions for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'view_financial_reports')
  or public.has_organization_permission(organization_id, 'create_transactions')
  or public.has_organization_permission(organization_id, 'modify_transactions')
  or (
    financial_transactions.rider_id is not null
    and public.has_organization_permission(organization_id, 'manage_riders')
  )
  or exists (
    select 1
    from public.riders rider
    where rider.id = financial_transactions.rider_id
      and rider.organization_id = financial_transactions.organization_id
      and rider.profile_id = auth.uid()
  )
);

alter table public.financial_transactions
  drop constraint financial_transactions_type_check;

alter table public.financial_transactions
  add constraint financial_transactions_type_check
    check (type in (
      'income','expense','distribution','capital','refund','loan','settlement','transfer'
    )),
  add column financial_kind text,
  add column payment_method text,
  add column transfer_to_method text,
  add column reference_number text,
  add column due_date date,
  add column principal_amount numeric(14,2),
  add column interest_amount numeric(14,2),
  add column source_daily_report_id uuid,
  add constraint financial_transactions_id_organization_unique
    unique (id, organization_id),
  add constraint financial_transactions_kind_check check (
    financial_kind is null or financial_kind in (
      'rider_remittance','other_revenue','fuel','maintenance','operating_expense',
      'asset_acquisition','receivable_invoice','receivable_collection',
      'payable_bill','payable_payment','loan_received','loan_repayment',
      'capital_contribution','stakeholder_obligation','stakeholder_payment',
      'distribution','refund','cash_transfer'
    )
  ),
  add constraint financial_transactions_payment_method_check check (
    payment_method is null or payment_method in (
      'cash','mpesa','bank','accounts_receivable','accounts_payable',
      'stakeholder_obligation'
    )
  ),
  add constraint financial_transactions_transfer_method_check check (
    transfer_to_method is null or transfer_to_method in ('cash','mpesa','bank')
  ),
  add constraint financial_transactions_amount_parts_check check (
    (principal_amount is null or principal_amount >= 0)
    and (interest_amount is null or interest_amount >= 0)
    and (
      financial_kind <> 'loan_repayment'
      or (
        principal_amount is not null
        and interest_amount is not null
        and principal_amount + interest_amount = amount
      )
    )
  ),
  add constraint financial_transactions_source_report_unique
    unique (source_daily_report_id),
  add constraint financial_transactions_source_report_organization_fkey
    foreign key (source_daily_report_id, organization_id)
    references public.daily_operation_reports (id, organization_id) on delete restrict;

alter table public.financial_targets
  add column metric text not null default 'recognized_revenue'
    check (metric in ('recognized_revenue','net_profit','cash_inflow','capital_contributions'));

create table public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  account_code text not null,
  account_name text not null,
  account_type text not null
    check (account_type in ('asset','liability','equity','revenue','expense')),
  account_kind text not null
    check (account_kind in (
      'cash','mpesa_clearing','bank','accounts_receivable','fixed_asset',
      'accounts_payable','loan_payable','stakeholder_payable','capital',
      'retained_earnings','distribution','remittance_revenue','other_revenue',
      'operating_expense','fuel_expense','maintenance_expense','other_expense',
      'interest_expense'
    )),
  created_at timestamptz not null default now(),
  constraint financial_accounts_org_code_unique unique (organization_id, account_code),
  constraint financial_accounts_id_org_unique unique (id, organization_id)
);

create table public.financial_journal_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  source_transaction_id uuid not null unique,
  entry_date date not null,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  description text not null check (char_length(description) between 2 and 500),
  status text not null default 'posted' check (status in ('posted','void')),
  posted_by uuid not null references auth.users(id) on delete restrict,
  posted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint financial_journal_source_transaction_fkey
    foreign key (source_transaction_id, organization_id)
    references public.financial_transactions (id, organization_id) on delete restrict,
  constraint financial_journal_id_org_unique unique (id, organization_id)
);

create table public.financial_journal_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  journal_entry_id uuid not null,
  account_id uuid not null,
  debit numeric(14,2) not null default 0 check (debit >= 0),
  credit numeric(14,2) not null default 0 check (credit >= 0),
  stakeholder_id uuid,
  rider_id uuid,
  motorcycle_id uuid,
  created_at timestamptz not null default now(),
  constraint financial_journal_line_one_side check (
    (debit > 0 and credit = 0) or (credit > 0 and debit = 0)
  ),
  constraint financial_journal_line_entry_org_fkey
    foreign key (journal_entry_id, organization_id)
    references public.financial_journal_entries (id, organization_id) on delete restrict,
  constraint financial_journal_line_account_org_fkey
    foreign key (account_id, organization_id)
    references public.financial_accounts (id, organization_id) on delete restrict,
  constraint financial_journal_line_stakeholder_org_fkey
    foreign key (stakeholder_id, organization_id)
    references public.stakeholders (id, organization_id) on delete restrict,
  constraint financial_journal_line_rider_org_fkey
    foreign key (rider_id, organization_id)
    references public.riders (id, organization_id) on delete restrict,
  constraint financial_journal_line_motorcycle_org_fkey
    foreign key (motorcycle_id, organization_id)
    references public.motorcycles (id, organization_id) on delete restrict
);

create index financial_journal_entries_org_date
  on public.financial_journal_entries (organization_id, entry_date desc, currency)
  where status = 'posted';
create index financial_journal_lines_org_account
  on public.financial_journal_lines (organization_id, account_id, journal_entry_id);
create index financial_journal_lines_org_dimensions
  on public.financial_journal_lines
    (organization_id, motorcycle_id, rider_id, stakeholder_id);

create table public.financial_reconciliations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  account_id uuid not null,
  as_of_date date not null,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  statement_balance numeric(14,2) not null,
  book_balance numeric(14,2) not null,
  variance numeric(14,2) not null,
  status text not null check (status in ('matched','variance')),
  reference_number text,
  notes text,
  reconciled_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint financial_reconciliation_account_org_fkey
    foreign key (account_id, organization_id)
    references public.financial_accounts (id, organization_id) on delete restrict
);

create index financial_reconciliations_org_date
  on public.financial_reconciliations (organization_id, as_of_date desc);

create table public.financial_milestone_history (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  milestone_id uuid not null references public.financial_milestones(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('insert','update')),
  old_data jsonb,
  new_data jsonb not null,
  created_at timestamptz not null default now()
);

create index financial_milestone_history_org_created
  on public.financial_milestone_history (organization_id, created_at desc);

alter table public.financial_accounts enable row level security;
alter table public.financial_journal_entries enable row level security;
alter table public.financial_journal_lines enable row level security;
alter table public.financial_reconciliations enable row level security;
alter table public.financial_milestone_history enable row level security;

create policy "financial_accounts_member_select"
on public.financial_accounts for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'view_financial_reports')
  or public.has_organization_permission(organization_id, 'create_transactions')
  or public.has_organization_permission(organization_id, 'modify_transactions')
);

create policy "financial_journal_entries_member_select"
on public.financial_journal_entries for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'view_financial_reports')
  or public.has_organization_permission(organization_id, 'create_transactions')
  or public.has_organization_permission(organization_id, 'modify_transactions')
);

create policy "financial_journal_lines_member_select"
on public.financial_journal_lines for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'view_financial_reports')
  or public.has_organization_permission(organization_id, 'create_transactions')
  or public.has_organization_permission(organization_id, 'modify_transactions')
);

create policy "financial_reconciliations_member_select"
on public.financial_reconciliations for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'view_financial_reports')
  or public.has_organization_permission(organization_id, 'modify_transactions')
);

create policy "financial_milestone_history_member_select"
on public.financial_milestone_history for select to authenticated
using (
  public.is_organization_founder(organization_id)
  or public.has_organization_permission(organization_id, 'view_financial_reports')
  or public.has_organization_permission(organization_id, 'create_transactions')
  or public.has_organization_permission(organization_id, 'modify_transactions')
);

create policy "financial_reports_daily_report_select"
on public.daily_operation_reports for select to authenticated
using (
  status = 'approved'
  and (
    public.is_organization_founder(organization_id)
    or public.has_organization_permission(organization_id, 'view_financial_reports')
    or public.has_organization_permission(organization_id, 'create_transactions')
    or public.has_organization_permission(organization_id, 'modify_transactions')
  )
);

grant select on public.financial_accounts to authenticated;
grant select on public.financial_journal_entries to authenticated;
grant select on public.financial_journal_lines to authenticated;
grant select on public.financial_reconciliations to authenticated;
grant select on public.financial_milestone_history to authenticated;

create or replace function public.ensure_financial_chart(p_organization_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.financial_accounts (
    organization_id, account_code, account_name, account_type, account_kind
  )
  select p_organization_id, chart.account_code, chart.account_name,
    chart.account_type, chart.account_kind
  from (values
    ('1000','Cash on hand','asset','cash'),
    ('1010','M-Pesa clearing','asset','mpesa_clearing'),
    ('1020','Bank account','asset','bank'),
    ('1100','Accounts receivable','asset','accounts_receivable'),
    ('1500','Motorcycle assets','asset','fixed_asset'),
    ('2000','Accounts payable','liability','accounts_payable'),
    ('2100','Loans payable','liability','loan_payable'),
    ('2200','Stakeholder obligations','liability','stakeholder_payable'),
    ('3000','Capital contributions','equity','capital'),
    ('3100','Retained earnings','equity','retained_earnings'),
    ('3200','Profit distributions','equity','distribution'),
    ('4000','Rider remittance revenue','revenue','remittance_revenue'),
    ('4100','Other revenue','revenue','other_revenue'),
    ('5000','Operating expenses','expense','operating_expense'),
    ('5100','Fuel expense','expense','fuel_expense'),
    ('5200','Maintenance expense','expense','maintenance_expense'),
    ('5300','Other expense','expense','other_expense'),
    ('5400','Loan interest expense','expense','interest_expense')
  ) as chart(account_code,account_name,account_type,account_kind)
  on conflict (organization_id, account_code) do nothing;
$$;

revoke execute on function public.ensure_financial_chart(uuid) from public, anon, authenticated;

create or replace function public.initialize_organization_financial_chart()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ensure_financial_chart(new.id);
  return new;
end;
$$;

create trigger organizations_financial_chart_init
after insert on public.organizations
for each row execute function public.initialize_organization_financial_chart();

do $$
declare
  organization_row record;
begin
  for organization_row in select id from public.organizations loop
    perform public.ensure_financial_chart(organization_row.id);
  end loop;
end;
$$;

create or replace function public.insert_financial_journal_line(
  p_entry_id uuid,
  p_organization_id uuid,
  p_account_code text,
  p_debit numeric,
  p_credit numeric,
  p_stakeholder_id uuid,
  p_rider_id uuid,
  p_motorcycle_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account_id uuid;
begin
  select id into v_account_id
  from public.financial_accounts
  where organization_id = p_organization_id
    and account_code = p_account_code;

  if v_account_id is null then
    raise exception 'Financial account % is not configured', p_account_code;
  end if;

  insert into public.financial_journal_lines (
    organization_id, journal_entry_id, account_id, debit, credit,
    stakeholder_id, rider_id, motorcycle_id
  ) values (
    p_organization_id, p_entry_id, v_account_id, p_debit, p_credit,
    p_stakeholder_id, p_rider_id, p_motorcycle_id
  );
end;
$$;

revoke execute on function public.insert_financial_journal_line(
  uuid,uuid,text,numeric,numeric,uuid,uuid,uuid
) from public, anon, authenticated;

create or replace function public.submit_financial_transaction(
  p_organization_id uuid,
  p_financial_kind text,
  p_amount numeric,
  p_currency text,
  p_payment_method text,
  p_description text,
  p_occurred_at timestamptz,
  p_stakeholder_id uuid default null,
  p_rider_id uuid default null,
  p_motorcycle_id uuid default null,
  p_due_date date default null,
  p_reference_number text default null,
  p_principal_amount numeric default null,
  p_interest_amount numeric default null,
  p_transfer_to_method text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction_type text;
  v_transaction_id uuid;
begin
  if not public.has_organization_permission(p_organization_id, 'create_transactions') then
    raise exception 'Transaction creation permission required';
  end if;

  if p_financial_kind is null or p_financial_kind not in (
    'rider_remittance','other_revenue','fuel','maintenance','operating_expense',
    'asset_acquisition','receivable_invoice','receivable_collection',
    'payable_bill','payable_payment','loan_received','loan_repayment',
    'capital_contribution','stakeholder_obligation','stakeholder_payment',
    'distribution','refund','cash_transfer'
  ) then
    raise exception 'Unknown financial transaction category';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 999999999999.99
    or p_amount <> round(p_amount, 2) then
    raise exception 'Amount must be positive and have no more than two decimal places';
  end if;
  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then
    raise exception 'Currency must be a three-letter uppercase code';
  end if;
  if p_occurred_at is null then
    raise exception 'Transaction date is required';
  end if;
  if char_length(trim(coalesce(p_description,''))) not between 2 and 500 then
    raise exception 'Description must contain between 2 and 500 characters';
  end if;
  if p_payment_method is null or p_payment_method not in (
    'cash','mpesa','bank','accounts_receivable','accounts_payable',
    'stakeholder_obligation'
  ) then
    raise exception 'Choose a supported payment method';
  end if;
  if p_financial_kind in ('rider_remittance','capital_contribution','loan_received',
      'loan_repayment','receivable_collection','payable_payment','stakeholder_payment',
      'refund')
    and p_payment_method not in ('cash','mpesa','bank') then
    raise exception 'This transaction requires a cash, M-Pesa, or bank account';
  end if;
  if p_financial_kind in ('receivable_invoice','receivable_collection')
    and p_stakeholder_id is null then
    raise exception 'Select the customer or stakeholder for this receivable';
  end if;
  if p_financial_kind in ('receivable_invoice','payable_bill','stakeholder_obligation')
    and p_due_date is null then
    raise exception 'A due date is required for this obligation';
  end if;
  if p_financial_kind in ('payable_bill','payable_payment','loan_received',
      'loan_repayment','capital_contribution','stakeholder_obligation',
      'stakeholder_payment','distribution')
    and p_stakeholder_id is null then
    raise exception 'Select the stakeholder or counterparty';
  end if;
  if p_financial_kind = 'receivable_invoice'
    and p_payment_method <> 'accounts_receivable' then
    raise exception 'Receivable invoices must use the accounts receivable method';
  end if;
  if p_financial_kind = 'payable_bill'
    and p_payment_method <> 'accounts_payable' then
    raise exception 'Payable bills must use the accounts payable method';
  end if;
  if p_financial_kind = 'stakeholder_obligation'
    and p_payment_method <> 'stakeholder_obligation' then
    raise exception 'Choose stakeholder obligation as the payment method';
  end if;
  if p_financial_kind = 'distribution'
    and p_payment_method not in ('cash','mpesa','bank','stakeholder_obligation') then
    raise exception 'Choose how the distribution is paid or owed';
  end if;
  if p_payment_method = 'accounts_receivable'
    and (p_financial_kind not in ('other_revenue','receivable_invoice')
      or p_stakeholder_id is null or p_due_date is null) then
    raise exception 'Receivables require a revenue entry, stakeholder, and due date';
  end if;
  if p_payment_method = 'accounts_payable'
    and (p_financial_kind not in (
      'fuel','maintenance','operating_expense','asset_acquisition','payable_bill'
    ) or p_stakeholder_id is null or p_due_date is null) then
    raise exception 'Payables require an eligible expense or asset, stakeholder, and due date';
  end if;
  if p_payment_method = 'stakeholder_obligation'
    and (p_financial_kind not in ('stakeholder_obligation','distribution')
      or p_stakeholder_id is null or p_due_date is null) then
    raise exception 'Stakeholder obligations require a stakeholder and due date';
  end if;
  if p_financial_kind = 'asset_acquisition' and p_motorcycle_id is null then
    raise exception 'Select the motorcycle acquired';
  end if;
  if p_financial_kind = 'rider_remittance' and p_rider_id is null then
    raise exception 'Select the rider who remitted the funds';
  end if;
  if p_financial_kind = 'loan_repayment' then
    if p_principal_amount is null or p_interest_amount is null
      or p_principal_amount < 0 or p_interest_amount < 0
      or p_principal_amount + p_interest_amount <> p_amount
      or p_principal_amount <> round(p_principal_amount, 2)
      or p_interest_amount <> round(p_interest_amount, 2) then
      raise exception 'Loan repayment must split the exact total into principal and interest';
    end if;
  elsif p_principal_amount is not null or p_interest_amount is not null then
    raise exception 'Principal and interest amounts are only valid for loan repayments';
  end if;
  if p_financial_kind = 'cash_transfer' then
    if p_payment_method not in ('cash','mpesa','bank')
      or p_transfer_to_method is null
      or p_transfer_to_method not in ('cash','mpesa','bank')
      or p_payment_method = p_transfer_to_method then
      raise exception 'Choose two different cash, M-Pesa, or bank accounts for the transfer';
    end if;
  elsif p_transfer_to_method is not null then
    raise exception 'A destination account is only valid for cash transfers';
  end if;

  v_transaction_type := case
    when p_financial_kind in ('rider_remittance','other_revenue','receivable_invoice')
      then 'income'
    when p_financial_kind in ('fuel','maintenance','operating_expense','asset_acquisition',
      'payable_bill','stakeholder_obligation') then 'expense'
    when p_financial_kind = 'distribution' then 'distribution'
    when p_financial_kind = 'capital_contribution' then 'capital'
    when p_financial_kind in ('loan_received','loan_repayment') then 'loan'
    when p_financial_kind = 'refund' then 'refund'
    when p_financial_kind = 'cash_transfer' then 'transfer'
    else 'settlement'
  end;

  insert into public.financial_transactions (
    organization_id, motorcycle_id, stakeholder_id, rider_id, type, amount,
    currency, occurred_at, description, status, created_by, financial_kind,
    payment_method, transfer_to_method, reference_number, due_date,
    principal_amount, interest_amount
  ) values (
    p_organization_id, p_motorcycle_id, p_stakeholder_id, p_rider_id,
    v_transaction_type, p_amount, p_currency, p_occurred_at, trim(p_description),
    'pending', auth.uid(), p_financial_kind, p_payment_method,
    p_transfer_to_method, nullif(trim(coalesce(p_reference_number,'')), ''),
    p_due_date, p_principal_amount, p_interest_amount
  )
  returning id into v_transaction_id;

  return v_transaction_id;
end;
$$;

revoke execute on function public.submit_financial_transaction(
  uuid,text,numeric,text,text,text,timestamptz,uuid,uuid,uuid,date,text,numeric,numeric,text
) from public, anon;
grant execute on function public.submit_financial_transaction(
  uuid,text,numeric,text,text,text,timestamptz,uuid,uuid,uuid,date,text,numeric,numeric,text
) to authenticated;

create or replace function public.record_approved_daily_remittance(
  p_organization_id uuid,
  p_report_id uuid,
  p_payment_method text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.daily_operation_reports%rowtype;
  v_transaction_id uuid;
begin
  if not public.has_organization_permission(p_organization_id, 'create_transactions') then
    raise exception 'Transaction creation permission required';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash','mpesa','bank') then
    raise exception 'Choose cash, M-Pesa, or bank for the remittance';
  end if;

  select * into v_report
  from public.daily_operation_reports
  where id = p_report_id and organization_id = p_organization_id
  for update;
  if not found or v_report.status <> 'approved' then
    raise exception 'Only an approved daily report can create a remittance record';
  end if;
  if coalesce(v_report.actual_remittance, 0) <= 0 then
    raise exception 'The approved report has no remittance to record';
  end if;

  select id into v_transaction_id
  from public.financial_transactions
  where source_daily_report_id = p_report_id;
  if v_transaction_id is not null then
    return v_transaction_id;
  end if;

  insert into public.financial_transactions (
    organization_id, motorcycle_id, rider_id, type, amount, currency,
    occurred_at, description, status, created_by, financial_kind,
    payment_method, source_daily_report_id
  ) values (
    p_organization_id, v_report.motorcycle_id, v_report.rider_id, 'income',
    v_report.actual_remittance, v_report.currency, v_report.submitted_at,
    'Approved rider remittance for ' || v_report.report_date::text,
    'pending', auth.uid(), 'rider_remittance', p_payment_method, p_report_id
  )
  returning id into v_transaction_id;

  return v_transaction_id;
end;
$$;

revoke execute on function public.record_approved_daily_remittance(uuid,uuid,text)
  from public, anon;
grant execute on function public.record_approved_daily_remittance(uuid,uuid,text)
  to authenticated;

create or replace function public.approve_financial_transaction(p_transaction_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_transaction public.financial_transactions%rowtype;
  v_entry_id uuid;
  v_payment_account text;
  v_credit_account text;
  v_debit_account text;
  v_unallocated_profit numeric(14,2);
  v_open_balance numeric(14,2);
  v_settlement_account text;
  v_settlement_amount numeric(14,2);
begin
  select * into v_transaction
  from public.financial_transactions
  where id = p_transaction_id
  for update;

  if not found then
    raise exception 'Transaction not found';
  end if;
  if not public.is_organization_founder(v_transaction.organization_id) then
    raise exception 'Founder approval required';
  end if;
  perform 1
  from public.organizations
  where id = v_transaction.organization_id
  for update;
  if v_transaction.status not in ('draft','pending') then
    raise exception 'Only draft or pending transactions can be approved';
  end if;
  if v_transaction.financial_kind is null or v_transaction.payment_method is null then
    raise exception 'Classify this legacy transaction before approving it';
  end if;
  if v_transaction.financial_kind = 'distribution' then
    select greatest(coalesce(sum(case
      when account.account_type = 'revenue' then line.credit - line.debit
      when account.account_type = 'expense' then line.credit - line.debit
      when account.account_kind = 'distribution' then -(line.debit - line.credit)
      else 0
    end), 0), 0)::numeric(14,2)
    into v_unallocated_profit
    from public.financial_journal_lines line
    join public.financial_journal_entries entry
      on entry.id = line.journal_entry_id
      and entry.organization_id = line.organization_id
    join public.financial_accounts account
      on account.id = line.account_id
      and account.organization_id = line.organization_id
    where line.organization_id = v_transaction.organization_id
      and entry.currency = v_transaction.currency
      and entry.status = 'posted';

    if v_transaction.amount > v_unallocated_profit then
      raise exception 'Distribution exceeds posted unallocated profit of % %',
        v_unallocated_profit, v_transaction.currency;
    end if;
  end if;
  v_settlement_account := case v_transaction.financial_kind
    when 'receivable_collection' then 'accounts_receivable'
    when 'payable_payment' then 'accounts_payable'
    when 'stakeholder_payment' then 'stakeholder_payable'
    when 'loan_repayment' then 'loan_payable'
    else null
  end;
  if v_settlement_account is not null then
    select coalesce(sum(case
      when account.account_type = 'asset' then line.debit - line.credit
      else line.credit - line.debit
    end), 0)::numeric(14,2)
    into v_open_balance
    from public.financial_journal_lines line
    join public.financial_journal_entries entry
      on entry.id = line.journal_entry_id
      and entry.organization_id = line.organization_id
    join public.financial_accounts account
      on account.id = line.account_id
      and account.organization_id = line.organization_id
    where line.organization_id = v_transaction.organization_id
      and line.stakeholder_id = v_transaction.stakeholder_id
      and account.account_kind = v_settlement_account
      and entry.currency = v_transaction.currency
      and entry.status = 'posted';

    v_settlement_amount := case
      when v_transaction.financial_kind = 'loan_repayment'
        then v_transaction.principal_amount
      else v_transaction.amount
    end;
    if v_settlement_amount > v_open_balance then
      raise exception 'Settlement exceeds outstanding % balance of % %',
        replace(v_settlement_account, '_', ' '),
        v_open_balance, v_transaction.currency;
    end if;
  end if;

  perform public.ensure_financial_chart(v_transaction.organization_id);

  v_payment_account := case v_transaction.payment_method
    when 'cash' then '1000'
    when 'mpesa' then '1010'
    when 'bank' then '1020'
    when 'accounts_receivable' then '1100'
    when 'accounts_payable' then '2000'
    when 'stakeholder_obligation' then '2200'
    else null
  end;

  insert into public.financial_journal_entries (
    organization_id, source_transaction_id, entry_date, currency, description, posted_by
  ) values (
    v_transaction.organization_id, v_transaction.id,
    case
      when v_transaction.source_daily_report_id is null
        then v_transaction.occurred_at::date
      else (
        select report.report_date
        from public.daily_operation_reports report
        where report.id = v_transaction.source_daily_report_id
          and report.organization_id = v_transaction.organization_id
      )
    end,
    v_transaction.currency, coalesce(v_transaction.description, v_transaction.financial_kind),
    auth.uid()
  )
  returning id into v_entry_id;

  if v_transaction.financial_kind in ('rider_remittance','other_revenue') then
    v_credit_account := case v_transaction.financial_kind
      when 'rider_remittance' then '4000' else '4100' end;
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_payment_account,
      v_transaction.amount, 0, v_transaction.stakeholder_id,
      v_transaction.rider_id, v_transaction.motorcycle_id
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_credit_account,
      0, v_transaction.amount, v_transaction.stakeholder_id,
      v_transaction.rider_id, v_transaction.motorcycle_id
    );
  elsif v_transaction.financial_kind in (
      'fuel','maintenance','operating_expense','asset_acquisition','payable_bill',
      'stakeholder_obligation'
    ) then
    v_debit_account := case v_transaction.financial_kind
      when 'fuel' then '5100'
      when 'maintenance' then '5200'
      when 'asset_acquisition' then '1500'
      else '5300'
    end;
    v_credit_account := case v_transaction.financial_kind
      when 'payable_bill' then '2000'
      when 'stakeholder_obligation' then '2200'
      else v_payment_account
    end;
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_debit_account,
      v_transaction.amount, 0, v_transaction.stakeholder_id,
      v_transaction.rider_id, v_transaction.motorcycle_id
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_credit_account,
      0, v_transaction.amount, v_transaction.stakeholder_id,
      v_transaction.rider_id, v_transaction.motorcycle_id
    );
  elsif v_transaction.financial_kind = 'receivable_invoice' then
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, '1100',
      v_transaction.amount, 0, v_transaction.stakeholder_id, null, null
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, '4100',
      0, v_transaction.amount, v_transaction.stakeholder_id, null, null
    );
  elsif v_transaction.financial_kind = 'receivable_collection' then
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_payment_account,
      v_transaction.amount, 0, v_transaction.stakeholder_id, null, null
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, '1100',
      0, v_transaction.amount, v_transaction.stakeholder_id, null, null
    );
  elsif v_transaction.financial_kind = 'payable_payment' then
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, '2000',
      v_transaction.amount, 0, v_transaction.stakeholder_id, null, null
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_payment_account,
      0, v_transaction.amount, v_transaction.stakeholder_id, null, null
    );
  elsif v_transaction.financial_kind = 'loan_received' then
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_payment_account,
      v_transaction.amount, 0, v_transaction.stakeholder_id, null, null
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, '2100',
      0, v_transaction.amount, v_transaction.stakeholder_id, null, null
    );
  elsif v_transaction.financial_kind = 'loan_repayment' then
    if v_transaction.principal_amount > 0 then
      perform public.insert_financial_journal_line(
        v_entry_id, v_transaction.organization_id, '2100',
        v_transaction.principal_amount, 0, v_transaction.stakeholder_id, null, null
      );
    end if;
    if v_transaction.interest_amount > 0 then
      perform public.insert_financial_journal_line(
        v_entry_id, v_transaction.organization_id, '5400',
        v_transaction.interest_amount, 0, v_transaction.stakeholder_id, null, null
      );
    end if;
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_payment_account,
      0, v_transaction.amount, v_transaction.stakeholder_id, null, null
    );
  elsif v_transaction.financial_kind = 'capital_contribution' then
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_payment_account,
      v_transaction.amount, 0, v_transaction.stakeholder_id, null, null
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, '3000',
      0, v_transaction.amount, v_transaction.stakeholder_id, null, null
    );
  elsif v_transaction.financial_kind = 'stakeholder_payment' then
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, '2200',
      v_transaction.amount, 0, v_transaction.stakeholder_id, null, null
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_payment_account,
      0, v_transaction.amount, v_transaction.stakeholder_id, null, null
    );
  elsif v_transaction.financial_kind = 'distribution' then
    v_credit_account := case
      when v_transaction.payment_method = 'stakeholder_obligation' then '2200'
      else v_payment_account
    end;
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, '3200',
      v_transaction.amount, 0, v_transaction.stakeholder_id, null, null
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_credit_account,
      0, v_transaction.amount, v_transaction.stakeholder_id, null, null
    );
  elsif v_transaction.financial_kind = 'refund' then
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, '4100',
      v_transaction.amount, 0, v_transaction.stakeholder_id,
      v_transaction.rider_id, v_transaction.motorcycle_id
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_payment_account,
      0, v_transaction.amount, v_transaction.stakeholder_id,
      v_transaction.rider_id, v_transaction.motorcycle_id
    );
  elsif v_transaction.financial_kind = 'cash_transfer' then
    v_debit_account := case v_transaction.transfer_to_method
      when 'cash' then '1000' when 'mpesa' then '1010' else '1020' end;
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_debit_account,
      v_transaction.amount, 0, null, null, null
    );
    perform public.insert_financial_journal_line(
      v_entry_id, v_transaction.organization_id, v_payment_account,
      0, v_transaction.amount, null, null, null
    );
  else
    raise exception 'No posting rule exists for financial category %',
      v_transaction.financial_kind;
  end if;

  update public.financial_transactions
  set status = 'posted',
      approved_by = auth.uid(),
      approved_at = now(),
      updated_at = now()
  where id = v_transaction.id;
end;
$$;

revoke execute on function public.approve_financial_transaction(uuid) from public, anon;
grant execute on function public.approve_financial_transaction(uuid) to authenticated;

create or replace function public.create_financial_reconciliation(
  p_organization_id uuid,
  p_account_code text,
  p_as_of_date date,
  p_currency text,
  p_statement_balance numeric,
  p_reference_number text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_account_id uuid;
  v_book_balance numeric(14,2);
  v_reconciliation_id uuid;
begin
  if not public.has_organization_permission(p_organization_id, 'modify_transactions') then
    raise exception 'Financial reconciliation permission required';
  end if;
  if p_account_code not in ('1000','1010','1020') then
    raise exception 'Only cash, M-Pesa, and bank accounts can be reconciled';
  end if;
  if p_statement_balance is null
    or abs(p_statement_balance) > 999999999999.99
    or p_statement_balance <> round(p_statement_balance, 2) then
    raise exception 'Statement balance must have no more than two decimal places';
  end if;
  if p_currency is null or p_currency !~ '^[A-Z]{3}$' then
    raise exception 'Currency must be a three-letter uppercase code';
  end if;

  perform public.ensure_financial_chart(p_organization_id);
  select id into v_account_id
  from public.financial_accounts
  where organization_id = p_organization_id and account_code = p_account_code;

  select coalesce(sum(line.debit - line.credit), 0)::numeric(14,2)
  into v_book_balance
  from public.financial_journal_lines line
  join public.financial_journal_entries entry
    on entry.id = line.journal_entry_id and entry.organization_id = line.organization_id
  where line.organization_id = p_organization_id
    and line.account_id = v_account_id
    and entry.status = 'posted'
    and entry.currency = p_currency
    and entry.entry_date <= p_as_of_date;

  insert into public.financial_reconciliations (
    organization_id, account_id, as_of_date, currency, statement_balance,
    book_balance, variance, status, reference_number, notes, reconciled_by
  ) values (
    p_organization_id, v_account_id, p_as_of_date, p_currency,
    p_statement_balance, v_book_balance, p_statement_balance - v_book_balance,
    case when abs(p_statement_balance - v_book_balance) <= 0.01
      then 'matched' else 'variance' end,
    nullif(trim(coalesce(p_reference_number,'')), ''),
    nullif(trim(coalesce(p_notes,'')), ''),
    auth.uid()
  )
  returning id into v_reconciliation_id;

  return v_reconciliation_id;
end;
$$;

revoke execute on function public.create_financial_reconciliation(
  uuid,text,date,text,numeric,text,text
) from public, anon;
grant execute on function public.create_financial_reconciliation(
  uuid,text,date,text,numeric,text,text
) to authenticated;

create or replace function public.record_financial_milestone_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.financial_milestone_history (
    organization_id, milestone_id, actor_id, action, old_data, new_data
  ) values (
    new.organization_id, new.id, auth.uid(), lower(tg_op),
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,
    to_jsonb(new)
  );
  return new;
end;
$$;

create trigger financial_milestones_history
after insert or update on public.financial_milestones
for each row execute function public.record_financial_milestone_history();

create or replace function public.prevent_posted_journal_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_status text;
begin
  if tg_op = 'DELETE' then
    raise exception 'Financial journal history cannot be deleted';
  end if;
  if tg_table_name = 'financial_journal_entries' and old.status = 'posted' then
    raise exception 'Posted financial journal entries are immutable';
  end if;
  if tg_table_name = 'financial_journal_lines' then
    select status into v_status
    from public.financial_journal_entries
    where id = old.journal_entry_id and organization_id = old.organization_id;
    if v_status = 'posted' then
      raise exception 'Lines in a posted financial journal are immutable';
    end if;
  end if;
  return old;
end;
$$;

create trigger financial_journal_entries_immutable
before update or delete on public.financial_journal_entries
for each row execute function public.prevent_posted_journal_mutation();
create trigger financial_journal_lines_immutable
before update or delete on public.financial_journal_lines
for each row execute function public.prevent_posted_journal_mutation();

create or replace view public.financial_dashboard_summary
with (security_invoker = true)
as
select
  line.organization_id,
  entry.currency,
  sum(case when account.account_type = 'revenue'
    then line.credit - line.debit else 0 end)::numeric(14,2) as recognized_revenue,
  sum(case when account.account_type = 'expense'
    then line.debit - line.credit else 0 end)::numeric(14,2) as operating_expenses,
  (
    sum(case when account.account_type = 'revenue'
      then line.credit - line.debit else 0 end)
    - sum(case when account.account_type = 'expense'
      then line.debit - line.credit else 0 end)
  )::numeric(14,2) as net_profit,
  sum(case when account.account_kind in ('cash','bank')
    then line.debit - line.credit else 0 end)::numeric(14,2) as available_cash,
  sum(case when account.account_kind = 'mpesa_clearing'
    then line.debit - line.credit else 0 end)::numeric(14,2) as mpesa_clearing_balance,
  sum(case when account.account_kind in ('cash','bank','mpesa_clearing')
    then line.debit - line.credit else 0 end)::numeric(14,2) as liquid_assets,
  sum(case when account.account_kind = 'accounts_receivable'
    then line.debit - line.credit else 0 end)::numeric(14,2) as accounts_receivable,
  sum(case when account.account_type = 'liability'
    then line.credit - line.debit else 0 end)::numeric(14,2) as liabilities,
  sum(case when account.account_kind = 'distribution'
    then line.debit - line.credit else 0 end)::numeric(14,2) as distributions,
  greatest((
    sum(case when account.account_type = 'revenue'
      then line.credit - line.debit else 0 end)
    - sum(case when account.account_type = 'expense'
      then line.debit - line.credit else 0 end)
    - sum(case when account.account_kind = 'distribution'
      then line.debit - line.credit else 0 end)
  ),0)::numeric(14,2) as distributable_profit
from public.financial_journal_lines line
join public.financial_journal_entries entry
  on entry.id = line.journal_entry_id and entry.organization_id = line.organization_id
join public.financial_accounts account
  on account.id = line.account_id and account.organization_id = line.organization_id
where entry.status = 'posted'
group by line.organization_id, entry.currency;

create or replace view public.financial_daily_summary
with (security_invoker = true)
as
select
  entry.organization_id,
  entry.entry_date as period_start,
  entry.currency,
  sum(case when account.account_type = 'revenue'
    then line.credit - line.debit else 0 end)::numeric(14,2) as recognized_revenue,
  sum(case when account.account_type = 'expense'
    then line.debit - line.credit else 0 end)::numeric(14,2) as operating_expenses,
  sum(case when account.account_kind = 'fixed_asset'
    then line.debit - line.credit else 0 end)::numeric(14,2) as capital_expenditure,
  (
    sum(case when account.account_type = 'revenue'
      then line.credit - line.debit else 0 end)
    - sum(case when account.account_type = 'expense'
      then line.debit - line.credit else 0 end)
  )::numeric(14,2) as net_profit
from public.financial_journal_entries entry
join public.financial_journal_lines line
  on line.journal_entry_id = entry.id and line.organization_id = entry.organization_id
join public.financial_accounts account
  on account.id = line.account_id and account.organization_id = line.organization_id
where entry.status = 'posted'
group by entry.organization_id, entry.entry_date, entry.currency;

create or replace view public.financial_weekly_summary
with (security_invoker = true)
as
select
  entry.organization_id,
  date_trunc('week', entry.entry_date)::date as period_start,
  entry.currency,
  sum(case when account.account_type = 'revenue'
    then line.credit - line.debit else 0 end)::numeric(14,2) as recognized_revenue,
  sum(case when account.account_type = 'expense'
    then line.debit - line.credit else 0 end)::numeric(14,2) as operating_expenses,
  sum(case when account.account_kind = 'fixed_asset'
    then line.debit - line.credit else 0 end)::numeric(14,2) as capital_expenditure,
  (
    sum(case when account.account_type = 'revenue'
      then line.credit - line.debit else 0 end)
    - sum(case when account.account_type = 'expense'
      then line.debit - line.credit else 0 end)
  )::numeric(14,2) as net_profit
from public.financial_journal_entries entry
join public.financial_journal_lines line
  on line.journal_entry_id = entry.id and line.organization_id = entry.organization_id
join public.financial_accounts account
  on account.id = line.account_id and account.organization_id = line.organization_id
where entry.status = 'posted'
group by entry.organization_id, date_trunc('week', entry.entry_date)::date, entry.currency;

create or replace view public.financial_monthly_profit_loss
with (security_invoker = true)
as
select
  entry.organization_id,
  date_trunc('month', entry.entry_date)::date as period_start,
  entry.currency,
  sum(case when account.account_type = 'revenue'
    then line.credit - line.debit else 0 end)::numeric(14,2) as recognized_revenue,
  sum(case when account.account_type = 'expense'
    then line.debit - line.credit else 0 end)::numeric(14,2) as operating_expenses,
  sum(case when account.account_kind = 'fixed_asset'
    then line.debit - line.credit else 0 end)::numeric(14,2) as capital_expenditure,
  (
    sum(case when account.account_type = 'revenue'
      then line.credit - line.debit else 0 end)
    - sum(case when account.account_type = 'expense'
      then line.debit - line.credit else 0 end)
  )::numeric(14,2) as net_profit
from public.financial_journal_entries entry
join public.financial_journal_lines line
  on line.journal_entry_id = entry.id and line.organization_id = entry.organization_id
join public.financial_accounts account
  on account.id = line.account_id and account.organization_id = line.organization_id
where entry.status = 'posted'
group by entry.organization_id, date_trunc('month', entry.entry_date)::date, entry.currency;

create or replace view public.financial_cash_flow
with (security_invoker = true)
as
select
  entry.organization_id,
  entry.entry_date,
  entry.currency,
  sum(case when account.account_kind in ('cash','mpesa_clearing','bank')
      and txn.financial_kind <> 'cash_transfer'
      then line.debit else 0 end)::numeric(14,2) as cash_inflows,
  sum(case when account.account_kind in ('cash','mpesa_clearing','bank')
      and txn.financial_kind <> 'cash_transfer'
      then line.credit else 0 end)::numeric(14,2) as cash_outflows,
  sum(case when account.account_kind in ('cash','mpesa_clearing','bank')
      and txn.financial_kind = 'cash_transfer'
      then line.debit else 0 end)::numeric(14,2) as transfers_in,
  sum(case when account.account_kind in ('cash','mpesa_clearing','bank')
      and txn.financial_kind = 'cash_transfer'
      then line.credit else 0 end)::numeric(14,2) as transfers_out
from public.financial_journal_entries entry
join public.financial_journal_lines line
  on line.journal_entry_id = entry.id and line.organization_id = entry.organization_id
join public.financial_accounts account
  on account.id = line.account_id and account.organization_id = line.organization_id
join public.financial_transactions txn
  on txn.id = entry.source_transaction_id
  and txn.organization_id = entry.organization_id
where entry.status = 'posted'
  and account.account_kind in ('cash','mpesa_clearing','bank')
group by entry.organization_id, entry.entry_date, entry.currency;

create or replace view public.financial_motorcycle_profitability
with (security_invoker = true)
as
select
  line.organization_id,
  line.motorcycle_id,
  motorcycle.registration_number,
  entry.currency,
  sum(case when account.account_type = 'revenue'
    then line.credit - line.debit else 0 end)::numeric(14,2) as recognized_revenue,
  sum(case when account.account_type = 'expense'
    then line.debit - line.credit else 0 end)::numeric(14,2) as operating_expenses,
  (
    sum(case when account.account_type = 'revenue'
      then line.credit - line.debit else 0 end)
    - sum(case when account.account_type = 'expense'
      then line.debit - line.credit else 0 end)
  )::numeric(14,2) as net_operating_profit
from public.financial_journal_lines line
join public.financial_journal_entries entry
  on entry.id = line.journal_entry_id and entry.organization_id = line.organization_id
join public.financial_accounts account
  on account.id = line.account_id and account.organization_id = line.organization_id
join public.motorcycles motorcycle
  on motorcycle.id = line.motorcycle_id
  and motorcycle.organization_id = line.organization_id
where entry.status = 'posted'
  and line.motorcycle_id is not null
  and account.account_type in ('revenue','expense')
group by line.organization_id, line.motorcycle_id, motorcycle.registration_number, entry.currency;

create or replace view public.financial_rider_performance
with (security_invoker = true)
as
select
  report.organization_id,
  report.rider_id,
  rider.full_name as rider_name,
  report.motorcycle_id,
  motorcycle.registration_number,
  report.report_date,
  report.currency,
  report.total_collections,
  report.total_expenses,
  report.expected_remittance,
  report.actual_remittance,
  report.outstanding_balance,
  report.discrepancy_amount,
  greatest(coalesce(report.closing_odometer, report.opening_odometer)
    - report.opening_odometer, 0) as distance_km
from public.daily_operation_reports report
join public.riders rider
  on rider.id = report.rider_id and rider.organization_id = report.organization_id
join public.motorcycles motorcycle
  on motorcycle.id = report.motorcycle_id
  and motorcycle.organization_id = report.organization_id
where report.status = 'approved';

create or replace view public.financial_outstanding_balances
with (security_invoker = true)
as
select
  line.organization_id,
  account.account_kind as balance_type,
  line.stakeholder_id,
  stakeholder.name as stakeholder_name,
  line.rider_id,
  rider.full_name as rider_name,
  entry.currency,
  sum(case when account.account_type = 'asset'
      then line.debit - line.credit
      else line.credit - line.debit end)::numeric(14,2) as outstanding_amount
from public.financial_journal_lines line
join public.financial_journal_entries entry
  on entry.id = line.journal_entry_id and entry.organization_id = line.organization_id
join public.financial_accounts account
  on account.id = line.account_id and account.organization_id = line.organization_id
left join public.stakeholders stakeholder
  on stakeholder.id = line.stakeholder_id
  and stakeholder.organization_id = line.organization_id
left join public.riders rider
  on rider.id = line.rider_id and rider.organization_id = line.organization_id
where entry.status = 'posted'
  and account.account_kind in (
    'accounts_receivable','accounts_payable','loan_payable','stakeholder_payable'
  )
group by line.organization_id, account.account_kind, line.stakeholder_id,
  stakeholder.name, line.rider_id, rider.full_name, entry.currency
having sum(case when account.account_type = 'asset'
    then line.debit - line.credit
    else line.credit - line.debit end) <> 0;

create or replace view public.financial_expense_analysis
with (security_invoker = true)
as
select
  entry.organization_id,
  date_trunc('month', entry.entry_date)::date as month_start,
  entry.currency,
  account.account_code,
  account.account_name,
  sum(line.debit - line.credit)::numeric(14,2) as amount
from public.financial_journal_entries entry
join public.financial_journal_lines line
  on line.journal_entry_id = entry.id and line.organization_id = entry.organization_id
join public.financial_accounts account
  on account.id = line.account_id and account.organization_id = line.organization_id
where entry.status = 'posted' and account.account_type = 'expense'
group by entry.organization_id, date_trunc('month', entry.entry_date)::date,
  entry.currency, account.account_code, account.account_name;

create or replace view public.financial_target_progress
with (security_invoker = true)
as
select
  target.organization_id,
  target.id as target_id,
  target.name,
  target.metric,
  target.target_amount,
  target.currency,
  target.period_start,
  target.period_end,
  coalesce(sum(case
    when target.metric = 'recognized_revenue' and account.account_type = 'revenue'
      then line.credit - line.debit
    when target.metric = 'net_profit' and account.account_type = 'revenue'
      then line.credit - line.debit
    when target.metric = 'net_profit' and account.account_type = 'expense'
      then line.credit - line.debit
    when target.metric = 'cash_inflow'
      and account.account_kind in ('cash','mpesa_clearing','bank')
      and txn.financial_kind <> 'cash_transfer'
      then line.debit
    when target.metric = 'capital_contributions' and account.account_kind = 'capital'
      then line.credit - line.debit
    else 0
  end),0)::numeric(14,2) as current_amount,
  case when target.target_amount = 0 then null
    else round(100 * coalesce(sum(case
      when target.metric = 'recognized_revenue' and account.account_type = 'revenue'
        then line.credit - line.debit
      when target.metric = 'net_profit' and account.account_type = 'revenue'
        then line.credit - line.debit
      when target.metric = 'net_profit' and account.account_type = 'expense'
        then line.credit - line.debit
      when target.metric = 'cash_inflow'
        and account.account_kind in ('cash','mpesa_clearing','bank')
        and txn.financial_kind <> 'cash_transfer'
        then line.debit
      when target.metric = 'capital_contributions' and account.account_kind = 'capital'
        then line.credit - line.debit
      else 0
    end),0) / target.target_amount, 2)
  end as progress_percent
from public.financial_targets target
left join public.financial_journal_entries entry
  on entry.organization_id = target.organization_id
  and entry.entry_date between target.period_start and target.period_end
  and entry.currency = target.currency
  and entry.status = 'posted'
left join public.financial_journal_lines line
  on line.journal_entry_id = entry.id and line.organization_id = entry.organization_id
left join public.financial_accounts account
  on account.id = line.account_id and account.organization_id = line.organization_id
left join public.financial_transactions txn
  on txn.id = entry.source_transaction_id
  and txn.organization_id = entry.organization_id
group by target.organization_id, target.id, target.name, target.metric,
  target.target_amount, target.currency, target.period_start, target.period_end;

grant select on public.financial_dashboard_summary to authenticated;
grant select on public.financial_daily_summary to authenticated;
grant select on public.financial_weekly_summary to authenticated;
grant select on public.financial_monthly_profit_loss to authenticated;
grant select on public.financial_cash_flow to authenticated;
grant select on public.financial_motorcycle_profitability to authenticated;
grant select on public.financial_rider_performance to authenticated;
grant select on public.financial_outstanding_balances to authenticated;
grant select on public.financial_expense_analysis to authenticated;
grant select on public.financial_target_progress to authenticated;

commit;
