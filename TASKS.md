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
