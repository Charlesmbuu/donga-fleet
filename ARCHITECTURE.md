# DongaFleet Architecture

## Route structure

- `src/app/page.tsx` contains the public brand experience.
- `src/app/dashboard/layout.tsx` contains the application shell.
- `src/app/dashboard/*` contains founder workspace routes.
- `src/app/login/page.tsx` contains sign-in for existing Supabase Auth users.
- `src/app/stakeholder/page.tsx` contains the identity-linked stakeholder portal.
- `src/app/book/page.tsx` serves public booking, private access-code status lookup,
  eligible cancellation, and completed-service feedback.
- `src/app/rider/page.tsx` serves the authenticated rider's assigned-job workflow.
- `src/app/dashboard/growth/page.tsx` manages public services, customers,
  service requests, partnership enquiries, and recruitment applications.
- `src/app/dashboard/fleet/page.tsx` and `src/app/dashboard/riders/page.tsx` expose live operations.
- `src/app/dashboard/operations/page.tsx` exposes rider daily reporting and manager review.
- `src/app/dashboard/transactions/page.tsx` exposes the financial management workspace.
- `src/app/dashboard/intelligence/page.tsx` exposes permission-scoped reporting and business intelligence.
- `src/app/dashboard/sustainability/page.tsx` exposes fleet sustainability measures.

## Components

- `src/components/ui/*` contains shadcn/ui primitives.
- `src/components/app-nav.tsx` contains responsive application navigation.
- `src/components/fleet/*` and `src/components/riders/*` implement the fleet and rider workflows.
- `src/components/operations/*` implements shift reporting, evidence, reconciliation, and operational review.
- `src/components/finance/*` implements pending transactions, founder posting, remittances, reconciliations, reports, targets, and milestones.
- `src/components/stakeholders/*` implements stakeholder administration,
  approval proposals, private agreement access, ownership views, and posted
  transaction statements.
- `src/components/growth/*` implements public intake and the internal customer
  and growth workflows.
- `src/components/growth/public-mobility-portal.tsx` implements public listed
  mobility bookings without publishing customer contact information.
- `src/components/growth/mobility-dispatch-workspace.tsx` dispatches requests to
  eligible riders and records only confirmed receipts as pending revenue.
- `src/components/riders/rider-mobility-workspace.tsx` reads and updates only
  jobs assigned to the current rider account through narrow RPCs.
- `src/components/intelligence/*` implements deterministic management
  questions, alert summaries, financial target comparisons, and explicit
  scenario calculators.
- `src/components/sustainability/*` implements permission-gated powertrain,
  energy, emissions-factor, downtime, and initiative workflows.
- `src/components/workspace/*` contains organization-aware access gating, sign-in, and shared form controls.
- `src/components/dashboard-chart.tsx` is a client component for Recharts visualization.
- `src/components/pwa-register.tsx` registers the PWA service worker in production.

## Libraries

- `src/lib/supabase/client.ts` provides a guarded browser client and returns `null` when environment variables are absent.
- `src/lib/supabase/use-workspace.ts` resolves the signed-in user's active organization and permission catalog.
- `WorkspaceGate` exposes the first-founder action only after login; the
  `bootstrap_dongafleet_organization` RPC still requires a private,
  project-owner-authorized Auth UUID.
