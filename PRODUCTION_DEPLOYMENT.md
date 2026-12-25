# Production Deployment Guide

## Release status

DongaFleet is **not verified as production-ready**. The production build passes,
but the migrations and pgTAP suite have not run against a reachable PostgreSQL
database, and authenticated browser workflows have not been smoke-tested.
Resolve the blockers in `FINAL_TEST_REPORT.md` and `OUTSTANDING_LIMITATIONS.md`
before using real business records.

## Prerequisites

- A reviewed Supabase project and a Vercel project connected to the approved
  Git repository.
- A development or staging Supabase project for applying and validating all
  migrations before production.
- Approved operator access, verified backup/restore procedures, and an incident
  contact.
- The production domain and privacy/retention notices reviewed by the
  organization.

## Configure and validate

1. Keep production and development projects separate. Never use development
   fixtures or test Auth accounts in production.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as
   Vercel environment variables for the intended environment. These are public
   client configuration values; database RLS must protect all records.
3. Do not configure `SUPABASE_SERVICE_ROLE_KEY` in browser-visible variables.
   The application does not require a service-role key for normal client
   workflows.
4. Apply migrations in repository order using the reviewed Supabase CLI
   workflow. Test them and the pgTAP suite against staging first. Do not
   manually rerun a partially applied SQL Editor script without inspecting
   migration state and resolving the cause of the earlier failure.
5. In the development/staging project, create an Auth founder user, bootstrap
   its organization membership using the procedure in `DATABASE.md`, and verify
   sign-in and role-based workflows.
6. Confirm the production project has the required Auth and private Storage
   settings. Never make `organization-documents` public.
7. Deploy a preview build and verify sign-in, sign-out, organization access,
   fleet, rider, operations, finance, stakeholder, customer-intake, intelligence,
   and sustainability paths using role-appropriate test accounts.
8. Promote to production only after the release gate below passes. Confirm
   customer services are explicitly published and genuinely deliverable; public
   intake anti-abuse controls and privacy notices must be in place before
   promotion.

## Release gate

- `npm.cmd run check` and `git diff --check` pass on the release commit.
- All migrations apply cleanly to a fresh staging project.
- The full pgTAP suite passes, including organization isolation and role tests.
- Authenticated workflows pass with founder, finance, fleet/rider manager,
  rider, and stakeholder test accounts.
- Backups have been restored successfully to an isolated project.
- No development fixtures or sample metrics are displayed as real business
  performance.
- Monitoring, support ownership, anti-abuse, privacy, and recovery procedures
  are confirmed.

Do not treat a successful Vercel build or deployment as evidence that database
authorization, financial calculations, or business workflows have passed.

## Rollback

Do not assume a prior frontend deployment reverses a database migration.
Prefer a forward corrective migration after review. If data recovery is
necessary, follow `BACKUP_RECOVERY.md` and restore into an isolated project
first; do not overwrite production until the restored data and recovery plan
have been reviewed.
