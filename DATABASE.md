# DongaFleet Database

## Data model

The central PostgreSQL schema uses UUID primary keys and organization-scoped foreign keys for:

- organizations and user profiles
- organization memberships, roles, and permissions
- stakeholders and agreements
- motorcycles and ownership records
- riders, assignments, agreements, documents, attendance, and incidents
- odometer, maintenance, insurance, and licensing records
- financial transactions
- chart of accounts, journal entries and lines, reconciliation snapshots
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
- recording motorcycle legal ownership

Financial transaction deletion is prohibited at the database layer. Approved, posted, and void records are immutable. Audit triggers preserve insert, update, and delete history for sensitive tables.

## Secure documents

Documents are stored in the private `organization-documents` Storage bucket. Organization-scoped Storage object policies require membership or permissions for access. Document paths should begin with the organization UUID:

`<organization-id>/<document-name>`

Do not make the bucket public.

## Fleet and rider operations

Apply `supabase/migrations/202612210001_fleet_rider_management.sql` after the
existing migrations. It adds:

- Motorcycle acquisition metadata and a current odometer summary.
- Acquisition cost is operational asset metadata; record the actual purchase
  transaction separately in the financial ledger.
- Append-only odometer readings, maintenance history, and insurance/licensing
  records.
- Maintenance costs retain an explicit currency; acquisition cost remains asset
  metadata and is not treated as a posted financial transaction.
- Rider agreement, private document metadata, attendance, and incident tables.
- A rider link on financial transactions so statements reflect actual recorded
  transactions; posted totals are calculated from posted rows only.
- Composite organization-scoped foreign keys to prevent cross-organization
  ownership and assignment links.

The `assign_motorcycle_to_rider` RPC ends conflicting active assignments and
creates the new assignment in one transaction. Assignment history is retained;
partial unique indexes prevent more than one active assignment per rider or
motorcycle. Direct client inserts and updates to assignment history are
disabled; assignment, reassignment, and unassignment must use the RPCs.
`record_motorcycle_odometer` rejects readings below the stored current value
and updates the history and motorcycle summary atomically.

Motorcycles and riders are archived through permission-checked RPCs. Archiving
an assigned motorcycle or rider closes its active assignment first. Fleet,
rider, and owner records are not hard-deleted. Maintenance, compliance,
agreements, attendance, and incident changes are audited; operational read and
write access is scoped to the user's active organization and permissions.

Rider documents are stored in the existing private bucket below
`<organization-id>/riders/<rider-id>/...`. The app only accepts PDF, JPEG, PNG,
and text files up to 20 MB, matching the bucket policy. Signed download URLs
are short-lived.

The rider statement lists transactions explicitly linked to that rider. It
does not fabricate amounts or infer earnings from mileage; only `posted`
transactions contribute to posted totals.

## Financial management engine

Apply `202612230001_financial_management_engine.sql` after the daily operations
migration. It adds organization-specific accounts, balanced immutable journal
postings, account reconciliations, a financial report permission, target
metrics/history, and daily, weekly, monthly, cash-flow, motorcycle, rider,
outstanding-balance, expense, and target-progress views.

Finance users submit classified records through `submit_financial_transaction`;
only a founder can post them through `approve_financial_transaction`. The
approval RPC creates the journal and posts its source transaction atomically.
Approved rider reports can be linked to a pending remittance record, but a
finance user must choose the actual cash, M-Pesa, or bank channel. The founder
then approves that transaction as usual. Reconciliation records preserve
statement-to-book variance without silently creating an adjustment.

The database enforces balanced postings, supported categories, currency and
decimal validation, counterparty settlement limits, and a posted-profit cap on
distributions. Journal entries and lines are append-only after posting. Finance
reports are restricted by organization membership plus founder/financial
permissions. Financial transactions are also visible to rider managers for
statements and to riders only for their own linked records; a rider's approved
operational report remains available through the rider/manager policies.

See [FINANCIAL_MODEL.md](./FINANCIAL_MODEL.md) for posting rules, report
formulas, limitations, and the known-value pgTAP example. Historical
transactions are not automatically categorized or posted; the migration
deliberately avoids guessing their channel or accounting treatment.

