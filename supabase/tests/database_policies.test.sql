begin;
create extension if not exists pgtap;

insert into public.organizations (id, name, slug)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Policy Test A','policy-test-a'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Policy Test B','policy-test-b');

insert into public.roles (id, organization_id, key, name, is_founder)
values
  ('11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','founder','Founder',true),
  ('22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','finance','Finance',false),
  ('33333333-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','viewer','Viewer',false),
  ('44444444-bbbb-4bbb-8bbb-bbbbbbbbbbbb','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','viewer','Viewer',false);

insert into public.permissions (id,key,description) values
  ('10000000-0000-4000-8000-000000000001','create_transactions','Create transactions'),
  ('10000000-0000-4000-8000-000000000002','modify_transactions','Modify transactions'),
  ('10000000-0000-4000-8000-000000000003','view_audit','View audit'),
  ('10000000-0000-4000-8000-000000000004','manage_members','Manage members')
on conflict (key) do update set description = excluded.description;

insert into public.role_permissions (role_id, permission_id)
select '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', id
from public.permissions
where key in ('manage_fleet','manage_riders')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb', id
from public.permissions
where key in ('create_transactions','modify_transactions','view_audit');

insert into auth.users (id, aud, role, email)
values
  ('d1000000-0000-4000-8000-000000000001','authenticated','authenticated','founder@policy.test'),
  ('d2000000-0000-4000-8000-000000000002','authenticated','authenticated','finance@policy.test'),
  ('d3000000-0000-4000-8000-000000000003','authenticated','authenticated','viewer@policy.test'),
  ('d4000000-0000-4000-8000-000000000004','authenticated','authenticated','other@policy.test');

insert into public.organization_memberships (organization_id,user_id,role_id,status)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','d1000000-0000-4000-8000-000000000001','11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','d2000000-0000-4000-8000-000000000002','22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb','active'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','d3000000-0000-4000-8000-000000000003','33333333-bbbb-4bbb-8bbb-bbbbbbbbbbbb','active'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','d4000000-0000-4000-8000-000000000004','44444444-bbbb-4bbb-8bbb-bbbbbbbbbbbb','active');

select plan(59);

set local role authenticated;
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
select ok(public.is_organization_founder('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),'founder helper recognizes founder');
select is((select count(*)::int from public.organizations),1,'founder sees only their organization');

set local request.jwt.claim.sub = 'd3000000-0000-4000-8000-000000000003';
select ok(not public.has_organization_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','create_transactions'),'viewer lacks transaction permission');
select is((select count(*)::int from public.organizations),1,'viewer cannot see another organization');

set local role postgres;
set local request.jwt.claim.sub = '';
insert into public.motorcycles (id, organization_id, registration_number, status)
values
  ('e1000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','TEST-A-1','active'),
  ('e1000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','TEST-A-2','active');
insert into public.motorcycles (id, organization_id, registration_number, status)
values ('e2000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','TEST-B-1','active');
insert into public.riders (id, organization_id, full_name)
values
  ('f1000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Rider Test A'),
  ('f2000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Rider Test B');
insert into public.stakeholders (id, organization_id, name, stakeholder_type)
values
  ('a1000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Owner One','individual'),
  ('a1000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Owner Two','individual'),
  ('a1000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Owner Three','individual');
insert into public.financial_transactions (
  organization_id,type,amount,currency,status,created_by,description
) values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','income',100,'KES','draft',
  'd2000000-0000-4000-8000-000000000002','Policy test transaction'
);

set local role authenticated;
set local request.jwt.claim.sub = 'd2000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.approve_financial_transaction((select id from public.financial_transactions limit 1))$$,
  'P0001',
  null,
  'finance role cannot approve as founder'
);

set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.approve_financial_transaction((select id from public.financial_transactions limit 1))$$,
  'founder can approve a pending transaction'
);

set local role postgres;
select throws_ok(
  $$update public.financial_transactions set amount = 999 where status = 'approved'$$,
  'P0001',
  null,
  'approved transaction mutation is blocked by database trigger'
);