- `src/lib/fleet/types.ts` contains the operational record types and strict database response helpers.
- `src/lib/validations/founder.ts` contains initial Zod founder profile validation.
- `src/lib/validations/fleet.ts` validates fleet, rider, attendance, and incident form input.
- `src/lib/validations/stakeholder.ts` and `growth.ts` validate stakeholder
  proposals, public intake, and service listings.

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

  ## Stakeholders and governance
  - Migration `202612240001_stakeholder_governance_portal.sql` adds stakeholder
    relationship roles, configurable agreement terms and immutable version
    history, founder-reviewed governance requests, account linking, and a
    stakeholder-specific financial statement.
  - Stakeholders and agreements are no longer visible to every organization
    member by default. RLS exposes only authorized managers/founders or the
    identity-linked stakeholder. Legal ownership writes and agreement changes
    are applied through the founder review function.
  - `/stakeholder` uses the caller's linked identity; motorcycle details are
    exposed through a narrow owner-filtered view. Agreement objects are private
    and only readable when attached to the stakeholder's agreement history.
  - Governance approval is not financial posting. Withdrawals, distributions,
    and expenditures still need a separately verified transaction in the
    financial engine. No equity or profit share is inferred from contributions.
  - See `STAKEHOLDER_MODEL.md` for operational rules and statements.

  ## Customer acquisition and growth
  - Migration `202612240002_customer_growth_platform.sql` adds a founder-managed
    public business profile and service catalog, private customer records,
    service requests, partnership enquiries, rider applications, and workflow
    history.
  - Public forms use validated database functions. They do not receive
    organization IDs from the browser and cannot read customer or application
    records. Public service requests require a service that is explicitly active
    and published under a published business profile.
  - Managers review requests through database-validated status transitions and
    may assign only active organization members. Public forms do not create
    accounts or send messages, accept uploaded files, or invoke third-party
    integrations.
  - See `INTEGRATIONS.md` for credential, approval, and deployment prerequisites.
    Public intake still needs a production anti-abuse layer before broad
    promotion.

## Mobility booking and dispatch

- Migration `202612280001_founder_bootstrap_and_mobility_bookings.sql` extends
  existing service requests rather than introducing a second booking source of
  truth. It stores a public reference, pickup/destination, assigned rider,
  motorcycle, completion time, and one optional linked financial transaction.
- Public callers may request only a published active motorcycle transport or
  delivery service. A random 256-bit access code is generated client-side; only
  its SHA-256 digest is stored in the private schema. The reference alone grants
  no access.
- Dispatch and rider actions are narrow security-definer RPCs. The database
  validates active organization membership, rider-account linking, active
  motorcycle assignment, caller identity, status transitions, and one active
  job per rider/motorcycle. RLS exposes assigned service requests to the linked
  rider; the RPC returns only the fields needed to perform the job.
- Completed booking revenue is submitted as pending only after an authorized
  operator confirms the amount and actual payment method. A unique source
  constraint permits at most one linked transaction; a founder must approve
  and post it before financial reports recognize it.
- Service pricing, customer account/OTP history, online payment, live maps,
  notifications, per-job rider compensation, and public anti-abuse are not
  implemented. Database and role workflows remain unverified until run against
  an authorized development project.

## Automation and business intelligence

- Migration `202612250001_automation_business_intelligence.sql` adds a
  security-invoker alert view and monthly motorcycle profitability view. Alert
  branches apply the corresponding fleet, rider, or financial permission in
  addition to underlying RLS.
- Financial summaries use posted entries; motorcycle contribution includes
  only explicitly attributed journal lines. Expense spikes compare the latest
  complete month with the average of the prior three calendar months, and
  maintenance alerts use the recorded odometer and latest scheduled/completed
  service due reading.
- `/dashboard/intelligence` reads the existing financial reports and new views
  through the authenticated Supabase client. Its supported question intents
  select deterministic calculations; no external AI service is called.
- Break-even and expansion results use visible, user-supplied assumptions.
  Page-refresh alerts are not persistent notifications or scheduled external
  delivery. See `BUSINESS_INTELLIGENCE.md` for formula definitions, privacy,
  costs, and limitations.

  ## Sustainability reporting
  - Migration `202612260001_sustainable_mobility.sql` stores powertrain and
    battery details, measured energy use, sourced emissions factors, downtime,
    and waste-reduction initiatives.
  - Energy-use inserts require fleet permission, lock the motorcycle, require a
    monotonic odometer, calculate interval distance, write odometer history, and
    update the current reading in the same transaction.
  - `motorcycle_sustainability_monthly` groups quantities by motorcycle, month,
    source, and unit. It reports per-100-km consumption and emissions only when
    an effective, user-sourced factor exists for every included measurement.
  - No emission factor is seeded. Environmental values are estimates, separate
    from ledger accounting. Route efficiency is unavailable without route data;
    no carbon-neutral claim is made. See `SUSTAINABILITY_MODEL.md`.

## Design system

Deep forest green is the primary brand color. Neutral warm surfaces support clear typography and financial/mobility UI patterns. Components use shadcn/ui CSS variables and semantic Tailwind utilities.
