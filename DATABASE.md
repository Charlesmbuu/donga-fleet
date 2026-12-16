# DongaFleet Database

## Data model

The central PostgreSQL schema uses UUID primary keys and organization-scoped foreign keys for:

- organizations and user profiles
- organization memberships, roles, and permissions
- stakeholders and agreements
- motorcycles and ownership records
- riders and assignments
- financial transactions
- audit logs and notifications
- financial targets and milestones
- organization documents

Foreign keys use cascade or restrict behavior appropriate to preserving ownership and financial history. Status fields and date constraints prevent invalid lifecycle states.

## Authorization model

Identity comes from Supabase Auth (`auth.users`). Authorization is enforced with PostgreSQL Row Level Security and `SECURITY DEFINER` helpers:

- `is_organization_member`
- `has_organization_permission`
- `is_organization_founder`

The application must not use client-side role checks as the sole authorization mechanism. Sensitive application operations should use authenticated Supabase server clients and database RPC functions.

Founder-only operations include:

- adding or changing organization members
- removing organization members
- approving financial transactions
- changing ownership records and targets
- deleting organization documents

Financial transaction deletion is prohibited at the database layer. Approved, posted, and void records are immutable. Audit triggers preserve insert, update, and delete history for sensitive tables.

## Secure documents

Documents are stored in the private `organization-documents` Storage bucket. Organization-scoped Storage object policies require membership or permissions for access. Document paths should begin with the organization UUID:

`<organization-id>/<document-name>`

Do not make the bucket public.

## Founder setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Install the Supabase CLI:

   ```powershell
   npm install --save-dev supabase
   npx supabase link --project-ref <project-ref>
   ```

5. Review the migrations under `supabase/migrations/`.
6. Push migrations through the Supabase CLI or dashboard SQL editor.
7. Create the founder identity with Supabase Auth.
8. Add the founder membership only through `public.invite_or_add_member(...)` or a reviewed SQL session.
9. Never add `SUPABASE_SERVICE_ROLE_KEY` to browser code or source control.
10. Revoke and rotate any service-role key that has been exposed outside a secret manager.

### First founder membership

After the founder user exists, run an authenticated SQL session or one-time administration task. The organization and roles must first be created:

```sql
select public.invite_or_add_member(
  '<organization-id>'::uuid,
  '<founder-auth-user-id>'::uuid,
  'founder'
);
```

## Development seed

`supabase/seed.sql` creates only clearly identified development data:

- one development organization
- development roles
- permission assignments

It creates no Supabase Auth identities, production memberships, financial records, or stakeholder records. Run it only in a local or development project.

## Policy tests

The test suite in `supabase/tests/database_policies.test.sql` uses pgTAP users with founder, finance, viewer, and cross-organization roles. Start a local project and run:

```powershell
npx supabase start
npx supabase db reset
npx supabase test db
```

Tests must verify:

- organization isolation
- founder-only operations
- role permissions
- cross-organization denial
- approved transaction immutability
- audit coverage