## Daily operations

Apply `202612220001_daily_operations_engine.sql` after the fleet and rider
migration. It defines its `set_updated_at` trigger helper as well, so it remains
valid if that helper was not installed by an earlier migration. It adds:

- Rider payment arrangements tied to an active agreement, its recorded signing
  date, and a private `signed_agreement` document. Terms can be daily or weekly,
  fixed or percentage-based, and percentage terms specify whether expenses
  reduce the collections basis. Weekly arrangements include their due weekday.
- One daily report per rider and date, with an opening motorcycle/odometer/
  fuel/condition snapshot, typed trip and service activity, cash/M-Pesa/other
  collections, categorized expenses, optional evidence, closing declarations,
  actual remittance, computed expectation, and manager review.
- Organization-scoped statement and motorcycle activity views, plus manager
  alerts for missing reports and overdue fixed remittances.

The manager links a rider only to an active organization member account.
PostgreSQL validates that relationship and remains authoritative for all
permissions. Riders open shifts through `start_daily_operation_report`, add
activity while reports are open or returned, and submit through
`submit_daily_operation_report`. Managers review through
`review_daily_operation_report`; rejection requires a reason, and approval of
a discrepancy, outstanding balance, or unknown payment expectation requires a
review note. Approved reports and their activity are immutable. Approval also
adds the closing odometer to the motorcycle reading history.

No payment expectation is inferred when a rider has no effective signed
arrangement; it remains unknown and requires manager acknowledgement. Daily
and weekly percentage calculations use recorded activity and actual reported
remittances. Missing-report alerts cover the preceding seven calendar days;
late or rejected reports remain visible for follow-up. Weekly percentage
calculations use the submitted and approved reports available for that week,
so missing-report alerts are important when reviewing a due-week total.

Daily-operation evidence uses the private
`<organization-id>/daily-operations/<report-id>/...` path. Storage policies
scope reads and uploads to the linked rider or an authorized manager. Evidence
attached to reports cannot be deleted through the general organization
document policy; unreferenced uploads can be cleaned up.

The pgTAP suite includes development fixtures for account linking, signed
agreements, daily fixed and weekly percentage arrangements, opening/activity/
closing, discrepancy detection, duplicate prevention, rejection and
resubmission, manager approval, odometer history, and approved-record
immutability. Run it in a configured local or development Supabase project
using the commands below; these fixtures are test-only and do not create
production financial records.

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
8. Bootstrap the first founder using the one-time SQL Editor procedure below. The founder-only RPC is for adding later members; it cannot add the first founder because no founder membership exists yet.
9. Never add `SUPABASE_SERVICE_ROLE_KEY` to browser code or source control.
10. Revoke and rotate any service-role key that has been exposed outside a secret manager.

### Bootstrap the first founder

The first membership is a one-time bootstrap operation. Run this only in the Supabase Dashboard **SQL Editor** as the project owner after the migrations are applied and the founder has been created in **Authentication → Users**. This direct membership insert is not for normal app use; subsequent member changes must use the founder-only RPC.

For a safe sign-in smoke test, use a dedicated development Supabase project,
not the project that holds live business records:

1. In that project's **Authentication → Users**, choose **Add user** and create
   the founder email and password. Confirm the email if the dashboard offers
   that option. The email in the bootstrap SQL below must match this Auth
   account.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in
   `.env.local` to the URL and publishable/anon key from that same project.
   Never use the service-role key in the browser or paste keys into chat.
3. Run the bootstrap SQL below in that project's SQL Editor. Its verification
   query should return exactly one row with role `Founder` and status `active`.
4. Start the app with `npm run dev`, open `http://localhost:3000/login`, and
   sign in with the Auth email and password created in step 1. Restart the dev
   server after changing `.env.local`.

The sign-in page authenticates existing Auth users; it does not create users.
The current app also has no member-administration screen yet. To test multiple
real accounts, create each Auth user in the development project's dashboard
first. Assigning organization roles directly in SQL is suitable only for a
throwaway development project and does not test the founder-only
`invite_or_add_member` RPC. That end-to-end member workflow needs a UI or a
session-authenticated RPC call.

