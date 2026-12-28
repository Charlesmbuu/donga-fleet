# Tasks

## Database and Security Foundation

- [x] Organizations and profiles
- [x] Memberships, roles, and permissions
- [x] Stakeholders and agreements
- [x] Motorcycles and ownership
- [x] Riders and assignments
- [x] Financial transactions
- [x] Audit logs and notifications
- [x] Targets and milestones
- [x] RLS and organization isolation
- [x] Founder-only RPC functions
- [x] Secure private document storage
- [ ] Execute migrations on a configured Supabase project
- [ ] Run pgTAP role tests on a configured project

## Fleet and Rider Management

- [x] Register, edit, search, filter, and archive motorcycles and riders
- [x] Record acquisition details, ownership, compliance, servicing, and odometer history
- [x] Assign, reassign, and unassign motorcycles with preserved assignment history
- [x] Record rider agreements, documents, availability, attendance, and incidents
- [x] View rider statements from linked posted financial transactions
- [x] Enforce organization scoping, role permissions, and archival rules in PostgreSQL
- [x] Add Supabase password sign-in for existing Auth users
- [x] Add pgTAP coverage for reassignment, organization isolation, and ownership totals
- [ ] Apply the new migration and execute workflows in a configured Supabase project

## Daily Operations Engine

- [x] Add agreement-linked daily/weekly fixed and percentage remittance terms
- [x] Link rider profiles to active organization Auth members with database enforcement
- [x] Build rider shift opening, activity, collections, expenses, evidence, closing, and submission
- [x] Calculate report totals, remittance expectations, outstanding balances, and discrepancies in PostgreSQL
- [x] Add manager review, rejection/correction, approval, and approved-record immutability
- [x] Add rider daily statements, motorcycle activity summaries, and operations alerts
- [x] Add development pgTAP fixtures for complete daily and weekly workflows
- [ ] Apply migration and run pgTAP against a configured Supabase project
- [ ] Test rider and manager workflows with development Auth accounts and Storage

## Financial Management Engine

- [x] Add organization-specific accounts and balanced journal posting
- [x] Validate and submit revenue, expenses, remittances, receivables, payables, assets, loans, capital, obligations, distributions, refunds, and transfers
- [x] Require founder approval; protect posted records from direct mutation
- [x] Enforce settlement balances and unallocated-profit distribution limits
- [x] Add cash/M-Pesa/bank reconciliation snapshots with explicit variance
- [x] Add financial summaries, P&L, cash flow, motorcycle and rider reports, outstanding balances, and expense analysis
- [x] Add configurable financial target metrics and milestone history
- [x] Add known-example and authorization pgTAP assertions
- [x] Document financial formulas and limitations in FINANCIAL_MODEL.md
- [ ] Apply the migration and execute pgTAP against a configured Supabase project
- [ ] Smoke-test founder and finance workflows with development Auth users

## Stakeholder Management

- [x] Add stakeholder classifications for founders, shareholders, asset owners, capital contributors, lenders, partners, and other contractual parties
- [x] Add configurable agreement financial terms without assuming equity or default payment arrangements
- [x] Require founder approval for agreement and ownership changes, withdrawals, distributions, and major expenditure requests
- [x] Preserve agreement versions, request decisions, and audit history
- [x] Add identity-linked stakeholder portal with RLS isolation and posted-only CSV statements
- [x] Add private agreement document access scoped to the linked stakeholder
- [x] Add stakeholder model and pgTAP policy coverage
- [ ] Apply migration and execute stakeholder policy tests on configured Supabase
- [ ] Smoke-test identity linking, agreement documents, ownership, and statements

## Customer Acquisition and Business Growth

- [x] Add public business profile and explicit service publication controls
- [x] Add customer registration, service request, corporate partnership, and rider recruitment intake
- [x] Add private customer records and service history
- [x] Add request assignment, triage, completion, closure, and recruitment review workflows
- [x] Validate public requests server-side and prevent public reading of private records
- [x] Document external integration credentials, approvals, and boundaries
- [x] Add pgTAP coverage for public intake privacy and workflow transitions
- [ ] Apply migration and execute customer/growth policy tests on configured Supabase
- [ ] Configure production anti-abuse controls and confirm deliverable services before public promotion

