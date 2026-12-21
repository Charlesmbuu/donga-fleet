begin;

create extension if not exists pgtap;

insert into public.organizations (id, name, slug)
values ('c1000000-0000-4000-8000-000000000001','Stakeholder Growth Test','stakeholder-growth-test');

insert into public.roles (id, organization_id, key, name, is_founder)
values
  ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','founder','Founder',true),
  ('c2000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000001','stakeholder_manager','Stakeholder Manager',false);

insert into auth.users (id, aud, role, email)
values
  ('c3000000-0000-4000-8000-000000000001','authenticated','authenticated','founder@growth.test'),
  ('c3000000-0000-4000-8000-000000000002','authenticated','authenticated','owner-one@growth.test'),
  ('c3000000-0000-4000-8000-000000000003','authenticated','authenticated','owner-two@growth.test'),
  ('c3000000-0000-4000-8000-000000000004','authenticated','authenticated','outsider@growth.test'),
  ('c3000000-0000-4000-8000-000000000005','authenticated','authenticated','manager@growth.test');

insert into public.role_permissions (role_id, permission_id)
select 'c2000000-0000-4000-8000-000000000001', id
from public.permissions
where key in ('manage_stakeholders','manage_growth')
on conflict do nothing;
insert into public.role_permissions (role_id, permission_id)
select 'c2000000-0000-4000-8000-000000000002', id
from public.permissions
where key = 'manage_stakeholders'
on conflict do nothing;

insert into public.organization_memberships (organization_id, user_id, role_id, status)
values (
  'c1000000-0000-4000-8000-000000000001',
  'c3000000-0000-4000-8000-000000000001',
  'c2000000-0000-4000-8000-000000000001',
  'active'
);
insert into public.organization_memberships (organization_id, user_id, role_id, status)
values (
  'c1000000-0000-4000-8000-000000000001',
  'c3000000-0000-4000-8000-000000000005',
  'c2000000-0000-4000-8000-000000000002',
  'active'
);

insert into public.stakeholders (
  id, organization_id, name, stakeholder_type
)
values
  ('c4000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','Owner One','individual'),
  ('c4000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000001','Owner Two','company');

insert into public.stakeholder_relationship_roles (organization_id, stakeholder_id, role)
values
  ('c1000000-0000-4000-8000-000000000001','c4000000-0000-4000-8000-000000000001','motorcycle_asset_owner'),
  ('c1000000-0000-4000-8000-000000000001','c4000000-0000-4000-8000-000000000002','lender');

insert into public.stakeholder_agreements (
  id, organization_id, stakeholder_id, title, terms, effective_date, status, arrangement_type
)
values
  ('c5000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','c4000000-0000-4000-8000-000000000001','Owner One Base Agreement','Verified test terms',current_date,'active','ownership'),
  ('c5000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000001','c4000000-0000-4000-8000-000000000002','Owner Two Base Agreement','Separate test terms',current_date,'active','loan');

insert into public.motorcycles (id, organization_id, registration_number, make, model, status)
values
  ('c6000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','GROWTH-001','Test Make','One','active'),
  ('c6000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000001','GROWTH-002','Test Make','Two','active');

insert into public.ownership_records (
  organization_id, motorcycle_id, stakeholder_id, ownership_percentage, effective_from, status
)
values (
  'c1000000-0000-4000-8000-000000000001',
  'c6000000-0000-4000-8000-000000000001',
  'c4000000-0000-4000-8000-000000000001',
  100,
  current_date,
  'active'
);

insert into public.financial_accounts (
  id, organization_id, account_code, account_name, account_type, account_kind
)
values (
  'c7000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001',
  'TEST-CASH',
  'Test cash',
  'asset',
  'cash'
);

