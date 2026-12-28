begin;

create extension if not exists pgtap;

insert into auth.users (id, aud, role, email)
values
  ('d7000000-0000-4000-8000-000000000007','authenticated','authenticated','founder@mobility.test'),
  ('d8000000-0000-4000-8000-000000000008','authenticated','authenticated','rider@mobility.test'),
  ('d9000000-0000-4000-8000-000000000009','authenticated','authenticated','outsider@mobility.test');

insert into private.organization_bootstrap_authorization (
  singleton, authorized_user_id
) values (
  true, 'd7000000-0000-4000-8000-000000000007'
);

create temporary table mobility_test_state (
  organization_id uuid,
  rider_id uuid,
  service_id uuid,
  service_request_id uuid,
  booking_reference text,
  access_code text,
  transaction_id uuid
);
grant select, update on mobility_test_state to authenticated, anon;

select plan(23);

set local role authenticated;
set local request.jwt.claim.sub = 'd9000000-0000-4000-8000-000000000009';
select throws_ok(
  $$select public.bootstrap_dongafleet_organization()$$,
  'P0001',
  'This account is not authorized to initialize DongaFleet',
  'an account other than the preauthorized founder cannot bootstrap'
);

set local request.jwt.claim.sub = 'd7000000-0000-4000-8000-000000000007';
select lives_ok(
  $$select public.bootstrap_dongafleet_organization()$$,
  'the preauthorized founder can initialize DongaFleet'
);

reset role;
insert into mobility_test_state (organization_id)
select organization_id
from private.organization_bootstrap_authorization
where singleton;

select is(
  (select count(*)::int
   from public.organization_memberships membership
   join public.roles role on role.id = membership.role_id
   where membership.organization_id = (select organization_id from mobility_test_state)
     and membership.user_id = 'd7000000-0000-4000-8000-000000000007'
     and membership.status = 'active'
     and role.is_founder),
  1,
  'bootstrap creates one active founder membership'
);
select is(
  (select count(*)::int
   from public.role_permissions role_permission
   join public.roles role on role.id = role_permission.role_id
   where role.organization_id = (select organization_id from mobility_test_state)
     and role.is_founder),
  (select count(*)::int from public.permissions),
  'the founder role receives the existing permission catalog'
);
select is(
  (select organization_id::text
   from private.organization_bootstrap_authorization
   where singleton),
  (select public.bootstrap_dongafleet_organization()::text),
  'a repeat bootstrap by the same founder returns the same organization'
);

insert into public.roles (organization_id, key, name, is_founder)
select organization_id, 'rider', 'Rider', false
from mobility_test_state;
insert into public.organization_memberships (organization_id, user_id, role_id, status)
select state.organization_id, 'd8000000-0000-4000-8000-000000000008', role.id, 'active'
from mobility_test_state state
join public.roles role
  on role.organization_id = state.organization_id
  and role.key = 'rider';
insert into public.motorcycles (
  id, organization_id, registration_number, status
)
select
  'da000000-0000-4000-8000-00000000000a',
  organization_id,
  'MOBILITY-TEST-1',
  'active'
from mobility_test_state;
insert into public.riders (
  id, organization_id, profile_id, full_name, status
)
select
  'db000000-0000-4000-8000-00000000000b',
  organization_id,
  'd8000000-0000-4000-8000-000000000008',
  'Mobility Test Rider',
  'active'
from mobility_test_state;
update mobility_test_state
set rider_id = 'db000000-0000-4000-8000-00000000000b',
    access_code = repeat('a7', 32);

insert into public.rider_assignments (
  organization_id, rider_id, motorcycle_id, status
)
select
  organization_id,
  rider_id,
  'da000000-0000-4000-8000-00000000000a',
  'active'
from mobility_test_state;

insert into public.public_business_profiles (
  organization_id, display_name, summary, contact_email, is_published
)
select
  organization_id,
  'DongaFleet Mobility Test',
  'Test-only published mobility service profile.',
  'mobility-test@dongafleet.invalid',
  true
from mobility_test_state;
insert into public.service_catalog (
  id, organization_id, name, category, summary, status, is_published, created_by
)
select
  'dc000000-0000-4000-8000-00000000000c',
  organization_id,
  'Test delivery service',
  'delivery',
  'Test-only delivery service for the mobility workflow.',
  'active',
  true,
  'd7000000-0000-4000-8000-000000000007'
from mobility_test_state;
update mobility_test_state
set service_id = 'dc000000-0000-4000-8000-00000000000c';

