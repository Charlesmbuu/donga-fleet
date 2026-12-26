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
- The linked DongaFleet project reports zero recorded repository migration
  versions, so existing hosted schema state is uncertain and may contain manual
  SQL changes.
- No dedicated hosted development project has been verified or authorized.
- No clean migration run, hosted schema comparison or backup/restore evidence
  exists.

## Product and operational gaps

- There is no complete in-app member invitation/role-administration workflow;
  accounts and initial organization membership require controlled setup.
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
