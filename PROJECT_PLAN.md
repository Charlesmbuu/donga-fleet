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

## Mission 06

Implemented locally: configurable stakeholder roles and agreements, founder
approval proposals, effective-dated motorcycle ownership changes, immutable
approval/agreement history, verified account linking, a stakeholder-only
portal, private agreement access, and posted-transaction CSV statements.
PostgreSQL RLS and founder RPCs are authoritative. Database tests are authored
but remain pending execution against a working Supabase project.

## Mission 07

Implemented locally: public service listings that require explicit publication,
customer registration, service requests, partnership enquiries, rider
applications, internal customer history, service triage/assignment/closure,
recruitment and partnership status tracking, and documented integration
boundaries. Public submissions use database validation and cannot read private
records. The local database tests remain pending; public anti-abuse controls
must be configured before broad promotion.

## Mission 08

Implemented locally: permission-scoped operational/financial alerts,
motorcycle monthly profitability, weekly and monthly verified summaries,
target comparison, deterministic supported business questions, and
assumption-based break-even/expansion scenarios. No external AI service is
used. Migration and pgTAP tests are authored; database execution remains
pending. Scheduled email/SMS/push delivery and stakeholder deadlines are not
configured.

## Mission 09

Implemented locally: powertrain/battery profiles, odometer-linked fuel/energy
use, consumption reports, user-sourced emissions factors, emissions estimates,
downtime tracking, and waste-reduction initiative tracking. Missing factors
remain unestimated; no carbon-neutral claim is made. Migration and pgTAP tests
are authored; database verification remains pending.

## Mission 12 — Founder bootstrap and connected mobility MVP

Implemented locally: trusted-owner-preauthorized founder bootstrap, public
mobility booking with private status access, manager dispatch, rider-only job
execution, completion feedback, and single pending-revenue linkage. Mission 12
migration and pgTAP tests are authored. No database workflow has been executed.
Pricing, account-level customer history, provider payments, maps, notifications,
and public anti-abuse controls remain unimplemented.

## Next

- Verify the founder-reported production migration history read-only, compare
  the deployed schema and `write_audit_log()` body, and establish an authorized
  dedicated development project before applying Mission 12 migrations.
- Start or configure a local/development Supabase project and run the complete migration/pgTAP suite.
- Restore access to the Docker Desktop Linux engine or configure a reachable development Supabase project; local database tests currently fail because the Docker engine pipe and `127.0.0.1:54322` are unavailable.
- Resolve migration or RLS failures from Missions 06–08, then test founder, stakeholder, public intake, growth-management, and intelligence workflows with development accounts.
- Configure and verify a production anti-abuse layer before directing public traffic to customer intake.
- Smoke-test founder and finance accounts through transaction submission, approval, remittance posting, reconciliation, reports, targets, and milestones.
- Verify sign-in, fleet, rider, and daily-operation workflows against the same configured project.
- Continue Mission 10's auth/RLS, usability, accessibility, performance, and deployment review; do not claim production readiness until its checks and hosted database verification pass.
- Complete role-based end-to-end testing and an isolated backup/restore drill; update `FINAL_TEST_REPORT.md` with verified evidence.
- Test bootstrap, public booking, rider dispatch/completion, feedback and
  pending revenue linkage with development Auth accounts; do not authorize a
  production bootstrap or migration without explicit approval and backup.