select lives_ok(
  $$update mobility_test_state
    set booking_reference = public.create_public_mobility_booking(
      service_id,
      'Test Customer',
      'customer@mobility.test',
      null,
      'Test pickup',
      'Test destination',
      'Test-only booking details for delivery.',
      access_code
    )$$,
  'public request creates a mobility booking'
);
update mobility_test_state
set service_request_id = (
  select id from public.service_requests
  where booking_reference = mobility_test_state.booking_reference
);

select is(
  public.lookup_public_mobility_booking(
    (select booking_reference from mobility_test_state),
    repeat('00', 32)
  ),
  null,
  'an incorrect high-entropy access code reveals no booking'
);
select is(
  public.lookup_public_mobility_booking(
    (select booking_reference from mobility_test_state),
    (select access_code from mobility_test_state)
  )->>'status',
  'new',
  'the correct reference and access code return the booking status'
);

set local role authenticated;
set local request.jwt.claim.sub = 'd7000000-0000-4000-8000-000000000007';
select lives_ok(
  $$select public.assign_mobility_booking_to_rider(
    (select service_request_id from mobility_test_state),
    (select rider_id from mobility_test_state)
  )$$,
  'a founder can dispatch to a linked active rider and motorcycle'
);
select is(
  (select availability::text
   from public.riders
   where id = (select rider_id from mobility_test_state)),
  'assigned',
  'dispatch marks the rider unavailable for another job'
);
set local request.jwt.claim.sub = 'd8000000-0000-4000-8000-000000000008';
select is(
  (select count(*)::int from public.get_my_mobility_bookings()),
  1,
  'a rider sees the booking assigned to their own account'
);
select lives_ok(
  $$select public.respond_to_mobility_booking(
    (select service_request_id from mobility_test_state), true
  )$$,
  'the assigned rider can accept the job'
);
select lives_ok(
  $$select public.update_my_mobility_booking(
    (select service_request_id from mobility_test_state), 'in_progress'
  )$$,
  'the assigned rider can start the service'
);
select lives_ok(
  $$select public.update_my_mobility_booking(
    (select service_request_id from mobility_test_state), 'completed'
  )$$,
  'the assigned rider can complete the service'
);

reset role;
select is(
  (select availability::text
   from public.riders
   where id = (select rider_id from mobility_test_state)),
  'available',
  'completing the job returns the rider to available status'
);
set local role authenticated;
set local request.jwt.claim.sub = 'd9000000-0000-4000-8000-000000000009';
select is(
  (select count(*)::int from public.get_my_mobility_bookings()),
  0,
  'an unrelated account sees no rider jobs'
);
select throws_ok(
  $$select public.respond_to_mobility_booking(
    (select service_request_id from mobility_test_state), true
  )$$,
  'P0001',
  'Assigned booking not found or no longer awaiting response',
  'an unrelated account cannot accept another rider job'
);

set local role authenticated;
set local request.jwt.claim.sub = 'd7000000-0000-4000-8000-000000000007';
select lives_ok(
  $$update mobility_test_state
    set transaction_id = public.record_completed_booking_revenue(
      service_request_id, 1250, 'KES', 'cash'
    )$$,
  'a finance-authorized founder can link a confirmed pending receipt'
);
select is(
  (select transaction_id
   from mobility_test_state),
  (select public.record_completed_booking_revenue(
    service_request_id, 1250, 'KES', 'cash'
  ) from mobility_test_state),
  'repeating the same revenue request returns its existing transaction'
);
select throws_ok(
  $$select public.record_completed_booking_revenue(
    (select service_request_id from mobility_test_state), 1300, 'KES', 'cash'
  )$$,
  'P0001',
  'A different pending transaction is already linked to this booking',
  'a retry with conflicting payment details does not hide a prior entry'
);
select is(
  (select status::text
   from public.financial_transactions
   where source_service_request_id = (select service_request_id from mobility_test_state)),
  'pending',
  'booking revenue remains pending for founder review'
);
select is(
  (select count(*)::int
   from public.financial_transactions
   where source_service_request_id = (select service_request_id from mobility_test_state)),
  1,
  'a booking can have at most one linked revenue transaction'
);

set local role anon;
select lives_ok(
  $$select public.submit_public_mobility_feedback(
    (select booking_reference from mobility_test_state),
    (select access_code from mobility_test_state),
    5,
    'Test-only feedback'
  )$$,
  'a customer can submit feedback after service completion'
);

reset role;
select * from finish();
rollback;
