# DongaFleet Project Plan

## Mission 01

Complete: application foundation, design system, landing page, and founder workspace shell.

## Mission 02

Complete: Supabase database schema, migrations, RLS, role permissions, audit triggers, and secure document setup.

Pending verification: local or hosted Supabase service and pgTAP policy tests must be executed in an actual project.

## Mission 03

Implemented: live fleet and rider management, validation, permission-aware
controls, fleet/rider migrations, private rider documents, and workflow tests.
Hosted migration and pgTAP execution remain pending.

## Mission 04

Implemented locally: mobile rider shift opening, activity/evidence, closing and
remittance reporting; signed-agreement payment arrangements; manager review;
discrepancy detection; immutable approved records; rider statements, motorcycle
activity, and operational alerts. Development-account pgTAP fixtures are
included. Local or hosted Supabase execution and end-to-end account testing
remain pending until a Supabase project and responsive database are available.

## Mission 05

Implemented locally: the financial management workspace, validated transaction
submission, founder-approved double-entry posting, remittance recording,
reconciliation snapshots, financial reports, configurable target metrics, and
milestone history. Migration and known-example pgTAP coverage are authored.
PostgreSQL execution and account-based smoke testing remain pending because the
local database at `127.0.0.1:54322` is not currently accepting connections.
Docker Engine responds, but the Supabase CLI cannot resolve its configured
`postgrest:v17.2` image.

## Next

- Start or configure a local/development Supabase project and run the complete migration/pgTAP suite.
- Smoke-test founder and finance accounts through transaction submission, approval, remittance posting, reconciliation, reports, targets, and milestones.
- Verify sign-in, fleet, rider, and daily-operation workflows against the same configured project.