Replace the example email, organization name, and slug. Use a unique lowercase slug. The block creates or reuses the organization, ensures a founder role and permission catalog exist, and attaches the existing Auth user as its founder. It intentionally fails if the Auth user is missing.

```sql
begin;

do $bootstrap$
declare
  v_founder_email text := lower('founder@yourdomain.com');
  v_organization_name text := 'DongaFleet';
  v_organization_slug text := 'dongafleet';
  v_user_id uuid;
  v_organization_id uuid;
  v_founder_role_id uuid;
begin
  select id into strict v_user_id
  from auth.users
  where lower(email) = v_founder_email;

  select id into v_organization_id
  from public.organizations
  where slug = v_organization_slug;

  if v_organization_id is null then
    insert into public.organizations (name, slug)
    values (v_organization_name, v_organization_slug)
    returning id into v_organization_id;
  end if;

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
  on conflict (key) do nothing;

  insert into public.roles (organization_id, key, name, is_founder)
  values (v_organization_id, 'founder', 'Founder', true)
  on conflict (organization_id, key)
  do update set name = excluded.name, is_founder = true
  returning id into v_founder_role_id;

  insert into public.role_permissions (role_id, permission_id)
  select v_founder_role_id, id
  from public.permissions
  on conflict do nothing;

  insert into public.organization_memberships
    (organization_id, user_id, role_id, status)
  values
    (v_organization_id, v_user_id, v_founder_role_id, 'active')
  on conflict (organization_id, user_id)
  do update set role_id = excluded.role_id, status = 'active', updated_at = now();
end;
$bootstrap$;

commit;
```

After it succeeds, verify the membership using the founder's Auth user UUID:

```sql
select
  o.name as organization,
  u.email,
  r.name as role,
  m.status
from public.organization_memberships m
join public.organizations o on o.id = m.organization_id
join public.roles r on r.id = m.role_id
join auth.users u on u.id = m.user_id
where lower(u.email) = lower('founder@yourdomain.com');
```

For normal member administration after this bootstrap, call the RPC from the application using the signed-in founder's Supabase session. The SQL Editor does not carry that user's `auth.uid()` and is not the normal path:

```ts
const { data, error } = await supabase.rpc("invite_or_add_member", {
  p_organization_id: organizationId,
  p_user_id: existingAuthUserId,
  p_role_key: "finance",
});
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
npx supabase init
npx supabase start
npx supabase db reset
npx supabase test db
```

`supabase init` is needed only once when neither `supabase/config.toml` nor
`supabase/config.jsonc` exists.
Docker Desktop must be running before `supabase start`; the first start downloads
the local Supabase containers and can take several minutes. These commands use a
local development database and do not apply changes to your hosted Supabase
project. `supabase db reset` deletes and rebuilds only that local database from
the repository migrations and seed file.

If the CLI cannot resolve its configured PostgREST image, `npx supabase start
--exclude postgrest` can be used for database-only migration/pgTAP testing after
the Postgres container is available. That mode has no REST API and cannot run
the browser sign-in or application workflow. Do not treat an attempted startup
as successful until `npx supabase status` reports a running database.

To try the application against this local project, get its local API URL and
anon key from `npx supabase status`, use those values for
`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in a local-only
environment, and restart `npm run dev`. The local Auth users and passwords are
separate from hosted Auth users. Create a local Auth user in the local Supabase
Studio at `http://127.0.0.1:54323`, then run the first-founder bootstrap above
in that same local Studio SQL Editor. Never put a service-role key in the
browser environment or share it.

Tests must verify:

- organization isolation
- founder-only operations
- role permissions
- cross-organization denial
- approved transaction immutability
- audit coverage
- daily opening, activity, closing, and manager review
- configured remittance calculations and discrepancy detection
- duplicate prevention and approved-report immutability

## Mission 11 migration recovery audit

### Evidence recorded

The repository has ten ordered Supabase migration files:

