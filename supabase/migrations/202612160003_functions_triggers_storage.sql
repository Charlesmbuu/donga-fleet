-- Audit, protected financial actions, membership management, and secure storage

create or replace function public.prevent_approved_financial_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Financial transaction deletion is prohibited';
  end if;

  if tg_op = 'UPDATE' and old.status in ('approved','posted','void') then
    if row(old.*) is distinct from row(new.*) then
      raise exception 'Approved, posted, and void financial transactions are immutable';
    end if;
  end if;

  return new;
end;
$$;

create trigger financial_transaction_mutation_guard
before update or delete on public.financial_transactions
for each row execute function public.prevent_approved_financial_mutation();

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_record_id uuid;
begin
  if tg_op = 'DELETE' then
    v_org_id := (to_jsonb(old)->>'organization_id')::uuid;
    v_record_id := (to_jsonb(old)->>'id')::uuid;
  else
    v_org_id := (to_jsonb(new)->>'organization_id')::uuid;
    v_record_id := (to_jsonb(new)->>'id')::uuid;
  end if;

  insert into public.audit_logs (
    organization_id, actor_id, action, table_name, record_id, old_data, new_data
  ) values (
    v_org_id,
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    v_record_id,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else null end
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

do $$
declare
  audit_table text;
begin
  foreach audit_table in array array[
    'organizations','organization_memberships','stakeholders','stakeholder_agreements',
    'motorcycles','ownership_records','riders','rider_assignments',
    'financial_transactions','notifications','financial_targets',
    'financial_milestones','organization_documents'
  ]
  loop
    execute format(
      'create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',
      audit_table,
      audit_table
    );
  end loop;
end;
$$;

create or replace function public.invite_or_add_member(
  p_organization_id uuid,
  p_user_id uuid,
  p_role_key text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role_id uuid;
  v_membership_id uuid;
begin
  if not public.is_organization_founder(p_organization_id) then
    raise exception 'Founder permission required';
  end if;

  select id into v_role_id
  from public.roles
  where organization_id = p_organization_id and key = p_role_key;

  if v_role_id is null then
    raise exception 'Unknown role';
  end if;

  insert into public.organization_memberships (
    organization_id, user_id, role_id, status
  ) values (
    p_organization_id, p_user_id, v_role_id, 'active'
  )
  on conflict (organization_id, user_id) do update
    set role_id = excluded.role_id,
        status = 'active',
        updated_at = now()
  returning id into v_membership_id;

  return v_membership_id;
end;
$$;

revoke execute on function public.invite_or_add_member(uuid,uuid,text) from public, anon;
grant execute on function public.invite_or_add_member(uuid,uuid,text) to authenticated;

create or replace function public.remove_member(p_organization_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_organization_founder(p_organization_id) then
    raise exception 'Founder permission required';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'A founder cannot remove their own membership';
  end if;

  update public.organization_memberships
  set status = 'removed', updated_at = now()
  where organization_id = p_organization_id and user_id = p_user_id;
end;
$$;

revoke execute on function public.remove_member(uuid,uuid) from public, anon;
grant execute on function public.remove_member(uuid,uuid) to authenticated;

create or replace function public.approve_financial_transaction(p_transaction_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
begin
  select organization_id into v_org_id
  from public.financial_transactions
  where id = p_transaction_id;

  if v_org_id is null then
    raise exception 'Transaction not found';
  end if;

  if not public.is_organization_founder(v_org_id) then
    raise exception 'Founder approval required';
  end if;

  update public.financial_transactions
  set status = 'approved',
      approved_by = auth.uid(),
      approved_at = now(),
      updated_at = now()
  where id = p_transaction_id
    and status in ('draft','pending');
end;
$$;

revoke execute on function public.approve_financial_transaction(uuid) from public, anon;
grant execute on function public.approve_financial_transaction(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'organization-documents',
  'organization-documents',
  false,
  20971520,
  array['application/pdf','image/jpeg','image/png','text/plain']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "organization_documents_storage_select"
on storage.objects for select to authenticated
using (
  bucket_id = 'organization-documents'
  and exists (
    select 1
    from public.organization_documents d
    where d.storage_bucket = 'organization-documents'
      and d.storage_object_path = storage.objects.name
      and public.is_organization_member(d.organization_id)
  )
);

create policy "organization_documents_storage_insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'organization-documents'
  and public.has_organization_permission(
    (storage.foldername(name))[1]::uuid,
    'manage_documents'
  )
);

create policy "organization_documents_storage_delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'organization-documents'
  and public.is_organization_founder(
    (storage.foldername(name))[1]::uuid
  )
);
