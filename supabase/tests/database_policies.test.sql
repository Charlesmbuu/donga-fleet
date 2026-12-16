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
  ('10000000-0000-4000-8000-000000000004','manage_members','Manage members');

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

select plan(7);

set local role authenticated;
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
select ok(public.is_organization_founder('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),'founder helper recognizes founder');
select is((select count(*)::int from public.organizations),1,'founder sees only their organization');

set local request.jwt.claim.sub = 'd3000000-0000-4000-8000-000000000003';
select ok(not public.has_organization_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','create_transactions'),'viewer lacks transaction permission');
select is((select count(*)::int from public.organizations),1,'viewer cannot see another organization');

set local role postgres;
set local request.jwt.claim.sub = '';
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

select * from finish();
rollback;
