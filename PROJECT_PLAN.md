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

## Next

- Configure an actual Supabase project
- Apply all migrations and development seed
- Test authorization with multiple roles
- Verify sign-in, fleet, rider, and daily-operation workflows against the configured project
