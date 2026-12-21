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

select plan(24);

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

select * from finish();
rollback;
