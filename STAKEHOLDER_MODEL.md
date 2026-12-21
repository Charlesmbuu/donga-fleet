# Stakeholder Model

## Principles

- A stakeholder may have more than one relationship role: founder, shareholder,
  motorcycle asset owner, capital contributor, lender, operational partner, or
  another contractual role.
- A contribution, loan, agreement, or motorcycle ownership record does not
  create or imply equity in the organization.
- Ownership and financial entitlements come only from recorded legal
  arrangements. Shares are never assumed equal.
- Governance approval is distinct from financial posting. An approved
  withdrawal, distribution, or expenditure request does not create a ledger
  transaction; the verified finance workflow must record and approve the actual
  transaction separately.

## Records and history

`stakeholders` identifies a person or entity and may be linked to one existing
Supabase Auth user after the founder verifies identity. The
`stakeholder_relationship_roles` table records effective-dated relationship
categories.

`stakeholder_agreements` stores dates, terms, arrangement type, optional fixed
payment details, explicit revenue/profit share basis and percentage, capital
commitment, loan principal, and interest rate. These values remain nullable
unless the signed arrangement supplies them. A new agreement or agreement
change is proposed as a `stakeholder_governance_requests` record and applied
only by the founder review function. Agreement snapshots are append-only in
`stakeholder_agreement_versions`.

Motorcycle ownership remains in the existing effective-dated
`ownership_records` table. Direct client inserts and updates are disabled.
Approved ownership proposals can add a share or end an existing share on the
day before a replacement takes effect. The database continues to enforce
non-overlapping ownership totals no greater than 100 percent.

Governance request submissions and decisions are preserved in
`stakeholder_approval_history`; requests and decisions are also audit logged.
Rejected requests require a reason. Major expenditure requests have no
hard-coded threshold: the organization must define which expenses require
approval rather than relying on an invented amount.

## Portal access

The founder links an existing authenticated user ID to a stakeholder after
identity verification. The stakeholder signs in at `/stakeholder`. Database
RLS—not client-side filtering—limits that account to its own profile, roles,
agreements, requests, ownership, and posted transactions. Asset details are
returned through a narrowly scoped view; an agreement document in the private
document bucket is readable only when its exact path is attached to that
stakeholder's agreement.

The portal's CSV statement includes posted ledger transactions only. Pending
requests, unposted transactions, other stakeholders' balances, and organization
financial reports are not included. It is not a legal entitlement calculation
or a promise of future distributions.

## Operational sequence

1. Create a stakeholder relationship and select its actual role or roles.
2. Record an agreement proposal using the signed terms and any explicit
   payment, percentage, capital, or loan values.
3. Have the founder review and approve or reject the request; rejected requests
   require a reason.
4. Record any resulting cash movement through the financial management
   workflow. Governance approval alone does not post it.
5. Create or verify the person's Supabase Auth account, verify identity, and
   link its user ID to the stakeholder record.
6. Ask the stakeholder to sign in and confirm they can see only their own
   authorized records.

The `202612240001_stakeholder_governance_portal.sql` migration and
`stakeholder_growth.test.sql` include the schema, RLS, approval, ownership, and
portal policy coverage. Execute them in a configured Supabase project before
using this workflow with real stakeholders.
