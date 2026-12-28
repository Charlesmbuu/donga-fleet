# Decisions

## Database authorization

PostgreSQL RLS is the authoritative authorization layer. Application route and server checks are additional user experience controls and must not replace RLS.

## Founder approval

Financial approval is handled through a founder-only database RPC. Approved, posted, and void transactions are immutable.

## Financial history

Financial transactions cannot be deleted. Sensitive data mutations are written to audit logs by database triggers.

## Supabase service status

No hosted database or authentication integration is considered verified until migrations and policy tests run against an actual configured Supabase project.

## Fleet and rider history

Motorcycles and riders use soft-archive status changes; assignment, maintenance,
compliance, attendance, incident, and financial history is retained. Rider
reassignment is performed atomically in PostgreSQL. Odometer updates cannot
decrease, and overlapping legal ownership shares for a motorcycle cannot exceed
100 percent. Rider statement totals include posted transactions only.

## Daily operations and remittance

Rider remittance is never assumed to be daily, fixed, or universal. Each
expectation must come from an active signed rider agreement and an explicitly
configured daily/weekly fixed or percentage arrangement. Percentage bases are
also explicit. Without applicable signed terms, expected remittance and
outstanding balance remain unknown; a manager must acknowledge that before
approval.

PostgreSQL owns report totals, discrepancies, authorization, duplicate
prevention, lifecycle transitions, and approved-record immutability. Managers
retain human review and approval. Rejected reports may be corrected and
resubmitted; approved reports and their activity evidence references are
preserved.

## Financial posting and reporting

Financial transactions remain pending until a founder posts them. PostgreSQL
creates a balanced journal atomically, enforces settlement limits and
distribution ceilings, and prevents direct mutation of posted records.
Financial transactions are visible to finance-authorized users, rider managers,
and riders only for their own linked records.
Recognized revenue and expenses are distinct from cash collections, capital
expenditure, liabilities, capital contributions, and distributions. Cash,
M-Pesa, and bank balances remain separate; reports never combine currencies.

Reconciliation records compare a statement/count with the posted book balance
and retain variance without inventing an adjustment. Daily-operation remittances
require an explicitly selected payment channel and founder approval before
posting. Historic financial rows are not classified automatically when their
category or payment channel is unknown.

The dashboard's unallocated-profit figure is an operational estimate, not legal
or statutory approval for a distribution. It excludes opening retained
earnings, reserves, taxes, and cash-availability tests; founder review remains
required, and qualified accounting review is still necessary.

## Stakeholder governance and portal

Stakeholder categories and agreement terms are explicit records, not implied
ownership. No contribution automatically grants equity, no share is assumed
equal, and no payment frequency or percentage arrangement is defaulted.
Agreement and legal ownership changes require an approved founder request.
Governance approvals for a withdrawal, distribution, or expenditure are not
financial postings; the finance workflow remains responsible for creating and
posting the actual transaction. Portal access is linked by a founder to an
existing verified Auth user and is restricted by RLS to that stakeholder's
records.

## Public service and customer intake

The public website lists only services that an authorized manager has
explicitly marked active and published. No service is seeded or claimed as
available. Public submissions use database functions tied to the published
business profile, and private intake data is readable only by authorized
growth managers. External integrations are not enabled until approved
credentials and operational prerequisites are configured. Public intake must
receive an anti-abuse layer before broad promotion.

## Automation and management intelligence

Intelligence questions must resolve to deterministic queries over records the
current role is authorized to read. The current question interface does not call
an external AI service; it only answers supported intents and discloses the
calculation period/source. Financial summaries include posted entries only,
motorcycle contribution requires explicit journal attribution, and missing
records are not silently interpreted as zero. Break-even/expansion calculators
must label user-entered assumptions and must not present simple run-rate
scenarios as forecasts.

Live view-based alerts are not durable notifications and do not imply scheduled
or external delivery. Reminder timing must not be inferred without an explicit
shift schedule or agreement deadline. Any future model integration requires
data minimization, access checks before retrieval, a provider/privacy review,
an approved usage budget, and human control over financial, ownership, and
contractual decisions.

## Sustainable mobility

Energy use is entered as measured quantity over an odometer-verified interval;
the database owns the distance derivation and odometer advancement. Emissions
factors are explicitly configured with effective dates and source descriptions;
none are presumed. If a grouped report contains a measurement without an
applicable factor, its estimated emissions remain unavailable rather than
partially calculated. Environmental estimates never create ledger entries or
support a carbon-neutral claim. Route efficiency requires route data and is not
inferred from distance alone.

## Founder bootstrap and mobility booking

The first founder is never inferred from caller order, email match, or the first
authenticated request. A trusted Supabase project owner must preauthorize the
exact existing Auth UUID in a non-API-exposed private table. The authenticated
RPC locks and consumes that authorization while creating the organization,
founder role/permissions, and membership transactionally. A consumed
authorization cannot be reset through the app.

Public booking is limited to explicitly published motorcycle transport and
delivery services. Customer status access uses a high-entropy bearer code whose
digest alone is stored; the booking reference is not sufficient. There is no
automatic fare, customer OTP/history account, payment-provider confirmation, or
live location. Completed-service revenue requires an operator-confirmed amount
and actual payment method, remains pending, is linked at most once, and still
requires founder approval before posting.