insert into public.ownership_records (
  organization_id, motorcycle_id, stakeholder_id, ownership_percentage, effective_from
) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','e1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001',60,current_date),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','e1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000002',40,current_date);
select throws_ok(
  $$insert into public.ownership_records (
    organization_id, motorcycle_id, stakeholder_id, ownership_percentage, effective_from
  ) values (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'e1000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000003',
    1,
    current_date
  )$$,
  'P0001',
  'Active ownership percentages cannot exceed 100% for overlapping dates',
  'overlapping legal ownership cannot exceed the full motorcycle share'
);

set local role authenticated;
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
select throws_ok(
  $$insert into public.rider_assignments (
    organization_id, rider_id, motorcycle_id
  ) values (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f1000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000001'
  )$$,
  '42501',
  null,
  'assignment history must be changed through the permission-checked RPC'
);
select lives_ok(
  $$select public.assign_motorcycle_to_rider(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f1000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000001'
  )$$,
  'founder can assign an active rider and motorcycle'
);
select lives_ok(
  $$select public.assign_motorcycle_to_rider(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f1000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000002'
  )$$,
  'reassignment ends the prior active assignment'
);
select throws_ok(
  $$update public.motorcycles
    set status = 'maintenance'
    where id = 'e1000000-0000-4000-8000-000000000002'$$,
  'P0001',
  'End the active rider assignment before changing this motorcycle status',
  'an assigned motorcycle cannot move to an unavailable operational status'
);
select is(
  (select count(*)::int from public.rider_assignments
   where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and rider_id = 'f1000000-0000-4000-8000-000000000001'
     and status = 'active'),
  1,
  'a rider has only one active motorcycle assignment'
);
select is(
  (select count(*)::int from public.rider_assignments
   where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and rider_id = 'f1000000-0000-4000-8000-000000000001'),
  2,
  'reassignment preserves the previous assignment history'
);
select throws_ok(
  $$select public.assign_motorcycle_to_rider(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f2000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000001'
  )$$,
  'P0001',
  'Rider not found or inactive',
  'assignment cannot use a rider from another organization'
);
select lives_ok(
  $$select public.record_motorcycle_odometer(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'e1000000-0000-4000-8000-000000000001',
    100,
    'Policy test reading'
  )$$,
  'founder can record an odometer reading'
);
select throws_ok(
  $$select public.record_motorcycle_odometer(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'e1000000-0000-4000-8000-000000000001',
    99,
    null
  )$$,
  'P0001',
  'Odometer reading cannot be lower than the current reading',
  'odometer values cannot move backwards'
);
select lives_ok(
  $$select public.end_rider_assignment(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f1000000-0000-4000-8000-000000000001'
  )$$,
  'founder can end an active rider assignment'
);
select is(
  (select count(*)::int from public.rider_assignments
   where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and rider_id = 'f1000000-0000-4000-8000-000000000001'
     and status = 'active'),
  0,
  'ending an assignment leaves no active assignment'
);
select is(
  (select availability from public.riders
   where id = 'f1000000-0000-4000-8000-000000000001'),
  'available',
  'ending an assignment returns the rider to available status'
);
select lives_ok(
  $$select public.assign_motorcycle_to_rider(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f1000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000001'
  )$$,
  'founder can assign the available rider again'
);
select lives_ok(
  $$select public.archive_rider(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f1000000-0000-4000-8000-000000000001'
  )$$,
  'founder can archive a rider'
);
select is(
  (select count(*)::int from public.rider_assignments
   where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and rider_id = 'f1000000-0000-4000-8000-000000000001'
     and status = 'active'),
  0,
  'archiving a rider closes the active assignment'
);
select is(
  (select count(*)::int from public.rider_assignments
   where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and rider_id = 'f1000000-0000-4000-8000-000000000001'),
  3,
  'archiving a rider retains assignment history'
);

set local role postgres;
set local request.jwt.claim.sub = '';
insert into auth.users (id, aud, role, email)
values
  ('d5000000-0000-4000-8000-000000000005','authenticated','authenticated','daily@policy.test'),
  ('d6000000-0000-4000-8000-000000000006','authenticated','authenticated','weekly@policy.test');
