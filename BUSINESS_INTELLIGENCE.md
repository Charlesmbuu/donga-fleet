# Business Intelligence and Automation

## Data sources and access

The management intelligence workspace is at `/dashboard/intelligence`. It
queries Supabase views using the signed-in user's session. PostgreSQL RLS and
the view's permission checks remain authoritative; the browser does not use a
service-role key. Financial questions require founder or financial-report
access. Fleet and rider alerts are limited to the corresponding management
permissions.

The interface does not send records or questions to an external AI provider.
Its question field recognizes a small set of supported intents and calculates
answers from authorized database rows. Unsupported questions are not guessed.
No language model, embedding service, or AI-specific usage charge is currently
incurred. If a hosted model is added later, it requires explicit approval,
provider and retention review, minimized/redacted context, access checks before
retrieval, a documented budget, and user-visible provenance. It must not be
allowed to approve agreements, loans, ownership changes, transfers, or
distributions.

## Deterministic calculations

- Monthly and weekly summaries use posted journal entries only. Missing rows
  mean there is no verified activity to report; they are not converted into a
  zero-profit assertion.
- Motorcycle contribution groups posted recognized revenue less operating
  expenses for journal lines explicitly linked to that motorcycle and period.
  Unattributed records are excluded rather than allocated.
- Rider remittance alerts use configured rider payment arrangements and the
  operational report engine. No amount is inferred when signed terms or an
  eligible report is missing.
- Compliance reminders use active insurance/license records expiring within
  30 days or already expired.
- Maintenance reminders use the latest completed/scheduled maintenance record
  with a next-service odometer. An alert appears within 500 km of that
  odometer, based on the recorded motorcycle odometer.
- Outstanding balance alerts are ledger balances, not necessarily overdue:
  no due date is displayed or inferred by this module.
- Unusual expense alerts compare the latest complete calendar month's posted
  category spend against the average of the preceding three calendar months.
  The alert threshold is a greater-than-50% increase, and only categories with
  a non-zero baseline qualify.
- Expansion scenarios use the simple average monthly operating contribution of
  motorcycles with attributed postings in the latest complete month. Any
  entered per-motorcycle incremental cost and target are labeled assumptions.
  Required capacity is shown only when a positive per-motorcycle contribution
  remains after the entered incremental cost. The result is not a forecast and
  excludes acquisition cost, ramp-up, financing, tax, and utilization.
- Break-even revenue is user-entered fixed monthly costs divided by a
  user-entered contribution margin. Fixed/variable cost classifications are
  not inferred from financial account names.

## Automation and delivery limitations

Alert conditions are recalculated from database views when the workspace is
loaded or refreshed. Existing operational views include missing-report and
overdue-remittance conditions; this migration adds discrepancy, compliance,
maintenance, balance, and expense-spike alerts. These are not persistent
notification records and do not send email, SMS, push, or WhatsApp messages.

Scheduled opening/closing reminders, weekly/monthly digest delivery, and
stakeholder reporting schedules still require shift schedules, explicit
stakeholder deadlines, recipient preferences, a verified scheduler, and an
approved delivery provider. Do not treat page-refresh alerts as a substitute
for those delivery channels.

## Verification

Migration `202612250001_automation_business_intelligence.sql` adds the
permission-scoped alert view and monthly motorcycle profitability view.
`supabase/tests/business_intelligence.test.sql` covers attributed calculations,
maintenance/compliance alerts, and role isolation. Apply migrations and run
the database tests against a configured Supabase project before relying on
these calculations operationally.
