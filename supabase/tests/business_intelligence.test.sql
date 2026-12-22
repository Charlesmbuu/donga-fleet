begin;

create extension if not exists pgtap;

insert into public.organizations (id, name, slug)
values (
  'd8000000-0000-4000-8000-000000000001',
  'Business Intelligence Test',
  'business-intelligence-test'
);

insert into public.roles (id, organization_id, key, name, is_founder)
values
  ('d8100000-0000-4000-8000-000000000001','d8000000-0000-4000-8000-000000000001','founder','Founder',true),
  ('d8100000-0000-4000-8000-000000000002','d8000000-0000-4000-8000-000000000001','viewer','Viewer',false);

insert into auth.users (id, aud, role, email)
values
  ('d8200000-0000-4000-8000-000000000001','authenticated','authenticated','founder@bi.test'),
  ('d8200000-0000-4000-8000-000000000002','authenticated','authenticated','viewer@bi.test'),
  ('d8200000-0000-4000-8000-000000000003','authenticated','authenticated','outsider@bi.test');

insert into public.organization_memberships (organization_id, user_id, role_id, status)
values
  ('d8000000-0000-4000-8000-000000000001','d8200000-0000-4000-8000-000000000001','d8100000-0000-4000-8000-000000000001','active'),
  ('d8000000-0000-4000-8000-000000000001','d8200000-0000-4000-8000-000000000002','d8100000-0000-4000-8000-000000000002','active');

insert into public.role_permissions (role_id, permission_id)
select 'd8100000-0000-4000-8000-000000000001', id
from public.permissions
where key in ('manage_fleet', 'manage_riders', 'view_financial_reports')
on conflict do nothing;

insert into public.motorcycles (
  id, organization_id, registration_number, status, current_odometer_km
)
values (
  'd8300000-0000-4000-8000-000000000001',
  'd8000000-0000-4000-8000-000000000001',
  'BI-TEST-001',
  'active',
  2000
);

insert into public.motorcycle_compliance_records (
  organization_id, motorcycle_id, record_type, expires_on, status
)
values (
  'd8000000-0000-4000-8000-000000000001',
  'd8300000-0000-4000-8000-000000000001',
  'insurance',
  current_date + 10,
  'active'
);

insert into public.motorcycle_maintenance_records (
  organization_id, motorcycle_id, service_type, serviced_at,
  next_service_due_odometer, status
)
values (
  'd8000000-0000-4000-8000-000000000001',
  'd8300000-0000-4000-8000-000000000001',
  'Routine service',
  current_date - 30,
  2200,
  'completed'
);

insert into public.financial_accounts (
  id, organization_id, account_code, account_name, account_type, account_kind
)
values
  ('d8400000-0000-4000-8000-000000000001','d8000000-0000-4000-8000-000000000001','1000','Cash','asset','cash'),
  ('d8400000-0000-4000-8000-000000000002','d8000000-0000-4000-8000-000000000001','4000','Revenue','revenue','other_revenue'),
  ('d8400000-0000-4000-8000-000000000003','d8000000-0000-4000-8000-000000000001','6000','Maintenance','expense','maintenance_expense');

insert into public.financial_transactions (
  id, organization_id, type, amount, currency, occurred_at, description, status,
  approved_by, approved_at, created_by, financial_kind, payment_method
)
values
  (
    'd8500000-0000-4000-8000-000000000001',
    'd8000000-0000-4000-8000-000000000001',
    'income',
    10000,
    'KES',
    (date_trunc('month', current_date) - interval '1 month')::date,
    'Attributed test revenue',
    'posted',
    'd8200000-0000-4000-8000-000000000001',
    now(),
    'd8200000-0000-4000-8000-000000000001',
    'other_revenue',
    'cash'
  ),
  (
    'd8500000-0000-4000-8000-000000000002',
    'd8000000-0000-4000-8000-000000000001',
    'expense',
    3000,
    'KES',
    (date_trunc('month', current_date) - interval '1 month')::date,
    'Attributed test maintenance',
    'posted',
    'd8200000-0000-4000-8000-000000000001',
    now(),
    'd8200000-0000-4000-8000-000000000001',
    'maintenance',
    'cash'
  );

