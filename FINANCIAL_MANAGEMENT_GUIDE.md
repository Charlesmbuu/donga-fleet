# Financial Management Guide

## Operating boundary

DongaFleet's financial workspace is an operational ledger, not a replacement
for qualified accounting or tax advice. Read `FINANCIAL_MODEL.md` before
classifying, posting, reconciling, or reporting transactions. Use the correct
currency; the system does not convert or combine currencies.

## Recording and posting

1. A finance-authorized user submits a classified transaction with its amount,
   date, payment channel, counterparty, and any relevant motorcycle/rider
   attribution.
2. A founder verifies the source record and supporting evidence, then approves
   or rejects the pending transaction.
3. Approval creates the balanced journal posting atomically. Posted records
   cannot be edited or deleted through the normal workflow.
4. Correct mistakes through the documented reversal/correction process; never
   create an undocumented balancing entry or delete historical records.

Classify operating expenses, motorcycle capital expenditure, liabilities,
capital contributions, and distributions distinctly. An approved daily rider
report is not automatically recognized as cash revenue; the actual received
channel must be recorded and posted through finance.

## Reconciliation and reports

- Compare the external statement or physical count with the posted book
  balance. A reconciliation stores the variance; it does not create an
  adjusting transaction.
- Review daily/weekly summaries, monthly profit and loss, cash flow,
  motorcycle/rider reports, outstanding balances, expense analysis, and target
  progress using posted records.
- Configure targets explicitly for the organization. No target amount or
  distribution entitlement is assumed.
- Review missing historical categorization and opening balances before relying
  on cumulative totals. Existing transactions are not automatically backfilled
  into the journal.
- Treat the distributable-profit figure as an operational estimate only; it
  omits factors such as opening retained earnings, reserves, tax, and cash
  availability.

## Access and verification

Keep finance permissions limited to authorized accounts. Founder approval is
required for posting. Do not share exports outside approved recipients. The
financial migration, pgTAP examples, and role-based workflows have not yet
been verified against a reachable database; see `FINAL_TEST_REPORT.md`.
