# DongaFleet Financial Model

## Accounting boundary

Migration `202612230001_financial_management_engine.sql` adds an organization-
scoped chart of accounts, immutable posted journal entries, reconciliation
snapshots, and reporting views. PostgreSQL `numeric(14,2)` is the source of
financial arithmetic. The browser submits decimal strings; it does not
calculate ledger balances.

Financial events are first saved as pending transactions. A founder must review
and approve each transaction. Approval creates the balanced journal entry and
changes the source transaction to `posted` in one database transaction.
Reports include only posted entries. Direct client inserts and updates are
disabled, and posted transactions and journal lines cannot be edited or
deleted. Financial records are readable by founders and permitted finance
roles; rider managers can access linked statement records, and riders can read
their own linked transactions.

Each organization and currency is reported separately. The system does not
convert or combine currencies.

## Posting rules

| Event                                   | Debit                                       | Credit                              |
| --------------------------------------- | ------------------------------------------- | ----------------------------------- |
| Rider remittance / other cash revenue   | Selected cash, M-Pesa, or bank account      | Revenue                             |
| Receivable invoice                      | Accounts receivable                         | Other revenue                       |
| Receivable collection                   | Selected cash, M-Pesa, or bank account      | Accounts receivable                 |
| Fuel, maintenance, or operating expense | Expense account                             | Selected payment account            |
| Payable bill                            | Other expense                               | Accounts payable                    |
| Payable payment                         | Accounts payable                            | Selected payment account            |
| Motorcycle acquisition                  | Fixed asset                                 | Selected payment account            |
| Loan received                           | Selected payment account                    | Loan payable                        |
| Loan repayment                          | Loan principal payable and interest expense | Selected payment account            |
| Capital contribution                    | Selected payment account                    | Capital                             |
| Stakeholder obligation                  | Other expense                               | Stakeholder payable                 |
| Stakeholder payment                     | Stakeholder payable                         | Selected payment account            |
| Profit distribution                     | Distribution equity                         | Cash account or stakeholder payable |
| Revenue refund                          | Other revenue (debit/reversal)              | Selected payment account            |
| Cash transfer                           | Destination cash account                    | Source cash account                 |

Cash, M-Pesa clearing, and bank balances are separate accounts. Asset
acquisition is capital expenditure, not an operating expense. Loan principal
and capital contributions are not recognized revenue. Internal cash transfers
are shown separately in cash flow and excluded from cash-inflow target progress.

Receivable collections, payable payments, stakeholder payments, and loan
principal repayments are limited to the matching stakeholder's posted balance
for that currency. Payments are not matched to individual invoices; outstanding
balances are aggregated by counterparty and account type.

## Report definitions

- **Recognized revenue:** posted credits less reversals to revenue accounts.
- **Operating expenses:** posted debits less credits to expense accounts.
- **Net profit:** recognized revenue minus operating expenses for the selected
  period. Capital expenditure, capital contributions, loans, and distributions
  are not part of this calculation.
- **Capital expenditure:** posted debits to the motorcycle fixed-asset account.
- **Available cash:** cash-on-hand plus bank account balances. M-Pesa is shown
  separately.
- **M-Pesa clearing:** posted balance of the M-Pesa clearing account.
- **Liquid assets:** cash, bank, and M-Pesa clearing balances combined within
  each currency.
- **Liabilities:** posted credit balances in liability accounts.
- **Distributable profit estimate:** the greater of cumulative posted revenue
  less cumulative posted expenses and posted distributions, or zero. The
  database blocks a proposed distribution above this unallocated posted profit.
  This estimate is not a legal or statutory distribution approval; it does not
  model opening retained earnings, reserves, tax, or cash availability. Founder
  review remains mandatory.
- **Cash flow:** debits and credits to cash, M-Pesa, and bank accounts.
  Internal transfers are itemized separately and excluded from external
  inflows/outflows.
- **Outstanding balances:** posted account balances for receivables, payables,
  loans, and stakeholder obligations, grouped by currency and counterparty.
- **Motorcycle profitability:** posted revenue and operating expenses carrying
  a motorcycle dimension. Unlinked costs are not allocated automatically.
- **Rider performance:** operational totals from manager-approved daily reports.
  These amounts are not ledger revenue until a finance user records the actual
  remittance channel and a founder posts the resulting transaction.

Daily, weekly, and monthly summaries use journal-entry dates. A remittance
linked to a daily report posts on that report's operation date. Reconciliation
snapshots compare the entered statement/count balance with posted book activity
through the selected date. Variance is `statement balance - book balance`; a
variance is recorded for follow-up and does not create an adjustment.

## Targets and milestones

Founders configure a target amount, currency, metric, and date range. Supported
metrics are recognized revenue, net profit, cash inflow excluding internal
transfers, and capital contributions. Target progress is derived from posted
journal entries; no production target is hardcoded. Milestone changes are
retained in a history table.

## Historical records and operational limits

The migration does not infer a category or payment channel for historical
transactions. Existing pre-ledger rows are not backfilled into journal
accounts, so reports represent postings made through this engine only. Review
and reconcile historic records before relying on cumulative figures; do not
re-enter a historic transaction without checking for duplicates.

Reconciliation is a balance snapshot, not an imported bank/M-Pesa statement or
line-by-line matching workflow. No account opening-balance workflow, invoice
matching, depreciation schedule, tax treatment, reserve policy, or statutory
financial statements are implemented. The engine is an operational ledger and
does not replace qualified accounting review.

## Known calculation example

The pgTAP fixture exercises these exact KES values:

- KES 100 cash revenue and KES 1,250 M-Pesa revenue produce KES 1,350
  recognized revenue.
- KES 50 fuel expense produces KES 50 operating expenses and KES 1,300 net
  profit.
- Available cash is KES 50; M-Pesa clearing is KES 1,250.
- A KES 1,300 distribution is allowed after founder approval; a KES 1,301
  proposal is rejected.
- A KES 10 cash-to-bank transfer does not change external cash-inflow target
  progress, which remains KES 1,350.

These are test fixtures, not production balances. Run the database suite before
claiming the migration or calculations have been verified against PostgreSQL.