insert into public.financial_journal_entries (
  id, organization_id, source_transaction_id, entry_date, currency,
  description, status, posted_by
)
values
  (
    'd8600000-0000-4000-8000-000000000001',
    'd8000000-0000-4000-8000-000000000001',
    'd8500000-0000-4000-8000-000000000001',
    (date_trunc('month', current_date) - interval '1 month')::date,
    'KES',
    'Attributed test revenue',
    'posted',
    'd8200000-0000-4000-8000-000000000001'
  ),
  (
    'd8600000-0000-4000-8000-000000000002',
    'd8000000-0000-4000-8000-000000000001',
    'd8500000-0000-4000-8000-000000000002',
    (date_trunc('month', current_date) - interval '1 month')::date,
    'KES',
    'Attributed test maintenance',
    'posted',
    'd8200000-0000-4000-8000-000000000001'
  );

insert into public.financial_journal_lines (
  organization_id, journal_entry_id, account_id, debit, credit, motorcycle_id
)
values
  ('d8000000-0000-4000-8000-000000000001','d8600000-0000-4000-8000-000000000001','d8400000-0000-4000-8000-000000000001',10000,0,'d8300000-0000-4000-8000-000000000001'),
  ('d8000000-0000-4000-8000-000000000001','d8600000-0000-4000-8000-000000000001','d8400000-0000-4000-8000-000000000002',0,10000,'d8300000-0000-4000-8000-000000000001'),
  ('d8000000-0000-4000-8000-000000000001','d8600000-0000-4000-8000-000000000002','d8400000-0000-4000-8000-000000000003',3000,0,'d8300000-0000-4000-8000-000000000001'),
  ('d8000000-0000-4000-8000-000000000001','d8600000-0000-4000-8000-000000000002','d8400000-0000-4000-8000-000000000001',0,3000,'d8300000-0000-4000-8000-000000000001');

select plan(7);

set local role authenticated;
set local request.jwt.claim.sub = 'd8200000-0000-4000-8000-000000000001';

select is(
  (
    select net_operating_profit
    from public.financial_motorcycle_monthly_profitability
    where organization_id = 'd8000000-0000-4000-8000-000000000001'
      and motorcycle_id = 'd8300000-0000-4000-8000-000000000001'
  ),
  7000::numeric,
  'monthly motorcycle contribution uses attributed posted journal lines'
);

select ok(
  exists (
    select 1
    from public.business_intelligence_alerts
    where organization_id = 'd8000000-0000-4000-8000-000000000001'
      and alert_type = 'compliance_expiry'
      and subject_id = 'd8300000-0000-4000-8000-000000000001'
  ),
  'active insurance expiring within 30 days creates an alert'
);

select ok(
  exists (
    select 1
    from public.business_intelligence_alerts
    where organization_id = 'd8000000-0000-4000-8000-000000000001'
      and alert_type = 'maintenance_due'
      and subject_id = 'd8300000-0000-4000-8000-000000000001'
  ),
  'service within 500 odometer kilometres creates an alert'
);

set local request.jwt.claim.sub = 'd8200000-0000-4000-8000-000000000002';

select is(
  (select count(*)::integer from public.financial_motorcycle_monthly_profitability),
  0,
  'a member without financial permission cannot read motorcycle financial analysis'
);

select is(
  (select count(*)::integer from public.business_intelligence_alerts),
  0,
  'a member without fleet, rider, or financial permission receives no alerts'
);

set local request.jwt.claim.sub = 'd8200000-0000-4000-8000-000000000003';

select is(
  (select count(*)::integer from public.business_intelligence_alerts),
  0,
  'an outsider cannot read another organization’s alerts'
);

select is(
  (select count(*)::integer from public.financial_motorcycle_monthly_profitability),
  0,
  'an outsider cannot read another organization’s motorcycle financial analysis'
);

select * from finish();
rollback;
