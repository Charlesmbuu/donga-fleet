-- Server/database authorization helpers

create or replace function public.is_organization_member(p_organization_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_memberships m
    where m.organization_id = p_organization_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.has_organization_permission(p_organization_id uuid, p_permission text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_memberships m
    join public.role_permissions rp on rp.role_id = m.role_id
    join public.permissions p on p.id = rp.permission_id
    where m.organization_id = p_organization_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and p.key = p_permission
  );
$$;

create or replace function public.is_organization_founder(p_organization_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_memberships m
    join public.roles r on r.id = m.role_id
    where m.organization_id = p_organization_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and r.is_founder = true
  );
$$;

revoke execute on function public.is_organization_member(uuid) from public, anon, authenticated;
revoke execute on function public.has_organization_permission(uuid,text) from public, anon, authenticated;
revoke execute on function public.is_organization_founder(uuid) from public, anon, authenticated;
grant execute on function public.is_organization_member(uuid) to authenticated;
grant execute on function public.has_organization_permission(uuid,text) to authenticated;
grant execute on function public.is_organization_founder(uuid) to authenticated;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.stakeholders enable row level security;
alter table public.stakeholder_agreements enable row level security;
alter table public.motorcycles enable row level security;
alter table public.ownership_records enable row level security;
alter table public.riders enable row level security;
alter table public.rider_assignments enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.financial_targets enable row level security;
alter table public.financial_milestones enable row level security;
alter table public.organization_documents enable row level security;

create policy "organizations_member_select" on public.organizations
  for select to authenticated using (public.is_organization_member(id));
create policy "organizations_founder_update" on public.organizations
  for update to authenticated using (public.is_organization_founder(id))
  with check (public.is_organization_founder(id));

create policy "profiles_self_select" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles_self_update" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "memberships_member_select" on public.organization_memberships
  for select to authenticated using (public.is_organization_member(organization_id));

create policy "roles_member_select" on public.roles
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "role_permissions_member_select" on public.role_permissions
  for select to authenticated using (
    exists (
      select 1 from public.roles r
      where r.id = role_id and public.is_organization_member(r.organization_id)
    )
  );
create policy "permissions_authenticated_select" on public.permissions
  for select to authenticated using (true);

create policy "stakeholders_member_select" on public.stakeholders
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "stakeholders_writer_insert" on public.stakeholders
  for insert to authenticated with check (public.has_organization_permission(organization_id,'manage_stakeholders'));
create policy "stakeholders_writer_update" on public.stakeholders
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_stakeholders'))
  with check (public.has_organization_permission(organization_id,'manage_stakeholders'));

create policy "agreements_member_select" on public.stakeholder_agreements
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "agreements_writer_insert" on public.stakeholder_agreements
  for insert to authenticated with check (public.has_organization_permission(organization_id,'manage_stakeholders'));
create policy "agreements_writer_update" on public.stakeholder_agreements
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_stakeholders'))
  with check (public.has_organization_permission(organization_id,'manage_stakeholders'));

create policy "motorcycles_member_select" on public.motorcycles
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "motorcycles_writer_insert" on public.motorcycles
  for insert to authenticated with check (public.has_organization_permission(organization_id,'manage_fleet'));
create policy "motorcycles_writer_update" on public.motorcycles
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_fleet'))
  with check (public.has_organization_permission(organization_id,'manage_fleet'));

create policy "ownership_member_select" on public.ownership_records
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "ownership_founder_insert" on public.ownership_records
  for insert to authenticated with check (public.is_organization_founder(organization_id));
create policy "ownership_founder_update" on public.ownership_records
  for update to authenticated using (public.is_organization_founder(organization_id))
  with check (public.is_organization_founder(organization_id));

create policy "riders_member_select" on public.riders
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "riders_writer_insert" on public.riders
  for insert to authenticated with check (public.has_organization_permission(organization_id,'manage_riders'));
create policy "riders_writer_update" on public.riders
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_riders'))
  with check (public.has_organization_permission(organization_id,'manage_riders'));

create policy "assignments_member_select" on public.rider_assignments
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "assignments_writer_insert" on public.rider_assignments
  for insert to authenticated with check (public.has_organization_permission(organization_id,'manage_riders'));
create policy "assignments_writer_update" on public.rider_assignments
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_riders'))
  with check (public.has_organization_permission(organization_id,'manage_riders'));

create policy "transactions_member_select" on public.financial_transactions
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "transactions_finance_insert" on public.financial_transactions
  for insert to authenticated with check (
    public.has_organization_permission(organization_id,'create_transactions')
    and created_by = auth.uid()
  );
create policy "transactions_finance_update" on public.financial_transactions
  for update to authenticated using (
    public.has_organization_permission(organization_id,'modify_transactions')
    and status not in ('approved','posted','void')
  )
  with check (
    public.has_organization_permission(organization_id,'modify_transactions')
    and status not in ('approved','posted','void')
  );

create policy "audit_member_select" on public.audit_logs
  for select to authenticated using (
    organization_id is not null
    and public.has_organization_permission(organization_id,'view_audit')
  );

create policy "notifications_owner_select" on public.notifications
  for select to authenticated using (user_id = auth.uid() and public.is_organization_member(organization_id));
create policy "notifications_owner_update" on public.notifications
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "targets_member_select" on public.financial_targets
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "targets_founder_write" on public.financial_targets
  for insert to authenticated with check (public.is_organization_founder(organization_id));
create policy "targets_founder_update" on public.financial_targets
  for update to authenticated using (public.is_organization_founder(organization_id))
  with check (public.is_organization_founder(organization_id));

create policy "milestones_member_select" on public.financial_milestones
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "milestones_founder_write" on public.financial_milestones
  for insert to authenticated with check (public.is_organization_founder(organization_id));
create policy "milestones_founder_update" on public.financial_milestones
  for update to authenticated using (public.is_organization_founder(organization_id))
  with check (public.is_organization_founder(organization_id));

create policy "documents_member_select" on public.organization_documents
  for select to authenticated using (public.is_organization_member(organization_id));
create policy "documents_writer_insert" on public.organization_documents
  for insert to authenticated with check (
    public.has_organization_permission(organization_id,'manage_documents')
    and uploaded_by = auth.uid()
  );
create policy "documents_writer_update" on public.organization_documents
  for update to authenticated using (public.has_organization_permission(organization_id,'manage_documents'))
  with check (public.has_organization_permission(organization_id,'manage_documents'));
create policy "documents_founder_delete" on public.organization_documents
  for delete to authenticated using (public.is_organization_founder(organization_id));