## Automation and Business Intelligence

- [x] Add permission-scoped operational and financial alert views
- [x] Add compliance, maintenance, remittance, outstanding balance, and expense-spike conditions
- [x] Add posted motorcycle monthly contribution and negative-contribution identification
- [x] Add weekly/monthly verified summaries and actual-versus-target comparison
- [x] Add deterministic supported business questions without external model calls
- [x] Add transparent break-even, expansion, and capacity scenarios using explicit assumptions
- [x] Document data privacy, AI usage/cost, formulas, and delivery limitations
- [x] Add pgTAP calculations and authorization coverage
- [ ] Apply migration and run pgTAP against a configured Supabase project
- [ ] Run founder, finance, fleet, and rider-manager browser smoke tests
- [ ] Configure scheduled reminders and external delivery only after provider, schedules, and recipient preferences are approved

## Sustainable Mobility

- [x] Model motorcycle powertrain, battery details, energy source, consumption, and odometer distance
- [x] Add source-described effective emission factors and withhold estimates when factors are missing
- [x] Track motorcycle downtime and waste-reduction initiatives
- [x] Add per-motorcycle environmental performance and comparable consumption review
- [x] Keep environmental metrics separate from financial accounting and document limitations
- [x] Add pgTAP calculation, odometer, factor, and access tests
- [ ] Apply migration and execute pgTAP against a configured Supabase project
- [ ] Smoke-test sustainability workflows with a fleet manager account

## Production Readiness and Deployment

- [x] Add production deployment, founder, rider, stakeholder, financial, and backup/recovery guides
- [x] Record verified checks and blockers in final test and limitations reports
- [ ] Complete authentication, authorization, RLS, migrations, integrity, mobile, accessibility, performance, and error-handling review
- [ ] Run unit, integration, and end-to-end workflows against a configured Supabase project
- [ ] Configure production anti-abuse controls and complete an isolated backup/restore drill
- [ ] Finalize the test report and limitations report with actual database, workflow, and recovery evidence
- [ ] Mark production readiness only after security and live workflow checks pass

## Database Recovery and Verification

- [x] Inventory all repository migrations, dependencies, policies, functions, triggers, tests and seed data
- [x] Confirm the linked project status and remote migration history without applying changes
- [x] Document dedicated hosted development setup and production safety gates
- [ ] Create or authorize a dedicated hosted development project
- [ ] Compare and repair clean migration application in development
- [ ] Run all pgTAP suites and role-based application workflows
- [ ] Compare production schema/backup and obtain founder authorization before migration

## Founder Bootstrap and Mobility MVP

- [x] Add owner-preauthorized, exact-Auth-UUID one-time founder initialization with transactional idempotence
- [x] Replace unauthenticated first-caller claim/direct membership SQL with a signed-in bootstrap RPC and owner setup guidance
- [x] Add public published-service booking, pickup/destination, reference, secure access-code lookup, and cancellation
- [x] Add rider-only assigned-job read and accept/start/complete transitions
- [x] Add manager dispatch restricted to active rider accounts and active motorcycle assignments
- [x] Prevent concurrent active bookings for a rider or motorcycle
- [x] Add completion feedback and unique booking-to-pending-revenue linkage
- [x] Add pgTAP workflow assertions for bootstrap, customer access isolation, rider workflow, and duplicate transaction prevention
- [ ] Apply Mission 12 migration to a verified development database and run all pgTAP suites
- [ ] Verify founder, manager, rider, public-customer, feedback, and founder-approval workflows against development Auth accounts
- [ ] Configure production pricing/rates, customer account recovery/history, integration credentials, privacy notices, and public anti-abuse controls before broad customer launch
