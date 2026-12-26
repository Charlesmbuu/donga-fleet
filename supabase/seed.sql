-- Development-only seed data.
-- Do not run this file against production.

insert into public.permissions (key, description) values
  ('manage_members','Invite, remove, and assign organization members'),
  ('manage_stakeholders','Create and update stakeholder records'),
  ('manage_fleet','Create and update motorcycle records'),
  ('manage_riders','Create and update riders and assignments'),
  ('create_transactions','Create draft or pending financial transactions'),
  ('modify_transactions','Modify non-final financial transactions'),
  ('approve_transactions','Approve financial transactions'),
  ('view_audit','View organization audit history'),
  ('manage_documents','Upload and update organization documents'),
  ('manage_targets','Create and update financial targets')
on conflict (key) do update set description = excluded.description;

insert into public.organizations (id, name, slug, status)
values (
  '11111111-1111-4111-8111-111111111111',
  'DongaFleet Development',
  'dongafleet-development',
  'active'
)
on conflict (slug) do update set name = excluded.name, status = excluded.status;

insert into public.roles (organization_id, key, name, is_founder) values
  ('11111111-1111-4111-8111-111111111111','founder','Founder',true),
  ('11111111-1111-4111-8111-111111111111','finance','Finance Manager',false),
  ('11111111-1111-4111-8111-111111111111','operations','Operations Manager',false),
  ('11111111-1111-4111-8111-111111111111','viewer','Viewer',false)
on conflict (organization_id, key) do update set name = excluded.name, is_founder = excluded.is_founder;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.organization_id = '11111111-1111-4111-8111-111111111111'
  and r.key = 'founder'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key in (
  'create_transactions','modify_transactions','approve_transactions','view_audit',
  'manage_documents','manage_targets'
)
where r.organization_id = '11111111-1111-4111-8111-111111111111'
  and r.key = 'finance'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.key in (
  'manage_stakeholders','manage_fleet','manage_riders','manage_documents'
)
where r.organization_id = '11111111-1111-4111-8111-111111111111'
  and r.key = 'operations'
on conflict do nothing;