insert into public.organization_memberships (organization_id,user_id,role_id,status)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','d5000000-0000-4000-8000-000000000005','33333333-bbbb-4bbb-8bbb-aaaaaaaaaaaa','active'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','d6000000-0000-4000-8000-000000000006','33333333-bbbb-4bbb-8bbb-aaaaaaaaaaaa','active');
insert into public.riders (id, organization_id, full_name)
values
  ('f3000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Daily Operations Rider'),
  ('f4000000-0000-4000-8000-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Weekly Operations Rider');
insert into public.rider_documents (
  id, organization_id, rider_id, name, document_type, storage_object_path, uploaded_by
)
values
  ('c3000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','f3000000-0000-4000-8000-000000000003','Daily signed agreement','signed_agreement','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/riders/f3000000-0000-4000-8000-000000000003/daily-signed.pdf','d1000000-0000-4000-8000-000000000001'),
  ('c4000000-0000-4000-8000-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','f4000000-0000-4000-8000-000000000004','Weekly signed agreement','signed_agreement','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/riders/f4000000-0000-4000-8000-000000000004/weekly-signed.pdf','d1000000-0000-4000-8000-000000000001');
insert into public.rider_agreements (
  id, organization_id, rider_id, title, effective_date, status, signed_at, document_path
)
values
  ('a3000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','f3000000-0000-4000-8000-000000000003','Daily signed terms',current_date - 14,'active',now() - interval '14 days','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/riders/f3000000-0000-4000-8000-000000000003/daily-signed.pdf'),
  ('a4000000-0000-4000-8000-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','f4000000-0000-4000-8000-000000000004','Weekly signed terms',current_date - 14,'active',now() - interval '14 days','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/riders/f4000000-0000-4000-8000-000000000004/weekly-signed.pdf');

set local role authenticated;
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.link_rider_identity(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f3000000-0000-4000-8000-000000000003',
    'd5000000-0000-4000-8000-000000000005'
  )$$,
  'manager links an active organization account to the correct rider'
);
select lives_ok(
  $$select public.link_rider_identity(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f4000000-0000-4000-8000-000000000004',
    'd6000000-0000-4000-8000-000000000006'
  )$$,
  'a second rider account can be linked independently'
);
select throws_ok(
  $$select public.link_rider_identity(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f3000000-0000-4000-8000-000000000003',
    'd4000000-0000-4000-8000-000000000004'
  )$$,
  'P0001',
  'The rider account must be an active organization member',
  'manager cannot link a rider to an account from another organization'
);
select throws_ok(
  $$insert into public.rider_payment_arrangements (
    organization_id,rider_id,agreement_id,frequency,method,fixed_amount,currency,
    effective_from,created_by
  ) values (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f3000000-0000-4000-8000-000000000003',
    'a3000000-0000-4000-8000-000000000003',
    'daily','fixed',100,'KES',current_date,
    'd1000000-0000-4000-8000-000000000001'
  )$$,
  '42501',
  null,
  'payment arrangement mutations must use the permission-checked RPC'
);
select lives_ok(
  $$select public.replace_rider_payment_arrangement(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f3000000-0000-4000-8000-000000000003',
    'a3000000-0000-4000-8000-000000000003',
    'daily','fixed',100,null,null,'KES',null,current_date - 14
  )$$,
  'manager configures a daily fixed remittance from signed terms'
);
select lives_ok(
  $$select public.replace_rider_payment_arrangement(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f4000000-0000-4000-8000-000000000004',
    'a4000000-0000-4000-8000-000000000004',
    'weekly','percentage',null,10,'collections_less_expenses','KES',
    extract(isodow from current_date)::smallint,current_date - 14
  )$$,
  'manager configures weekly percentage terms and a due weekday'
);
select lives_ok(
  $$select public.assign_motorcycle_to_rider(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f3000000-0000-4000-8000-000000000003',
    'e1000000-0000-4000-8000-000000000001'
  )$$,
  'manager assigns an operational motorcycle to the daily rider'
);
select lives_ok(
  $$select public.assign_motorcycle_to_rider(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'f4000000-0000-4000-8000-000000000004',
    'e1000000-0000-4000-8000-000000000002'
  )$$,
  'manager assigns another motorcycle to the weekly rider'
);

