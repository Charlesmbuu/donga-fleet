-- Deterministic reporting and live, permission-scoped operational alerts.

begin;

create view public.financial_motorcycle_monthly_profitability
with (security_invoker = true)
as
select
  line.organization_id,
  date_trunc('month', entry.entry_date)::date as period_start,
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
  on entry.id = line.journal_entry_id
  and entry.organization_id = line.organization_id
join public.financial_accounts account
  on account.id = line.account_id
  and account.organization_id = line.organization_id
join public.motorcycles motorcycle
  on motorcycle.id = line.motorcycle_id
  and motorcycle.organization_id = line.organization_id
where entry.status = 'posted'
  and line.motorcycle_id is not null
  and account.account_type in ('revenue', 'expense')
  and (
    public.is_organization_founder(line.organization_id)
    or public.has_organization_permission(line.organization_id, 'view_financial_reports')
  )
group by
  line.organization_id,
  date_trunc('month', entry.entry_date)::date,
  line.motorcycle_id,
  motorcycle.registration_number,
  entry.currency;

create view public.business_intelligence_alerts
with (security_invoker = true)
as
with monthly_expenses as (
  select *
  from public.financial_expense_analysis
  where month_start >= date_trunc('month', current_date - interval '4 months')::date
    and month_start < date_trunc('month', current_date)::date
),
expense_categories as (
  select distinct
    organization_id,
    currency,
    account_code,
    account_name
  from monthly_expenses
),
expense_baseline as (
  select
    category.organization_id,
    category.currency,
    category.account_code,
    category.account_name,
    date_trunc('month', current_date - interval '1 month')::date as current_month,
    avg(coalesce(expense.amount, 0))::numeric(14,2) as average_prior_monthly_amount
  from expense_categories category
  cross join lateral generate_series(
    date_trunc('month', current_date - interval '4 months'),
    date_trunc('month', current_date - interval '2 months'),
    interval '1 month'
  ) as baseline_month(month_start)
  left join monthly_expenses expense
    on expense.organization_id = category.organization_id
    and expense.currency = category.currency
    and expense.account_code = category.account_code
    and expense.month_start = baseline_month.month_start::date
  group by
    category.organization_id,
    category.currency,
    category.account_code,
    category.account_name
),
latest_motorcycle_service as (
  select distinct on (service.organization_id, service.motorcycle_id)
    service.organization_id,
    service.motorcycle_id,
    service.next_service_due_odometer
  from public.motorcycle_maintenance_records service
  where service.status in ('completed', 'scheduled')
  order by service.organization_id, service.motorcycle_id,
    service.serviced_at desc, service.created_at desc
)
select
  alert.organization_id,
  concat(
    'operations:', alert.alert_type, ':', alert.rider_id, ':', alert.report_date
  )::text as alert_key,
  alert.alert_type::text as alert_type,
  case when alert.alert_type = 'overdue_remittance' then 'high' else 'medium' end::text as severity,
  case
    when alert.alert_type = 'missing_report' then 'Daily report missing'
    when alert.alert_type = 'overdue_remittance' then 'Remittance outstanding'
    else 'Daily operations alert'
  end::text as title,
  concat(alert.description, ' (', rider.full_name, ').')::text as description,
  alert.report_date as event_date,
  coalesce(alert.rider_id, alert.motorcycle_id) as subject_id,
  alert.amount::numeric(14,2) as amount,
  alert.currency::char(3) as currency,
  null::numeric(14,2) as comparison_amount
from public.daily_operations_alerts alert
left join public.riders rider
  on rider.id = alert.rider_id
  and rider.organization_id = alert.organization_id
where public.has_organization_permission(alert.organization_id, 'manage_riders')

union all

select
  report.organization_id,
  concat('discrepancy:', report.id)::text,
  'remittance_discrepancy'::text,
  'high'::text,
  'Daily report has a remittance discrepancy'::text,
  concat('Reported discrepancy for ', rider.full_name, ' on ', report.report_date, '.')::text,
  report.report_date,
  report.rider_id,
  report.discrepancy_amount::numeric(14,2),
  report.currency::char(3),
  null::numeric(14,2)
from public.daily_operation_reports report
join public.riders rider
  on rider.id = report.rider_id
  and rider.organization_id = report.organization_id
where report.status in ('submitted', 'approved')
  and abs(coalesce(report.discrepancy_amount, 0)) > 0.01
  and public.has_organization_permission(report.organization_id, 'manage_riders')

union all