insert into public.financial_transactions (
  id, organization_id, stakeholder_id, type, amount, currency, occurred_at,
  description, status, approved_by, approved_at, created_by, financial_kind, payment_method
)
values
  ('c8000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','c4000000-0000-4000-8000-000000000001','distribution',150,'KES',now(),'Owner One posted distribution','posted','c3000000-0000-4000-8000-000000000001',now(),'c3000000-0000-4000-8000-000000000001','distribution','cash'),
  ('c8000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000001','c4000000-0000-4000-8000-000000000002','distribution',225,'KES',now(),'Owner Two posted distribution','posted','c3000000-0000-4000-8000-000000000001',now(),'c3000000-0000-4000-8000-000000000001','distribution','cash');

insert into public.financial_journal_entries (
  id, organization_id, source_transaction_id, entry_date, currency, description, posted_by
)
values
  ('c9000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','c8000000-0000-4000-8000-000000000001',current_date,'KES','Owner One statement entry','c3000000-0000-4000-8000-000000000001'),
  ('c9000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000001','c8000000-0000-4000-8000-000000000002',current_date,'KES','Owner Two statement entry','c3000000-0000-4000-8000-000000000001');

insert into public.financial_journal_lines (
  organization_id, journal_entry_id, account_id, debit, credit, stakeholder_id
)
values
  ('c1000000-0000-4000-8000-000000000001','c9000000-0000-4000-8000-000000000001','c7000000-0000-4000-8000-000000000001',150,0,'c4000000-0000-4000-8000-000000000001'),
  ('c1000000-0000-4000-8000-000000000001','c9000000-0000-4000-8000-000000000002','c7000000-0000-4000-8000-000000000001',225,0,'c4000000-0000-4000-8000-000000000002');

insert into public.public_business_profiles (
  organization_id, display_name, summary, contact_email, is_published, updated_by
)
values (
  'c1000000-0000-4000-8000-000000000001',
  'Growth Test Business',
  'A configured business profile used for public form policy tests.',
  'hello@growth.test',
  true,
  'c3000000-0000-4000-8000-000000000001'
);

insert into public.service_catalog (
  id, organization_id, name, category, summary, status, is_published, created_by
)
values (
  'ca000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001',
  'Test published service',
  'other',
  'A service published for public intake policy tests.',
  'active',
  true,
  'c3000000-0000-4000-8000-000000000001'
);

select plan(57);

set local role authenticated;
set local request.jwt.claim.sub = 'c3000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.link_stakeholder_portal_user(
    'c1000000-0000-4000-8000-000000000001',
    'c4000000-0000-4000-8000-000000000001',
    'c3000000-0000-4000-8000-000000000002'
  )$$,
  'founder can link a verified existing stakeholder account'
);
select lives_ok(
  $$select public.link_stakeholder_portal_user(
    'c1000000-0000-4000-8000-000000000001',
    'c4000000-0000-4000-8000-000000000002',
    'c3000000-0000-4000-8000-000000000003'
  )$$,
  'founder can link a second stakeholder without sharing portal records'
);

set local role authenticated;
set local request.jwt.claim.sub = 'c3000000-0000-4000-8000-000000000005';
select throws_ok(
  $$update public.stakeholders
    set portal_user_id = 'c3000000-0000-4000-8000-000000000004'
    where id = 'c4000000-0000-4000-8000-000000000001'$$,
  'P0001',
  'Founder approval is required to link stakeholder portal accounts',
  'stakeholder managers cannot directly reassign portal identities'
);
select throws_ok(
  $$select public.link_stakeholder_portal_user(
    'c1000000-0000-4000-8000-000000000001',
    'c4000000-0000-4000-8000-000000000001',
    'c3000000-0000-4000-8000-000000000004'
  )$$,
  'P0001',
  'Founder permission required to link a stakeholder account',
  'stakeholder managers cannot bypass founder identity linking'
);