| Migration                                           | Purpose                                                                                                                        | Primary dependencies                |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| `202612160001_database_foundation.sql`              | Core organization, profile, role, stakeholder, motorcycle, rider, transaction, audit, notification, target and document tables | `pgcrypto`, `auth.users`            |
| `202612160002_security_policies.sql`                | RLS and organization/permission helper functions                                                                               | Foundation tables                   |
| `202612160003_functions_triggers_storage.sql`       | Audit/immutability triggers, membership and founder approval functions, private Storage                                        | Foundation and RLS                  |
| `202612210001_fleet_rider_management.sql`           | Fleet, compliance, odometer, assignment and rider workflow schema/functions                                                    | Foundation; security helpers        |
| `202612220001_daily_operations_engine.sql`          | Rider payment arrangements, daily reports, closing, review, statements and alerts                                              | Fleet/rider migration               |
| `202612230001_financial_management_engine.sql`      | Accounts, journals, reconciliations, reports and transaction RPCs                                                              | Daily operations plus foundation    |
| `202612240001_stakeholder_governance_portal.sql`    | Stakeholder agreements, ownership governance and portal views                                                                  | Foundation/fleet/finance migrations |
| `202612240002_customer_growth_platform.sql`         | Public profiles, services, customer intake and recruitment                                                                     | Foundation; permission helpers      |
| `202612250001_automation_business_intelligence.sql` | Motorcyle profitability and live operational/financial alerts                                                                  | Finance and operations migrations   |
| `202612260001_sustainable_mobility.sql`             | Powertrain, energy use, factors, downtime and initiatives                                                                      | Fleet migration                     |

Read-only CLI inspection on 2026-12-26 found that the linked project
`DongaFleet` is `ACTIVE_HEALTHY`, but its remote migration history reports zero
of the ten local migration versions. This means the hosted database cannot be
assumed to match the repository or to have been migrated through the Supabase
migration history. SQL may have been applied manually; a schema pull or dump
must be compared before any hosted change is made.

The local Supabase stack remains unavailable:

- Docker Desktop Linux-engine named pipe is unavailable.
- PostgreSQL at `127.0.0.1:54322` refuses connections.
- `npx supabase db test` and `npx supabase migration list` cannot inspect or run
  against the local stack until Docker is restored.

No SQL was applied to the linked hosted project during this audit.

### Static migration risks

- Foundation tables use `create table if not exists`. This can hide a partial
  manual deployment: later migrations may reference missing/changed columns
  even if table creation appears successful.
- Fleet and later migrations add policies and constraints rather than using
  migration guards for every object. Clean migration order is required.
- Fleet migration alters motorcycle/rider status fields and ownership state.
  The database must be checked for existing status values and archived-state
  constraints before rerunning anything.
- Daily operations migration independently creates `set_updated_at`; this is
  intentional and avoids a missing helper if earlier execution is incomplete,
  but it should be applied only on a clean or explicitly audited database.
- Financial migration drops and recreates transaction policies, drops and
  replaces the transaction type constraint, and adds unique/foreign-key
  constraints. It must not be replayed against a database containing conflicting
  data or manually extended schema.
- Stakeholder migration replaces existing stakeholder, agreement, ownership,
  transaction and journal-select policies. Existing manually created policies
  with the same names must be inventoried first.
- Growth public functions intentionally grant `anon` execution. Public
  submissions require rate limiting/CAPTCHA and privacy controls outside SQL
  before promotion.
- Storage migrations update the private bucket configuration and replace
  document/evidence delete policies. They must not be run against a production
  bucket until object paths and existing policies are compared.
- Sustainability migration adds a security-definer odometer trigger and
  emissions factors. It has no seeded factors and must not be treated as a
  carbon-neutral or life-cycle assessment.

### Dedicated hosted development project

Do not reuse the linked production project for verification. Create a separate
Supabase project, confirm it is named for development/staging, and authorize it
before any CLI link or migration command. The project must contain no real
business records.

Required application variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Optional server-only variables, never in browser code or source control:

- `SUPABASE_SERVICE_ROLE_KEY`

Do not paste or log any key value. After project creation, set the two public
variables in a local `.env.local`, link the CLI only to the development project,
apply migrations to that project, and run pgTAP tests. A dedicated development
project is not currently configured or verified by this repository.

The remote migration audit does not authorize production migration. The
development database must first pass all pgTAP suites and role workflows.
Production recovery requires a backup, schema comparison, a reviewed corrective
migration plan, and explicit founder authorization.