select
  compliance.organization_id,
  concat('compliance:', compliance.id)::text,
  'compliance_expiry'::text,
  case when compliance.expires_on < current_date then 'high' else 'medium' end::text,
  case
    when compliance.record_type = 'insurance' then 'Insurance expiry'
    else 'License expiry'
  end::text,
  concat(
    motorcycle.registration_number, ' ',
    case when compliance.record_type = 'insurance' then 'insurance' else 'license' end,
    case
      when compliance.expires_on < current_date then ' expired on '
      else ' expires on '
    end,
    compliance.expires_on
  )::text,
  compliance.expires_on,
  compliance.motorcycle_id,
  null::numeric(14,2),
  null::char(3),
  null::numeric(14,2)
from public.motorcycle_compliance_records compliance
join public.motorcycles motorcycle
  on motorcycle.id = compliance.motorcycle_id
  and motorcycle.organization_id = compliance.organization_id
where compliance.status = 'active'
  and compliance.expires_on <= current_date + 30
  and public.has_organization_permission(compliance.organization_id, 'manage_fleet')

union all

select
  service.organization_id,
  concat('maintenance:', service.motorcycle_id, ':', service.next_service_due_odometer)::text,
  'maintenance_due'::text,
  case
    when motorcycle.current_odometer_km >= service.next_service_due_odometer then 'high'
    else 'medium'
  end::text,
  'Motorcycle service due'::text,
  concat(
    motorcycle.registration_number,
    case
      when motorcycle.current_odometer_km >= service.next_service_due_odometer
        then ' has reached its scheduled service odometer.'
      else ' is within 500 km of its scheduled service odometer.'
    end
  )::text,
  current_date,
  service.motorcycle_id,
  null::numeric(14,2),
  null::char(3),
  null::numeric(14,2)
from latest_motorcycle_service service
join public.motorcycles motorcycle
  on motorcycle.id = service.motorcycle_id
  and motorcycle.organization_id = service.organization_id
where service.next_service_due_odometer is not null
  and service.next_service_due_odometer <= motorcycle.current_odometer_km + 500
  and motorcycle.status not in ('retired', 'lost', 'archived')
  and public.has_organization_permission(service.organization_id, 'manage_fleet')

union all

select
  balance.organization_id,
  concat(
    'balance:', balance.balance_type, ':',
    coalesce(balance.rider_id::text, balance.stakeholder_id::text, 'unassigned'),
    ':', balance.currency
  )::text,
  'outstanding_balance'::text,
  'medium'::text,
  case
    when balance.balance_type = 'accounts_receivable' then 'Receivable remains open'
    else 'Payment remains outstanding'
  end::text,
  concat(
    coalesce(balance.rider_name, balance.stakeholder_name, balance.balance_type),
    ' has an outstanding ', replace(balance.balance_type, '_', ' '), ' balance.'
  )::text,
  current_date,
  coalesce(balance.rider_id, balance.stakeholder_id),
  balance.outstanding_amount::numeric(14,2),
  balance.currency::char(3),
  null::numeric(14,2)
from public.financial_outstanding_balances balance
where balance.outstanding_amount > 0.01
  and (
    public.is_organization_founder(balance.organization_id)
    or public.has_organization_permission(balance.organization_id, 'view_financial_reports')
  )

union all

select
  baseline.organization_id,
  concat(
    'expense-spike:', baseline.account_code, ':', baseline.current_month, ':',
    baseline.currency
  )::text,
  'unusual_expense'::text,
  'medium'::text,
  concat(baseline.account_name, ' spending increased')::text,
  concat(
    'Last complete month was ',
    current_expense.amount,
    ' ',
    baseline.currency,
    ', above the prior three-month monthly average of ',
    baseline.average_prior_monthly_amount,
    ' ',
    baseline.currency,
    '.'
  )::text,
  baseline.current_month,
  null::uuid,
  current_expense.amount::numeric(14,2),
  baseline.currency::char(3),
  baseline.average_prior_monthly_amount::numeric(14,2)
from expense_baseline baseline
join monthly_expenses current_expense
  on current_expense.organization_id = baseline.organization_id
  and current_expense.currency = baseline.currency
  and current_expense.account_code = baseline.account_code
  and current_expense.month_start = baseline.current_month
where baseline.average_prior_monthly_amount > 0
  and current_expense.amount > baseline.average_prior_monthly_amount * 1.5
  and (
    public.is_organization_founder(baseline.organization_id)
    or public.has_organization_permission(baseline.organization_id, 'view_financial_reports')
  );

grant select on public.financial_motorcycle_monthly_profitability to authenticated;
grant select on public.business_intelligence_alerts to authenticated;

commit;