set local role authenticated;
set local request.jwt.claim.sub = 'c3000000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.stakeholders where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'stakeholder sees only their own stakeholder record');
select is((select count(*)::int from public.stakeholders where id = 'c4000000-0000-4000-8000-000000000002'),0,'stakeholder cannot see another stakeholder record');
select is((select count(*)::int from public.stakeholder_agreements where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'stakeholder sees only their own agreements');
select is((select count(*)::int from public.stakeholder_relationship_roles where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'stakeholder sees only their own relationship role');
select is((select count(*)::int from public.stakeholder_owned_assets where stakeholder_id = 'c4000000-0000-4000-8000-000000000001'),1,'stakeholder sees only their own motorcycle ownership');
select is((select count(*)::int from public.stakeholder_financial_statement where stakeholder_id = 'c4000000-0000-4000-8000-000000000001'),1,'stakeholder statement contains only their posted financial transaction');
select is((select count(*)::int from public.financial_journal_entries where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'stakeholder can access only their linked journal entry');
select is((select count(*)::int from public.financial_transactions where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'stakeholder cannot query another stakeholder transaction');
select throws_ok(
  $$update public.ownership_records set ownership_percentage = 99 where stakeholder_id = 'c4000000-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'stakeholder cannot directly alter legal ownership'
);

set local role authenticated;
set local request.jwt.claim.sub = 'c3000000-0000-4000-8000-000000000001';
select lives_ok(
  $$insert into public.stakeholder_governance_requests (
    organization_id, stakeholder_id, request_type, details, submitted_by
  ) values (
    'c1000000-0000-4000-8000-000000000001',
    'c4000000-0000-4000-8000-000000000001',
    'new_arrangement',
    '{"title":"Approved test arrangement","arrangement_type":"revenue_share","effective_date":"2026-01-01","terms":"Explicit test terms"}'::jsonb,
    'c3000000-0000-4000-8000-000000000001'
  )$$,
  'founder can submit an agreement proposal for formal review'
);
select is((select count(*)::int from public.stakeholder_governance_requests where status = 'pending'),1,'new agreement remains pending before approval');

set local role authenticated;
set local request.jwt.claim.sub = 'c3000000-0000-4000-8000-000000000002';
select is((select count(*)::int from public.stakeholder_governance_requests where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'stakeholder sees only requests linked to their identity');

set local role authenticated;
set local request.jwt.claim.sub = 'c3000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.review_stakeholder_governance_request(
    (select id from public.stakeholder_governance_requests where request_type = 'new_arrangement' limit 1),
    true,
    'Approved after review'
  )$$,
  'founder approval activates the proposed agreement'
);
select is((select count(*)::int from public.stakeholder_agreements where stakeholder_id = 'c4000000-0000-4000-8000-000000000001'),2,'approved proposal creates an agreement for the correct stakeholder');
select is((select count(*)::int from public.stakeholder_agreement_versions where current_data->>'title' = 'Approved test arrangement'),1,'agreement version history records the approval');
select is((select count(*)::int from public.stakeholder_approval_history where action in ('submitted','approved')),2,'submission and approval history are preserved');
select throws_ok(
  $$insert into public.stakeholder_agreements (
    organization_id, stakeholder_id, title, effective_date, status
  ) values (
    'c1000000-0000-4000-8000-000000000001',
    'c4000000-0000-4000-8000-000000000001',
    'Bypass proposal',
    current_date,
    'active'
  )$$,
  '42501',
  null,
  'agreements cannot be created directly without the approval workflow'
);

select lives_ok(
  $$insert into public.stakeholder_governance_requests (
    organization_id, stakeholder_id, request_type, motorcycle_id, details, submitted_by
  ) values (
    'c1000000-0000-4000-8000-000000000001',
    'c4000000-0000-4000-8000-000000000001',
    'ownership_change',
    'c6000000-0000-4000-8000-000000000002',
    '{"motorcycle_id":"c6000000-0000-4000-8000-000000000002","ownership_percentage":100,"effective_from":"2026-01-01"}'::jsonb,
    'c3000000-0000-4000-8000-000000000001'
  )$$,
  'founder can submit motorcycle-specific ownership proposal'
);
select lives_ok(
  $$select public.review_stakeholder_governance_request(
    (select id from public.stakeholder_governance_requests where request_type = 'ownership_change' limit 1),
    true,
    'Ownership reviewed'
  )$$,
  'ownership proposal is applied only after founder approval'
);
select is((select count(*)::int from public.ownership_records where stakeholder_id = 'c4000000-0000-4000-8000-000000000001'),2,'approved ownership history preserves both motorcycle interests');

select lives_ok(
  $$insert into public.stakeholder_governance_requests (
    organization_id, request_type, amount, currency, details, submitted_by
  ) values (
    'c1000000-0000-4000-8000-000000000001',
    'major_expenditure',
    5000,
    'KES',
    '{"description":"Test expenditure approval"}'::jsonb,
    'c3000000-0000-4000-8000-000000000001'
  )$$,
  'founder can submit a major expenditure approval request'
);
select throws_ok(
  $$select public.review_stakeholder_governance_request(
    (select id from public.stakeholder_governance_requests where request_type = 'major_expenditure' limit 1),
    false,
    null
  )$$,
  'P0001',
  'A reason is required when rejecting a request',
  'rejection requires an explicit reason'
);
select lives_ok(
  $$select public.review_stakeholder_governance_request(
    (select id from public.stakeholder_governance_requests where request_type = 'major_expenditure' limit 1),
    false,
    'Not approved in test'
  )$$,
  'founder can reject a financial approval request with a reason'
);
select is((select count(*)::int from public.financial_transactions where organization_id = 'c1000000-0000-4000-8000-000000000001'),2,'governance approval requests do not fabricate or post financial transactions');

set local role authenticated;
set local request.jwt.claim.sub = 'c3000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.review_stakeholder_governance_request(
    (select id from public.stakeholder_governance_requests where request_type = 'major_expenditure' limit 1),
    true,
    null
  )$$,
  'P0001',
  'Founder approval required',
  'stakeholder account cannot approve governance requests'
);
select is((select count(*)::int from public.stakeholder_owned_assets where stakeholder_id = 'c4000000-0000-4000-8000-000000000001'),2,'stakeholder portal reflects approved ownership records only');

set local role authenticated;
set local request.jwt.claim.sub = 'c3000000-0000-4000-8000-000000000004';
select is((select count(*)::int from public.stakeholders where organization_id = 'c1000000-0000-4000-8000-000000000001'),0,'unlinked user cannot see stakeholder data');

set local role anon;
set local request.jwt.claim.sub = '';
select is((select count(*)::int from public.service_catalog where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'anonymous visitor sees published active service listing');
select is((select count(*)::int from public.public_business_profiles where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'anonymous visitor sees published public business profile');
select throws_ok(
  $$select count(*) from public.public_customer_records$$,
  '42501',
  null,
  'anonymous visitor cannot read customer records'
);
select throws_ok(
  $$insert into public.service_requests (
    organization_id, customer_id, service_id, request_details
  ) values (
    'c1000000-0000-4000-8000-000000000001',
    'c4000000-0000-4000-8000-000000000001',
    'ca000000-0000-4000-8000-000000000001',
    'Direct inserts are not allowed for public requests'
  )$$,
  '42501',
  null,
  'public request creation is limited to validated intake functions'
);
select isnt(
  public.register_public_customer('Public Customer','public@growth.test','+254700000111'),
  null::uuid,
  'public customer registration creates a private customer record'
);
select isnt(
  public.submit_public_service_request(
    'ca000000-0000-4000-8000-000000000001',
    'Public Customer',
    'public@growth.test',
    '+254700000111',
    'Please contact me about the published test service.'
  ),
  null::uuid,
  'public service request is created only for an active published service'
);
select isnt(
  public.submit_public_partnership_enquiry(
    'Test Partner Ltd','Partner Contact','partner@growth.test','+254700000222',
    'Please contact us to discuss a possible partnership.'
  ),
  null::uuid,
  'public partnership enquiry is captured'
);
select isnt(
  public.submit_rider_recruitment_application(
    'Applicant One','applicant@growth.test','+254700000333','LIC-TEST',3,
    'Weekdays','Development recruitment test application.'
  ),
  null::uuid,
  'public rider application is captured for internal review'
);
select throws_ok(
  $$select count(*) from public.service_requests$$,
  '42501',
  null,
  'anonymous visitors cannot read submitted service requests'
);

set local role authenticated;
set local request.jwt.claim.sub = 'c3000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.public_customer_records where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'founder can manage private customer registration data');
select is((select count(*)::int from public.service_requests where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'founder can review submitted service requests');
select is((select count(*)::int from public.partnership_enquiries where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'founder can review partnership enquiries');
select is((select count(*)::int from public.rider_recruitment_applications where organization_id = 'c1000000-0000-4000-8000-000000000001'),1,'founder can review rider applications');
select throws_ok(
  $$select public.update_service_request_status(
    (select id from public.service_requests limit 1),
    'closed',
    null,
    null
  )$$,
  'P0001',
  'Invalid service request status transition: new to closed',
  'service request transitions are validated server-side'
);
select lives_ok(
  $$select public.update_service_request_status(
    (select id from public.service_requests limit 1),
    'triaged',
    null,
    'Initial review'
  )$$,
  'service request can move to triage'
);
select throws_ok(
  $$select public.update_service_request_status(
    (select id from public.service_requests limit 1),
    'assigned',
    null,
    null
  )$$,
  'P0001',
  'Choose an active organization member before assigning this request',
  'assignment requires an active staff member'
);
select lives_ok(
  $$select public.update_service_request_status(
    (select id from public.service_requests limit 1),
    'assigned',
    'c3000000-0000-4000-8000-000000000001',
    'Assigned for follow-up'
  )$$,
  'founder can assign the service request to an active member'
);
select lives_ok(
  $$select public.update_service_request_status(
    (select id from public.service_requests limit 1),
    'in_progress',
    null,
    'Work started'
  )$$,
  'assigned service request can enter progress'
);
select lives_ok(
  $$select public.update_partnership_enquiry_status(
    (select id from public.partnership_enquiries limit 1),'reviewing',null
  )$$,
  'partnership enquiry can enter review'
);
select lives_ok(
  $$select public.update_partnership_enquiry_status(
    (select id from public.partnership_enquiries limit 1),'approved',null
  )$$,
  'partnership enquiry decision is tracked'
);
select lives_ok(
  $$select public.update_partnership_enquiry_status(
    (select id from public.partnership_enquiries limit 1),'closed',null
  )$$,
  'partnership enquiry can be closed after review'
);
select lives_ok(
  $$select public.update_rider_application_status(
    (select id from public.rider_recruitment_applications limit 1),'screening',null
  )$$,
  'rider application can enter screening'
);
select lives_ok(
  $$select public.update_rider_application_status(
    (select id from public.rider_recruitment_applications limit 1),'shortlisted',null
  )$$,
  'rider application can be shortlisted'
);
select lives_ok(
  $$select public.update_rider_application_status(
    (select id from public.rider_recruitment_applications limit 1),'interview',null
  )$$,
  'shortlisted rider can move to interview'
);
select lives_ok(
  $$select public.update_rider_application_status(
    (select id from public.rider_recruitment_applications limit 1),'accepted',null
  )$$,
  'rider recruitment decision can be recorded'
);
select ok(
  (select count(*) >= 11 from public.growth_activity
   where organization_id = 'c1000000-0000-4000-8000-000000000001'),
  'growth activity history records submissions and workflow transitions'
);

select * from finish();
rollback;
