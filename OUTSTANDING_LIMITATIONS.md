# Outstanding Limitations

## Release blockers

- Local Supabase cannot start because the Docker Desktop Linux-engine pipe is
  unavailable; PostgreSQL at `127.0.0.1:54322` refuses connections.
- Migrations and pgTAP tests have not been run against a reachable database.
- No founder, finance, fleet/rider manager, rider, or stakeholder browser
  workflow has been smoke-tested against the live database.
- Backup policy and an isolated restore drill are not verified.
- Public intake requires approved anti-abuse protections and privacy notices
  before broad promotion.
- The founder subsequently reported that all ten original migration versions
  now match production history. That update was not independently verified, and
  no hosted schema comparison has been completed.
- The Mission 12 migration has not been applied to a dedicated development
  project. Its clean replay and pgTAP suite remain unverified.
- The final production build attempt did not complete: Next.js hit an `EPERM`
  unlink failure on the OneDrive-managed `.next/server/app/book` directory
  before compilation. ESLint and TypeScript passed separately.
- No dedicated hosted development project has been verified or authorized.
- No clean migration run, hosted schema comparison or backup/restore evidence
  exists.

## Product and operational gaps

- There is no complete in-app member invitation/role-administration workflow;
  accounts and initial organization membership require controlled setup.
- The one-time founder bootstrap has not been run against a database. A trusted
  project owner must verify the exact Auth UUID, project, existing organization,
  and authorization before the app can initialize founder access.
- The public booking/rider dispatch workflow is implemented in source but has
  not been executed against Supabase. Customer account/OTP recovery and
  cross-booking history are not implemented; customers must retain each
  booking's access code.
- Service pricing, automatic fare estimates, M-Pesa/provider payment
  confirmation, live maps/GPS, notifications, and per-job rider compensation
  are not implemented.
- Password recovery and invitation delivery are not implemented.
- Scheduled email, SMS, push, and stakeholder reminder delivery are not
  implemented.
- M-Pesa Daraja, SMS/WhatsApp, maps/routes, and corporate systems are not
  integrated. See `INTEGRATIONS.md`.
- Financial reporting does not backfill uncategorized historical transactions,
  model opening balances, taxes, reserves, invoice-level matching, or replace a
  qualified accountant's review.
- Intelligence questions are deterministic and supported-intent only; no
  hosted LLM or external AI service is configured.
- Sustainability values depend on operator-entered measurements and
  user-sourced factors. Route efficiency, lifecycle assessments, and battery
  telemetry are unavailable.
- Stakeholder portal statements are posted-transaction exports, not legal
  entitlement calculations.

## Readiness rule

These are not waived by a successful build or deployment. Update this list only
when the corresponding behavior is implemented and verified with recorded
evidence. Production readiness must remain unclaimed until all release
blockers are resolved.