set local request.jwt.claim.sub = 'd5000000-0000-4000-8000-000000000005';
select lives_ok(
  $$select public.start_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',current_date,100,75,'good',null,'KES'
  )$$,
  'rider records identity, assigned motorcycle, opening odometer, fuel, and condition'
);
select is(
  public.start_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',current_date,-1,150,'invalid',null,'bad'
  )::text,
  (select id::text from public.daily_operation_reports
   where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and rider_id = 'f3000000-0000-4000-8000-000000000003'
     and report_date = current_date),
  'retrying shift opening returns the same report before revalidating its input'
);
select lives_ok(
  $$insert into public.daily_operation_entries (
    organization_id,report_id,entry_type,description,amount,currency,payment_method,created_by
  ) select
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,'collection','Cash collections',1000,'KES','cash',
    'd5000000-0000-4000-8000-000000000005'
    from public.daily_operation_reports
    where rider_id = 'f3000000-0000-4000-8000-000000000003'
      and report_date = current_date$$,
  'rider records cash collections against the open report'
);
select lives_ok(
  $$insert into public.daily_operation_entries (
    organization_id,report_id,entry_type,description,amount,currency,expense_category,created_by
  ) select
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,'expense','Fuel purchase',200,'KES','fuel',
    'd5000000-0000-4000-8000-000000000005'
    from public.daily_operation_reports
    where rider_id = 'f3000000-0000-4000-8000-000000000003'
      and report_date = current_date$$,
  'rider records a fuel expense against the open report'
);
select lives_ok(
  $$select public.submit_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.daily_operation_reports where rider_id = 'f3000000-0000-4000-8000-000000000003' and report_date = current_date),
    100,75,'good',null,110,1050,200,100,'Declared collections differ'
  )$$,
  'rider closes the shift and submits actual remittance for review'
);
select is(
  (select expected_remittance from public.daily_operation_reports
   where rider_id = 'f3000000-0000-4000-8000-000000000003' and report_date = current_date),
  100::numeric,
  'daily fixed remittance expectation is calculated from the signed arrangement'
);
select is(
  (select discrepancy_amount from public.daily_operation_reports
   where rider_id = 'f3000000-0000-4000-8000-000000000003' and report_date = current_date),
  50::numeric,
  'declared collections are reconciled against actual recorded activity'
);
select is(
  (select cash_collections from public.daily_operation_reports
   where rider_id = 'f3000000-0000-4000-8000-000000000003' and report_date = current_date),
  1000::numeric,
  'cash collections are summarized independently'
);
select throws_ok(
  $$select public.submit_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.daily_operation_reports where rider_id = 'f3000000-0000-4000-8000-000000000003' and report_date = current_date),
    100,75,'good',null,110,1050,200,100,'duplicate submission'
  )$$,
  'P0001',
  'Only an open or rejected report can be submitted',
  'duplicate daily submissions are rejected'
);
select throws_ok(
  $$insert into public.daily_operation_entries (
    organization_id,report_id,entry_type,description,amount,currency,payment_method,created_by
  ) select
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,'collection','Late collection',1,'KES','cash',
    'd5000000-0000-4000-8000-000000000005'
    from public.daily_operation_reports
    where rider_id = 'f3000000-0000-4000-8000-000000000003'
      and report_date = current_date$$,
  '42501',
  null,
  'rider activity is locked once the report is submitted'
);

set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select public.review_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.daily_operation_reports where rider_id = 'f3000000-0000-4000-8000-000000000003' and report_date = current_date),
    'approve',null
  )$$,
  'P0001',
  'A review note is required to approve a discrepancy or outstanding remittance',
  'manager must acknowledge a report discrepancy before approval'
);
select lives_ok(
  $$select public.review_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.daily_operation_reports where rider_id = 'f3000000-0000-4000-8000-000000000003' and report_date = current_date),
    'approve','Receipts reconciled with the cashbook'
  )$$,
  'manager approves a reconciled report with an audit note'
);
set local role postgres;
select throws_ok(
  $$update public.daily_operation_reports
    set actual_remittance = 1
    where rider_id = 'f3000000-0000-4000-8000-000000000003'
      and report_date = current_date$$,
  'P0001',
  'Approved daily reports are immutable',
  'approved daily report values cannot be changed'
);
select is(
  (select count(*)::int from public.motorcycle_odometer_readings
   where organization_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     and motorcycle_id = 'e1000000-0000-4000-8000-000000000001'
     and odometer_km = 110),
  1,
  'approval records the closing odometer in motorcycle history'
);
select throws_ok(
  $$delete from public.daily_operation_entries
    where report_id = (
      select id from public.daily_operation_reports
      where rider_id = 'f3000000-0000-4000-8000-000000000003'
        and report_date = current_date
    )$$,
  'P0001',
  'Activity can only be changed on an open or rejected report',
  'activity entries on approved reports are immutable'
);

