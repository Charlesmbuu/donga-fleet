# DongaFleet Architecture

## Route structure

- `src/app/page.tsx` contains the public brand experience.
- `src/app/dashboard/layout.tsx` contains the application shell.
- `src/app/dashboard/*` contains founder workspace routes.
- `src/app/login/page.tsx` contains sign-in for existing Supabase Auth users.
- `src/app/dashboard/fleet/page.tsx` and `src/app/dashboard/riders/page.tsx` expose live operations.
- `src/app/dashboard/operations/page.tsx` exposes rider daily reporting and manager review.
- `src/app/dashboard/transactions/page.tsx` exposes the financial management workspace.

## Components

- `src/components/ui/*` contains shadcn/ui primitives.
- `src/components/app-nav.tsx` contains responsive application navigation.
- `src/components/fleet/*` and `src/components/riders/*` implement the fleet and rider workflows.
- `src/components/operations/*` implements shift reporting, evidence, reconciliation, and operational review.
- `src/components/finance/*` implements pending transactions, founder posting, remittances, reconciliations, reports, targets, and milestones.
- `src/components/workspace/*` contains organization-aware access gating, sign-in, and shared form controls.
- `src/components/dashboard-chart.tsx` is a client component for Recharts visualization.
- `src/components/pwa-register.tsx` registers the PWA service worker in production.

## Libraries

- `src/lib/supabase/client.ts` provides a guarded browser client and returns `null` when environment variables are absent.
- `src/lib/supabase/use-workspace.ts` resolves the signed-in user's active organization and permission catalog.
- `src/lib/fleet/types.ts` contains the operational record types and strict database response helpers.
- `src/lib/validations/founder.ts` contains initial Zod founder profile validation.
- `src/lib/validations/fleet.ts` validates fleet, rider, attendance, and incident form input.

## Fleet and rider data

- Migration `202612210001_fleet_rider_management.sql` extends motorcycles with acquisition and odometer summary fields and adds compliance, maintenance, rider agreement, document, attendance, and incident records.
- `assign_motorcycle_to_rider`, `end_rider_assignment`, `record_motorcycle_odometer`, `archive_motorcycle`, and `archive_rider` are permission-checked database functions.
- Row-level security remains authoritative; UI permission checks only hide unavailable actions.
- Rider documents use the private `organization-documents` bucket under organization/rider paths.
- Fleet and rider changes use real Supabase queries. Empty results stay empty; errors are shown to the user.

## Daily operations

- Migration `202612220001_daily_operations_engine.sql` adds agreement-linked
  daily/weekly fixed or percentage payment terms and daily rider-operation
  reports, activity entries, manager review, statements, summaries, and alerts.
- Rider accounts must be linked by a manager to an active organization member.
  The database verifies membership, assignment, report ownership, and
  permissions independently of the UI.
- Riders open a shift, add collections/expenses/activity and private evidence,
  then submit closing odometer, declarations, and actual remittance. PostgreSQL
  computes totals and discrepancy values.
- Managers review submitted reports. Rejected reports can be corrected and
  resubmitted; approved reports and entries are immutable. Approval records
  odometer history.
- Payment expectations remain unknown until an applicable signed agreement
  has an explicit effective arrangement; no default remittance behavior is
  inferred.
- `rider_daily_statements`, `motorcycle_daily_activity`, and
  `daily_operations_alerts` are security-invoker views with organization-aware
  policies.

## Financial management

- Migration `202612230001_financial_management_engine.sql` adds a per-
  organization chart of accounts, append-only journal, reconciliation
  snapshots, target history, and security-invoker reporting views.
- `src/lib/validations/financial.ts` validates transaction, reconciliation,
  target, and milestone input. The UI sends exact decimal strings; PostgreSQL
  RPCs validate and calculate all financial postings.
- Financial records remain pending until founder approval. The approval RPC
  atomically posts a balanced journal and marks the transaction posted; RLS
  prevents direct client posting. Posted journal entries and lines are
  immutable.
- Reports separate recognized revenue, expenses, capital expenditure,
  liabilities, cash, M-Pesa clearing, distributions, and cash flow by currency.
  Internal transfers do not count as external cash inflows.
- Approved daily-operation remittances require an explicitly selected payment
  channel and a separate founder approval before they enter the ledger.
- Historic transactions are not backfilled because their financial category
  and payment channel cannot safely be inferred. See `FINANCIAL_MODEL.md` for
  formulas and limitations.

## Design system

Deep forest green is the primary brand color. Neutral warm surfaces support clear typography and financial/mobility UI patterns. Components use shadcn/ui CSS variables and semantic Tailwind utilities.