set local role authenticated;
set local request.jwt.claim.sub = 'd6000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.start_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',current_date,0,50,'minor_faults','Mirror cracked','KES'
  )$$,
  'weekly rider records a motorcycle fault during shift opening'
);
select lives_ok(
  $$insert into public.daily_operation_entries (
    organization_id,report_id,entry_type,description,amount,currency,payment_method,created_by
  ) select
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,'collection','M-Pesa collections',2000,'KES','mpesa',
    'd6000000-0000-4000-8000-000000000006'
    from public.daily_operation_reports
    where rider_id = 'f4000000-0000-4000-8000-000000000004'
      and report_date = current_date$$,
  'weekly rider records M-Pesa collections'
);
select lives_ok(
  $$insert into public.daily_operation_entries (
    organization_id,report_id,entry_type,description,amount,currency,expense_category,created_by
  ) select
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,'expense','Repair expense',500,'KES','repair',
    'd6000000-0000-4000-8000-000000000006'
    from public.daily_operation_reports
    where rider_id = 'f4000000-0000-4000-8000-000000000004'
      and report_date = current_date$$,
  'weekly rider records repair expenses'
);
select lives_ok(
  $$select public.submit_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.daily_operation_reports where rider_id = 'f4000000-0000-4000-8000-000000000004' and report_date = current_date),
    0,50,'minor_faults','Mirror cracked',15,2000,500,125,''
  )$$,
  'weekly rider submits the daily report and remittance'
);
select is(
  (select expected_remittance from public.daily_operation_reports
   where rider_id = 'f4000000-0000-4000-8000-000000000004' and report_date = current_date),
  150::numeric,
  'weekly percentage uses collections less expenses when the agreement specifies it'
);
select is(
  (select outstanding_balance from public.daily_operation_reports
   where rider_id = 'f4000000-0000-4000-8000-000000000004' and report_date = current_date),
  25::numeric,
  'weekly outstanding balance deducts actual remittance'
);

set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.review_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.daily_operation_reports where rider_id = 'f4000000-0000-4000-8000-000000000004' and report_date = current_date),
    'reject','Please reconcile the remittance with the signed terms'
  )$$,
  'manager returns a report for rider correction'
);
set local request.jwt.claim.sub = 'd6000000-0000-4000-8000-000000000006';
select lives_ok(
  $$select public.submit_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.daily_operation_reports where rider_id = 'f4000000-0000-4000-8000-000000000004' and report_date = current_date),
    0,50,'minor_faults','Mirror cracked',15,2000,500,150,'Remittance corrected'
  )$$,
  'rider can correct and resubmit a rejected report'
);
select is(
  (select expected_remittance from public.daily_operation_reports
   where rider_id = 'f4000000-0000-4000-8000-000000000004' and report_date = current_date),
  150::numeric,
  'resubmission retains the agreement-based weekly expectation'
);
select is(
  (select outstanding_balance from public.daily_operation_reports
   where rider_id = 'f4000000-0000-4000-8000-000000000004' and report_date = current_date),
  0::numeric,
  'corrected remittance clears the weekly outstanding balance'
);
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.review_daily_operation_report(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    (select id from public.daily_operation_reports where rider_id = 'f4000000-0000-4000-8000-000000000004' and report_date = current_date),
    'approve',null
  )$$,
  'manager approves the corrected report with no unresolved discrepancy'
);
select is(
  (select status from public.daily_operation_reports
   where rider_id = 'f4000000-0000-4000-8000-000000000004' and report_date = current_date),
  'approved',
  'corrected weekly report reaches the approved state'
);

select * from finish();
rollback;
