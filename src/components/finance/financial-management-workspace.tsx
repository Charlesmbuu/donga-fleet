"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import {
  FormField,
  FormSection,
  SelectInput,
  TextArea,
  TextInput,
} from "@/components/workspace/form-fields";
import type { WorkspaceAccess } from "@/lib/supabase/use-workspace";
import {
  formatDate,
  formatMoney,
  messageFromError,
  readRows,
} from "@/lib/fleet/types";
import {
  financialMilestoneSchema,
  financialReconciliationSchema,
  financialTargetSchema,
  financialTransactionSchema,
} from "@/lib/validations/financial";

type Summary = {
  currency: string;
  recognized_revenue: string;
  operating_expenses: string;
  net_profit: string;
  available_cash: string;
  mpesa_clearing_balance: string;
  liquid_assets: string;
  accounts_receivable: string;
  liabilities: string;
  distributions: string;
  distributable_profit: string;
};

type Transaction = {
  id: string;
  type: string;
  financial_kind: string | null;
  amount: string | number;
  currency: string;
  status: string;
  occurred_at: string;
  description: string | null;
  payment_method: string | null;
  reference_number: string | null;
  source_daily_report_id: string | null;
};

type Reconciliation = {
  id: string;
  account_id: string;
  as_of_date: string;
  currency: string;
  statement_balance: string | number;
  book_balance: string | number;
  variance: string | number;
  status: string;
  reference_number: string | null;
  notes: string | null;
};

type PeriodSummary = {
  period_start: string;
  currency: string;
  recognized_revenue: string | number;
  operating_expenses: string | number;
  capital_expenditure: string | number;
  net_profit: string | number;
};

type CashFlow = {
  entry_date: string;
  currency: string;
  cash_inflows: string | number;
  cash_outflows: string | number;
  transfers_in: string | number;
  transfers_out: string | number;
};

type MotorcycleProfit = {
  motorcycle_id: string;
  registration_number: string;
  currency: string;
  recognized_revenue: string | number;
  operating_expenses: string | number;
  net_operating_profit: string | number;
};

type RiderPerformance = {
  rider_id: string;
  rider_name: string;
  report_date: string;
  currency: string;
  total_collections: string | number;
  total_expenses: string | number;
  expected_remittance: string | number | null;
  actual_remittance: string | number | null;
  outstanding_balance: string | number | null;
  discrepancy_amount: string | number | null;
  distance_km: number;
};

type OutstandingBalance = {
  balance_type: string;
  stakeholder_name: string | null;
  rider_name: string | null;
  currency: string;
  outstanding_amount: string | number;
};

type ExpenseAnalysis = {
  month_start: string;
  currency: string;
  account_name: string;
  amount: string | number;
};

type TargetProgress = {
  target_id: string;
  name: string;
  metric: string;
  target_amount: string | number;
  currency: string;
  period_start: string;
  period_end: string;
  current_amount: string | number;
  progress_percent: string | number | null;
};

type Milestone = {
  id: string;
  target_id: string;
  name: string;
  amount: string | number;
  due_date: string | null;
  status: string;
  achieved_at: string | null;
};

type MilestoneHistory = {
  id: string;
  milestone_id: string;
  action: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown>;
  created_at: string;
};

type Account = {
  id: string;
  account_code: string;
  account_name: string;
};

type Rider = { id: string; full_name: string; status: string };
type Motorcycle = {
  id: string;
  registration_number: string;
  status: string;
};
type Stakeholder = { id: string; name: string; status: string };
type ApprovedReport = {
  id: string;
  rider_id: string;
  motorcycle_id: string;
  report_date: string;
  currency: string;
  actual_remittance: string | number | null;
};

type FinancialData = {
  summaries: Summary[];
  transactions: Transaction[];
  recordedReportIds: string[];
  reconciliations: Reconciliation[];
  daily: PeriodSummary[];
  weekly: PeriodSummary[];
  monthly: PeriodSummary[];
  cashFlow: CashFlow[];
  motorcycleProfit: MotorcycleProfit[];
  riderPerformance: RiderPerformance[];
  outstanding: OutstandingBalance[];
  expenses: ExpenseAnalysis[];
  targets: TargetProgress[];
  milestones: Milestone[];
  milestoneHistory: MilestoneHistory[];
  accounts: Account[];
  riders: Rider[];
  motorcycles: Motorcycle[];
  stakeholders: Stakeholder[];
  approvedReports: ApprovedReport[];
};

const emptyData: FinancialData = {
  summaries: [],
  transactions: [],
  recordedReportIds: [],
  reconciliations: [],
  daily: [],
  weekly: [],
  monthly: [],
  cashFlow: [],
  motorcycleProfit: [],
  riderPerformance: [],
  outstanding: [],
  expenses: [],
  targets: [],
  milestones: [],
  milestoneHistory: [],
  accounts: [],
  riders: [],
  motorcycles: [],
  stakeholders: [],
  approvedReports: [],
};

const financialKinds = [
  ["rider_remittance", "Rider remittance revenue"],
  ["other_revenue", "Other recognized revenue"],
  ["receivable_invoice", "Accounts receivable invoice"],
  ["receivable_collection", "Collect receivable"],
  ["fuel", "Fuel expense"],
  ["maintenance", "Maintenance expense"],
  ["operating_expense", "Other operating expense"],
  ["payable_bill", "Accounts payable bill"],
  ["payable_payment", "Pay accounts payable"],
  ["asset_acquisition", "Motorcycle acquisition"],
  ["loan_received", "Loan received"],
  ["loan_repayment", "Loan repayment"],
  ["capital_contribution", "Capital contribution"],
  ["stakeholder_obligation", "Stakeholder obligation"],
  ["stakeholder_payment", "Pay stakeholder obligation"],
  ["distribution", "Profit distribution"],
  ["refund", "Revenue refund"],
  ["cash_transfer", "Transfer between cash accounts"],
] as const;

const kindLabels = new Map<string, string>(financialKinds);
const paymentLabels: Record<string, string> = {
  cash: "Cash",
  mpesa: "M-Pesa",
  bank: "Bank",
  accounts_receivable: "Accounts receivable",
  accounts_payable: "Accounts payable",
  stakeholder_obligation: "Stakeholder obligation",
};
const accountLabels: Record<string, string> = {
  "1000": "Cash on hand",
  "1010": "M-Pesa clearing",
  "1020": "Bank account",
};
const metricLabels: Record<string, string> = {
  recognized_revenue: "Recognized revenue",
  net_profit: "Net profit",
  cash_inflow: "Cash inflow",
  capital_contributions: "Capital contributions",
};
const reportTabs = ["daily", "weekly", "monthly"] as const;

function formText(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function isError(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
}

function money(value: string | number | null, currency: string) {
  return formatMoney(value === null ? null : Number(value), currency);
}

function localDateTime() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function localDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

export function FinancialManagementWorkspace({
  access,
}: {
  access: WorkspaceAccess;
}) {
  const { client, organization } = access;
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [section, setSection] = useState<
    "overview" | "transactions" | "reconciliation" | "reports" | "targets"
  >("overview");
  const [reportPeriod, setReportPeriod] =
    useState<(typeof reportTabs)[number]>("monthly");
  const [financialKind, setFinancialKind] = useState("other_revenue");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [remittanceMethods, setRemittanceMethods] = useState<
    Record<string, string>
  >({});
  const canCreate = organization.permissions.includes("create_transactions");
  const canReconcile = organization.permissions.includes("modify_transactions");
  const canManageTargets = organization.isFounder;

  const load = useCallback(async () => {
    const orgId = organization.id;
    const results = await Promise.all([
      client
        .from("financial_dashboard_summary")
        .select("*")
        .eq("organization_id", orgId),
      client
        .from("financial_transactions")
        .select(
          "id, type, financial_kind, amount, currency, status, occurred_at, description, payment_method, reference_number, source_daily_report_id",
        )
        .eq("organization_id", orgId)
        .order("occurred_at", { ascending: false })
        .limit(50),
      client
        .from("financial_transactions")
        .select("source_daily_report_id")
        .eq("organization_id", orgId)
        .not("source_daily_report_id", "is", null),
      client
        .from("financial_reconciliations")
        .select("*")
        .eq("organization_id", orgId)
        .order("as_of_date", { ascending: false })
        .limit(30),
      client
        .from("financial_daily_summary")
        .select("*")
        .eq("organization_id", orgId)
        .order("period_start", { ascending: false })
        .limit(14),
      client
        .from("financial_weekly_summary")
        .select("*")
        .eq("organization_id", orgId)
        .order("period_start", { ascending: false })
        .limit(12),
      client
        .from("financial_monthly_profit_loss")
        .select("*")
        .eq("organization_id", orgId)
        .order("period_start", { ascending: false })
        .limit(12),
      client
        .from("financial_cash_flow")
        .select("*")
        .eq("organization_id", orgId)
        .order("entry_date", { ascending: false })
        .limit(30),
      client
        .from("financial_motorcycle_profitability")
        .select("*")
        .eq("organization_id", orgId)
        .order("registration_number"),
      client
        .from("financial_rider_performance")
        .select("*")
        .eq("organization_id", orgId)
        .order("report_date", { ascending: false })
        .limit(30),
      client
        .from("financial_outstanding_balances")
        .select("*")
        .eq("organization_id", orgId)
        .order("balance_type"),
      client
        .from("financial_expense_analysis")
        .select("*")
        .eq("organization_id", orgId)
        .order("month_start", { ascending: false })
        .limit(30),
      client
        .from("financial_target_progress")
        .select("*")
        .eq("organization_id", orgId)
        .order("period_end", { ascending: false }),
      client
        .from("financial_milestones")
        .select("id, target_id, name, amount, due_date, status, achieved_at")
        .eq("organization_id", orgId)
        .order("due_date"),
      client
        .from("financial_milestone_history")
        .select("id, milestone_id, action, old_data, new_data, created_at")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(40),
      client
        .from("financial_accounts")
        .select("id, account_code, account_name")
        .eq("organization_id", orgId)
        .order("account_code"),
      client
        .from("riders")
        .select("id, full_name, status")
        .eq("organization_id", orgId)
        .neq("status", "archived")
        .order("full_name"),
      client
        .from("motorcycles")
        .select("id, registration_number, status")
        .eq("organization_id", orgId)
        .neq("status", "archived")
        .order("registration_number"),
      client
        .from("stakeholders")
        .select("id, name, status")
        .eq("organization_id", orgId)
        .eq("status", "active")
        .order("name"),
      client
        .from("daily_operation_reports")
        .select(
          "id, rider_id, motorcycle_id, report_date, currency, actual_remittance",
        )
        .eq("organization_id", orgId)
        .eq("status", "approved")
        .gt("actual_remittance", 0)
        .order("report_date", { ascending: false })
        .limit(60),
    ]);

    const [
      summaries,
      transactions,
      recordedReports,
      reconciliations,
      daily,
      weekly,
      monthly,
      cashFlow,
      motorcycleProfit,
      riderPerformance,
      outstanding,
      expenses,
      targets,
      milestones,
      milestoneHistory,
      accounts,
      riders,
      motorcycles,
      stakeholders,
      approvedReports,
    ] = results;

    setData({
      summaries: readRows<Summary>(summaries),
      transactions: readRows<Transaction>(transactions),
      recordedReportIds: readRows<{ source_daily_report_id: string | null }>(
        recordedReports,
      )
        .map((row) => row.source_daily_report_id)
        .filter((id): id is string => Boolean(id)),
      reconciliations: readRows<Reconciliation>(reconciliations),
      daily: readRows<PeriodSummary>(daily),
      weekly: readRows<PeriodSummary>(weekly),
      monthly: readRows<PeriodSummary>(monthly),
      cashFlow: readRows<CashFlow>(cashFlow),
      motorcycleProfit: readRows<MotorcycleProfit>(motorcycleProfit),
      riderPerformance: readRows<RiderPerformance>(riderPerformance),
      outstanding: readRows<OutstandingBalance>(outstanding),
      expenses: readRows<ExpenseAnalysis>(expenses),
      targets: readRows<TargetProgress>(targets),
      milestones: readRows<Milestone>(milestones),
      milestoneHistory: readRows<MilestoneHistory>(milestoneHistory),
      accounts: readRows<Account>(accounts),
      riders: readRows<Rider>(riders),
      motorcycles: readRows<Motorcycle>(motorcycles),
      stakeholders: readRows<Stakeholder>(stakeholders),
      approvedReports: readRows<ApprovedReport>(approvedReports),
    });
  }, [client, organization.id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setData(emptyData);
    load()
      .then(() => {
        if (active) setError(null);
      })
      .catch((loadError: unknown) => {
        if (active) setError(messageFromError(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load]);

  const unrecordedReports = useMemo(() => {
    const recorded = new Set(data.recordedReportIds);
    return data.approvedReports.filter((report) => !recorded.has(report.id));
  }, [data.approvedReports, data.recordedReportIds]);

  const pendingTransactions = data.transactions.filter((transaction) =>
    ["draft", "pending"].includes(transaction.status),
  );
  const periodRows =
    reportPeriod === "daily"
      ? data.daily
      : reportPeriod === "weekly"
        ? data.weekly
        : data.monthly;

  async function mutate(work: () => Promise<void>, successMessage: string) {
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      await load();
      setNotice(successMessage);
    } catch (mutationError) {
      setError(messageFromError(mutationError));
    } finally {
      setPending(false);
    }
  }

  async function submitTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const parsed = financialTransactionSchema.safeParse({
      financialKind: formText(form, "financialKind"),
      amount: formText(form, "amount"),
      currency: formText(form, "currency").toUpperCase(),
      paymentMethod: formText(form, "paymentMethod"),
      transferToMethod: formText(form, "transferToMethod"),
      description: formText(form, "description"),
      occurredAt: formText(form, "occurredAt"),
      stakeholderId: formText(form, "stakeholderId"),
      riderId: formText(form, "riderId"),
      motorcycleId: formText(form, "motorcycleId"),
      dueDate: formText(form, "dueDate"),
      referenceNumber: formText(form, "referenceNumber"),
      principalAmount: formText(form, "principalAmount"),
      interestAmount: formText(form, "interestAmount"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the transaction details.",
      );
      return;
    }
    await mutate(async () => {
      const { error: rpcError } = await client.rpc(
        "submit_financial_transaction",
        {
          p_organization_id: organization.id,
          p_financial_kind: parsed.data.financialKind,
          p_amount: parsed.data.amount,
          p_currency: parsed.data.currency,
          p_payment_method: parsed.data.paymentMethod,
          p_description: parsed.data.description,
          p_occurred_at: new Date(parsed.data.occurredAt).toISOString(),
          p_stakeholder_id: parsed.data.stakeholderId || null,
          p_rider_id: parsed.data.riderId || null,
          p_motorcycle_id: parsed.data.motorcycleId || null,
          p_due_date: parsed.data.dueDate || null,
          p_reference_number: parsed.data.referenceNumber || null,
          p_principal_amount: parsed.data.principalAmount || null,
          p_interest_amount: parsed.data.interestAmount || null,
          p_transfer_to_method: parsed.data.transferToMethod || null,
        },
      );
      if (rpcError) throw new Error(rpcError.message);
      formElement.reset();
      setFinancialKind("other_revenue");
      setPaymentMethod("cash");
    }, "Financial transaction submitted for founder approval.");
  }

  async function approveTransaction(transaction: Transaction) {
    if (
      !window.confirm(
        `Post ${kindLabels.get(transaction.financial_kind ?? "") ?? "this transaction"} for ${money(transaction.amount, transaction.currency)}? Posted entries become immutable.`,
      )
    ) {
      return;
    }
    await mutate(async () => {
      const { error: rpcError } = await client.rpc(
        "approve_financial_transaction",
        { p_transaction_id: transaction.id },
      );
      if (rpcError) throw new Error(rpcError.message);
    }, "Transaction approved and posted to the financial ledger.");
  }

  async function recordRemittance(report: ApprovedReport) {
    const method = remittanceMethods[report.id];
    if (!method) {
      setError("Choose how this remittance was received.");
      return;
    }
    await mutate(async () => {
      const { error: rpcError } = await client.rpc(
        "record_approved_daily_remittance",
        {
          p_organization_id: organization.id,
          p_report_id: report.id,
          p_payment_method: method,
        },
      );
      if (rpcError) throw new Error(rpcError.message);
    }, "Approved remittance added to the founder approval queue.");
  }

  async function reconcile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const parsed = financialReconciliationSchema.safeParse({
      accountCode: formText(form, "accountCode"),
      asOfDate: formText(form, "asOfDate"),
      currency: formText(form, "reconciliationCurrency").toUpperCase(),
      statementBalance: formText(form, "statementBalance"),
      referenceNumber: formText(form, "reconciliationReference"),
      notes: formText(form, "reconciliationNotes"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the reconciliation details.",
      );
      return;
    }
    await mutate(async () => {
      const { error: rpcError } = await client.rpc(
        "create_financial_reconciliation",
        {
          p_organization_id: organization.id,
          p_account_code: parsed.data.accountCode,
          p_as_of_date: parsed.data.asOfDate,
          p_currency: parsed.data.currency,
          p_statement_balance: parsed.data.statementBalance,
          p_reference_number: parsed.data.referenceNumber || null,
          p_notes: parsed.data.notes || null,
        },
      );
      if (rpcError) throw new Error(rpcError.message);
      formElement.reset();
    }, "Reconciliation snapshot saved.");
  }

  async function createTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const parsed = financialTargetSchema.safeParse({
      name: formText(form, "targetName"),
      metric: formText(form, "targetMetric"),
      targetAmount: formText(form, "targetAmount"),
      currency: formText(form, "targetCurrency").toUpperCase(),
      periodStart: formText(form, "targetPeriodStart"),
      periodEnd: formText(form, "targetPeriodEnd"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the target details.");
      return;
    }
    if (parsed.data.periodEnd < parsed.data.periodStart) {
      setError("Target period end must be on or after the start date.");
      return;
    }
    await mutate(async () => {
      const result = await client.from("financial_targets").insert({
        organization_id: organization.id,
        name: parsed.data.name,
        metric: parsed.data.metric,
        target_amount: parsed.data.targetAmount,
        currency: parsed.data.currency,
        period_start: parsed.data.periodStart,
        period_end: parsed.data.periodEnd,
        status: "active",
      });
      isError(result);
      formElement.reset();
    }, "Financial target created.");
  }

  async function createMilestone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const parsed = financialMilestoneSchema.safeParse({
      targetId: formText(form, "milestoneTarget"),
      name: formText(form, "milestoneName"),
      amount: formText(form, "milestoneAmount"),
      dueDate: formText(form, "milestoneDueDate"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the milestone details.",
      );
      return;
    }
    await mutate(async () => {
      const result = await client.from("financial_milestones").insert({
        organization_id: organization.id,
        target_id: parsed.data.targetId,
        name: parsed.data.name,
        amount: parsed.data.amount,
        due_date: parsed.data.dueDate || null,
      });
      isError(result);
      formElement.reset();
    }, "Milestone recorded.");
  }

  async function setMilestoneStatus(milestone: Milestone, status: string) {
    const message =
      status === "achieved"
        ? `Mark milestone "${milestone.name}" achieved?`
        : `Update "${milestone.name}" to ${status}?`;
    if (!window.confirm(message)) return;
    await mutate(async () => {
      const result = await client
        .from("financial_milestones")
        .update({
          status,
          achieved_at: status === "achieved" ? new Date().toISOString() : null,
        })
        .eq("id", milestone.id)
        .eq("organization_id", organization.id);
      isError(result);
    }, "Milestone history updated.");
  }

  const methodsForKind = getPaymentMethods(financialKind);
  const needsStakeholder =
    [
      "receivable_invoice",
      "receivable_collection",
      "payable_bill",
      "payable_payment",
      "loan_received",
      "loan_repayment",
      "capital_contribution",
      "stakeholder_obligation",
      "stakeholder_payment",
      "distribution",
    ].includes(financialKind) ||
    [
      "accounts_receivable",
      "accounts_payable",
      "stakeholder_obligation",
    ].includes(paymentMethod);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <nav className="flex flex-wrap gap-2" aria-label="Financial sections">
        {(
          [
            ["overview", "Overview"],
            ["transactions", "Transactions"],
            ["reconciliation", "Reconciliation"],
            ["reports", "Reports"],
            ["targets", "Targets & milestones"],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            variant={section === key ? "default" : "outline"}
            size="sm"
            onClick={() => setSection(key)}
          >
            {label}
          </Button>
        ))}
      </nav>

      {error && (
        <p
          className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-900"
          role="status"
        >
          {notice}
        </p>
      )}
      {loading ? (
        <p className="text-muted-foreground py-8 text-sm" role="status">
          Loading verified financial records…
        </p>
      ) : (
        <>
          {section === "overview" && (
            <OverviewSection
              summaries={data.summaries}
              transactions={data.transactions}
            />
          )}
          {section === "transactions" && (
            <div className="space-y-5">
              {canCreate && (
                <FormSection
                  title="Record a financial event"
                  description="Entries remain pending until founder approval. The ledger, reports, and balances include posted records only."
                >
                  <form
                    className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                    onSubmit={submitTransaction}
                  >
                    <FormField label="Transaction category">
                      <SelectInput
                        name="financialKind"
                        value={financialKind}
                        onChange={(event) => {
                          const nextKind = event.target.value;
                          setFinancialKind(nextKind);
                          setPaymentMethod(defaultPaymentMethod(nextKind));
                        }}
                        required
                      >
                        {financialKinds.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    <FormField label="Amount">
                      <TextInput name="amount" inputMode="decimal" required />
                    </FormField>
                    <FormField label="Currency">
                      <TextInput
                        name="currency"
                        defaultValue="KES"
                        maxLength={3}
                        required
                      />
                    </FormField>
                    <FormField label="Payment or balance account">
                      <SelectInput
                        name="paymentMethod"
                        value={paymentMethod}
                        onChange={(event) =>
                          setPaymentMethod(event.target.value)
                        }
                        required
                      >
                        {methodsForKind.map((method) => (
                          <option key={method} value={method}>
                            {paymentLabels[method]}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    {financialKind === "cash_transfer" && (
                      <FormField label="Transfer to">
                        <SelectInput
                          name="transferToMethod"
                          defaultValue=""
                          required
                        >
                          <option value="">Select destination account</option>
                          {(["cash", "mpesa", "bank"] as const)
                            .filter((method) => method !== paymentMethod)
                            .map((method) => (
                              <option key={method} value={method}>
                                {paymentLabels[method]}
                              </option>
                            ))}
                        </SelectInput>
                      </FormField>
                    )}
                    {needsStakeholder && (
                      <FormField label="Stakeholder or counterparty">
                        <SelectInput name="stakeholderId" defaultValue="">
                          <option value="">Select stakeholder</option>
                          {data.stakeholders.map((stakeholder) => (
                            <option key={stakeholder.id} value={stakeholder.id}>
                              {stakeholder.name}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>
                    )}
                    {financialKind === "rider_remittance" && (
                      <FormField label="Rider">
                        <SelectInput name="riderId" defaultValue="" required>
                          <option value="">Select rider</option>
                          {data.riders.map((rider) => (
                            <option key={rider.id} value={rider.id}>
                              {rider.full_name}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>
                    )}
                    {financialKind === "asset_acquisition" && (
                      <FormField label="Motorcycle acquired">
                        <SelectInput
                          name="motorcycleId"
                          defaultValue=""
                          required
                        >
                          <option value="">Select motorcycle</option>
                          {data.motorcycles.map((motorcycle) => (
                            <option key={motorcycle.id} value={motorcycle.id}>
                              {motorcycle.registration_number}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>
                    )}
                    {[
                      "receivable_invoice",
                      "payable_bill",
                      "stakeholder_obligation",
                    ].includes(financialKind) ||
                    [
                      "accounts_receivable",
                      "accounts_payable",
                      "stakeholder_obligation",
                    ].includes(paymentMethod) ? (
                      <FormField label="Due date">
                        <TextInput name="dueDate" type="date" required />
                      </FormField>
                    ) : null}
                    {financialKind === "loan_repayment" && (
                      <>
                        <FormField label="Principal portion">
                          <TextInput
                            name="principalAmount"
                            inputMode="decimal"
                            required
                          />
                        </FormField>
                        <FormField label="Interest portion">
                          <TextInput
                            name="interestAmount"
                            inputMode="decimal"
                            required
                          />
                        </FormField>
                      </>
                    )}
                    <FormField label="Transaction date">
                      <TextInput
                        name="occurredAt"
                        type="datetime-local"
                        defaultValue={localDateTime()}
                        required
                      />
                    </FormField>
                    <FormField label="Reference number (optional)">
                      <TextInput name="referenceNumber" maxLength={120} />
                    </FormField>
                    <FormField
                      label="Description"
                      className="sm:col-span-2 lg:col-span-3"
                    >
                      <TextArea name="description" maxLength={500} required />
                    </FormField>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <Button type="submit" disabled={pending}>
                        {pending ? "Saving…" : "Submit for approval"}
                      </Button>
                    </div>
                  </form>
                </FormSection>
              )}
              {canCreate && unrecordedReports.length > 0 && (
                <FormSection
                  title="Approved rider remittances to record"
                  description="Select the verified channel for each approved report. The resulting entry still requires founder approval."
                >
                  <div className="space-y-3">
                    {unrecordedReports.map((report) => (
                      <div
                        key={report.id}
                        className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="font-medium">
                            {data.riders.find(
                              (rider) => rider.id === report.rider_id,
                            )?.full_name ?? "Rider"}{" "}
                            · {formatDate(report.report_date)}
                          </p>
                          <p className="text-muted-foreground text-sm">
                            Approved actual remittance:{" "}
                            {money(report.actual_remittance, report.currency)}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <SelectInput
                            aria-label="Actual remittance channel"
                            value={remittanceMethods[report.id] ?? ""}
                            onChange={(event) =>
                              setRemittanceMethods((current) => ({
                                ...current,
                                [report.id]: event.target.value,
                              }))
                            }
                          >
                            <option value="">Choose channel</option>
                            <option value="cash">Cash</option>
                            <option value="mpesa">M-Pesa</option>
                            <option value="bank">Bank</option>
                          </SelectInput>
                          <Button
                            disabled={pending || !remittanceMethods[report.id]}
                            onClick={() => void recordRemittance(report)}
                          >
                            Record
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </FormSection>
              )}
              <FormSection
                title="Transaction register"
                description="Pending items are not included in the ledger or any financial report."
              >
                {data.transactions.length === 0 ? (
                  <Empty text="No financial transactions have been recorded." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead>
                        <tr className="text-muted-foreground border-b">
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Description</th>
                          <th className="py-2 pr-3">Category</th>
                          <th className="py-2 pr-3">Method</th>
                          <th className="py-2 pr-3">Amount</th>
                          <th className="py-2 pr-3">Status</th>
                          {organization.isFounder && (
                            <th className="py-2">Action</th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {data.transactions.map((transaction) => (
                          <tr
                            key={transaction.id}
                            className="border-b last:border-0"
                          >
                            <td className="py-3 pr-3">
                              {formatDate(transaction.occurred_at)}
                            </td>
                            <td className="py-3 pr-3">
                              <span className="font-medium">
                                {transaction.description ?? "—"}
                              </span>
                              {transaction.reference_number && (
                                <span className="text-muted-foreground block text-xs">
                                  Ref: {transaction.reference_number}
                                </span>
                              )}
                            </td>
                            <td className="py-3 pr-3">
                              {kindLabels.get(
                                transaction.financial_kind ?? "",
                              ) ?? "Needs classification"}
                            </td>
                            <td className="py-3 pr-3">
                              {paymentLabels[
                                transaction.payment_method ?? ""
                              ] ?? "—"}
                            </td>
                            <td className="py-3 pr-3">
                              {money(transaction.amount, transaction.currency)}
                            </td>
                            <td className="py-3 pr-3 capitalize">
                              {transaction.status}
                            </td>
                            {organization.isFounder && (
                              <td className="py-3">
                                {["draft", "pending"].includes(
                                  transaction.status,
                                ) && (
                                  <Button
                                    size="sm"
                                    disabled={
                                      pending || !transaction.financial_kind
                                    }
                                    onClick={() =>
                                      void approveTransaction(transaction)
                                    }
                                  >
                                    Approve & post
                                  </Button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </FormSection>
              {organization.isFounder && pendingTransactions.length > 0 && (
                <p className="text-muted-foreground text-sm">
                  {pendingTransactions.length} transaction(s) await founder
                  review.
                </p>
              )}
            </div>
          )}
          {section === "reconciliation" && (
            <div className="space-y-5">
              {canReconcile && (
                <FormSection
                  title="Reconcile a closing balance"
                  description="Compare a statement or cash count against posted ledger activity as of a date. Variances are preserved for review; this does not create an adjustment."
                >
                  <form
                    className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                    onSubmit={reconcile}
                  >
                    <FormField label="Account">
                      <SelectInput name="accountCode" defaultValue="" required>
                        <option value="">Select account</option>
                        {(["1000", "1010", "1020"] as const).map((code) => (
                          <option key={code} value={code}>
                            {accountLabels[code]}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    <FormField label="Statement or counted balance">
                      <TextInput
                        name="statementBalance"
                        inputMode="decimal"
                        required
                      />
                    </FormField>
                    <FormField label="Currency">
                      <TextInput
                        name="reconciliationCurrency"
                        defaultValue="KES"
                        maxLength={3}
                        required
                      />
                    </FormField>
                    <FormField label="Balance date">
                      <TextInput
                        name="asOfDate"
                        type="date"
                        defaultValue={localDate()}
                        required
                      />
                    </FormField>
                    <FormField label="Statement reference (optional)">
                      <TextInput
                        name="reconciliationReference"
                        maxLength={120}
                      />
                    </FormField>
                    <FormField label="Notes">
                      <TextArea name="reconciliationNotes" maxLength={1000} />
                    </FormField>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <Button type="submit" disabled={pending}>
                        Save reconciliation snapshot
                      </Button>
                    </div>
                  </form>
                </FormSection>
              )}
              <FormSection title="Reconciliation history">
                {data.reconciliations.length === 0 ? (
                  <Empty text="No cash, M-Pesa, or bank balances have been reconciled." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead>
                        <tr className="text-muted-foreground border-b">
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Account</th>
                          <th className="py-2 pr-3">Statement</th>
                          <th className="py-2 pr-3">Book balance</th>
                          <th className="py-2 pr-3">Variance</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.reconciliations.map((item) => {
                          const account = data.accounts.find(
                            (row) => row.id === item.account_id,
                          );
                          return (
                            <tr
                              key={item.id}
                              className="border-b last:border-0"
                            >
                              <td className="py-3 pr-3">
                                {formatDate(item.as_of_date)}
                              </td>
                              <td className="py-3 pr-3">
                                {account?.account_name ?? "Account"}
                              </td>
                              <td className="py-3 pr-3">
                                {money(item.statement_balance, item.currency)}
                              </td>
                              <td className="py-3 pr-3">
                                {money(item.book_balance, item.currency)}
                              </td>
                              <td className="py-3 pr-3">
                                {money(item.variance, item.currency)}
                              </td>
                              <td className="py-3 capitalize">{item.status}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </FormSection>
            </div>
          )}
          {section === "reports" && (
            <div className="space-y-5">
              <FormSection
                title="Verified performance reports"
                description="All values come from posted journal entries or manager-approved daily reports; currencies remain separate."
              >
                <div className="mb-4 flex flex-wrap gap-2">
                  {reportTabs.map((period) => (
                    <Button
                      key={period}
                      size="sm"
                      variant={period === reportPeriod ? "default" : "outline"}
                      onClick={() => setReportPeriod(period)}
                    >
                      {period}
                    </Button>
                  ))}
                </div>
                <PeriodTable rows={periodRows} />
              </FormSection>
              <FormSection title="Cash flow">
                {data.cashFlow.length === 0 ? (
                  <Empty text="Cash-flow reports will appear after transactions are approved and posted." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-sm">
                      <thead>
                        <tr className="text-muted-foreground border-b">
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Currency</th>
                          <th className="py-2 pr-3">Inflows</th>
                          <th className="py-2 pr-3">Outflows</th>
                          <th className="py-2">Internal transfers</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.cashFlow.map((row) => (
                          <tr
                            key={`${row.entry_date}-${row.currency}`}
                            className="border-b"
                          >
                            <td className="py-3 pr-3">
                              {formatDate(row.entry_date)}
                            </td>
                            <td className="py-3 pr-3">{row.currency}</td>
                            <td className="py-3 pr-3">
                              {money(row.cash_inflows, row.currency)}
                            </td>
                            <td className="py-3 pr-3">
                              {money(row.cash_outflows, row.currency)}
                            </td>
                            <td className="py-3">
                              {money(row.transfers_in, row.currency)} /{" "}
                              {money(row.transfers_out, row.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </FormSection>
              <FormSection title="Motorcycle profitability">
                <SimpleMoneyTable
                  empty="No posted revenue or operating expense is linked to a motorcycle."
                  rows={data.motorcycleProfit.map((row) => ({
                    id: row.motorcycle_id,
                    label: row.registration_number,
                    currency: row.currency,
                    values: [
                      ["Revenue", row.recognized_revenue],
                      ["Operating expenses", row.operating_expenses],
                      ["Net operating profit", row.net_operating_profit],
                    ],
                  }))}
                />
              </FormSection>
              <FormSection title="Rider performance">
                <SimpleMoneyTable
                  empty="Manager-approved daily reports will appear here."
                  rows={data.riderPerformance.map((row) => ({
                    id: `${row.rider_id}-${row.report_date}`,
                    label: `${row.rider_name} · ${formatDate(row.report_date)} · ${row.distance_km} km`,
                    currency: row.currency,
                    values: [
                      ["Collections", row.total_collections],
                      ["Expenses", row.total_expenses],
                      ["Remitted", row.actual_remittance ?? "—"],
                      ["Outstanding", row.outstanding_balance ?? "—"],
                    ],
                  }))}
                />
              </FormSection>
              <FormSection title="Outstanding balances">
                <SimpleMoneyTable
                  empty="No posted receivable, payable, loan, or stakeholder balance is outstanding."
                  rows={data.outstanding.map((row, index) => ({
                    id: `${row.balance_type}-${row.stakeholder_name}-${row.currency}-${index}`,
                    label: `${row.balance_type.replaceAll("_", " ")} · ${row.stakeholder_name ?? row.rider_name ?? "Unassigned counterparty"}`,
                    currency: row.currency,
                    values: [["Outstanding", row.outstanding_amount]],
                  }))}
                />
              </FormSection>
              <FormSection title="Expense analysis">
                <SimpleMoneyTable
                  empty="No posted operating expenses are recorded."
                  rows={data.expenses.map((row) => ({
                    id: `${row.month_start}-${row.account_name}-${row.currency}`,
                    label: `${formatDate(row.month_start)} · ${row.account_name}`,
                    currency: row.currency,
                    values: [["Expense", row.amount]],
                  }))}
                />
              </FormSection>
            </div>
          )}
          {section === "targets" && (
            <div className="space-y-5">
              {canManageTargets && (
                <FormSection
                  title="Create a financial target"
                  description="Enter a target agreed by the business. No target amount or target progress is pre-populated."
                >
                  <form
                    className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                    onSubmit={createTarget}
                  >
                    <FormField label="Target name">
                      <TextInput name="targetName" maxLength={160} required />
                    </FormField>
                    <FormField label="Measure">
                      <SelectInput
                        name="targetMetric"
                        defaultValue="recognized_revenue"
                      >
                        {Object.entries(metricLabels).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    <FormField label="Target amount">
                      <TextInput
                        name="targetAmount"
                        inputMode="decimal"
                        required
                      />
                    </FormField>
                    <FormField label="Currency">
                      <TextInput
                        name="targetCurrency"
                        defaultValue="KES"
                        maxLength={3}
                        required
                      />
                    </FormField>
                    <FormField label="Period starts">
                      <TextInput
                        name="targetPeriodStart"
                        type="date"
                        required
                      />
                    </FormField>
                    <FormField label="Period ends">
                      <TextInput name="targetPeriodEnd" type="date" required />
                    </FormField>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <Button type="submit" disabled={pending}>
                        Create target
                      </Button>
                    </div>
                  </form>
                </FormSection>
              )}
              <FormSection title="Targets and progress">
                {data.targets.length === 0 ? (
                  <Empty text="No financial targets are configured. A founder can add targets based on approved business plans." />
                ) : (
                  <div className="space-y-3">
                    {data.targets.map((target) => (
                      <article
                        key={target.target_id}
                        className="rounded-xl border p-4"
                      >
                        <div className="flex flex-col justify-between gap-2 sm:flex-row">
                          <div>
                            <h3 className="font-semibold">{target.name}</h3>
                            <p className="text-muted-foreground text-sm">
                              {metricLabels[target.metric] ?? target.metric} ·{" "}
                              {formatDate(target.period_start)}–
                              {formatDate(target.period_end)}
                            </p>
                          </div>
                          <p className="font-medium">
                            {money(target.current_amount, target.currency)} /{" "}
                            {money(target.target_amount, target.currency)}
                          </p>
                        </div>
                        <p className="text-muted-foreground mt-2 text-sm">
                          {target.progress_percent === null
                            ? "Zero-value target; percentage is not defined."
                            : `${Number(target.progress_percent).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </FormSection>
              {canManageTargets && data.targets.length > 0 && (
                <FormSection title="Add a target milestone">
                  <form
                    className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
                    onSubmit={createMilestone}
                  >
                    <FormField label="Target">
                      <SelectInput
                        name="milestoneTarget"
                        defaultValue=""
                        required
                      >
                        <option value="">Select target</option>
                        {data.targets.map((target) => (
                          <option
                            key={target.target_id}
                            value={target.target_id}
                          >
                            {target.name}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    <FormField label="Milestone">
                      <TextInput
                        name="milestoneName"
                        maxLength={160}
                        required
                      />
                    </FormField>
                    <FormField label="Amount">
                      <TextInput
                        name="milestoneAmount"
                        inputMode="decimal"
                        required
                      />
                    </FormField>
                    <FormField label="Due date">
                      <TextInput name="milestoneDueDate" type="date" />
                    </FormField>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <Button type="submit" disabled={pending}>
                        Add milestone
                      </Button>
                    </div>
                  </form>
                </FormSection>
              )}
              <FormSection title="Milestones and history">
                {data.milestones.length === 0 ? (
                  <Empty text="No milestones have been recorded." />
                ) : (
                  <div className="space-y-3">
                    {data.milestones.map((milestone) => (
                      <article
                        key={milestone.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
                      >
                        <div>
                          <h3 className="font-medium">{milestone.name}</h3>
                          <p className="text-muted-foreground text-sm">
                            {money(
                              milestone.amount,
                              data.targets.find(
                                (target) =>
                                  target.target_id === milestone.target_id,
                              )?.currency ?? "KES",
                            )}{" "}
                            · due {formatDate(milestone.due_date)} ·{" "}
                            {milestone.status}
                          </p>
                        </div>
                        {canManageTargets && milestone.status === "pending" && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() =>
                                void setMilestoneStatus(milestone, "achieved")
                              }
                            >
                              Mark achieved
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                void setMilestoneStatus(milestone, "missed")
                              }
                            >
                              Mark missed
                            </Button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
                {data.milestoneHistory.length > 0 && (
                  <details className="mt-4">
                    <summary className="cursor-pointer text-sm font-medium">
                      View milestone change history
                    </summary>
                    <ul className="mt-3 space-y-2 text-sm">
                      {data.milestoneHistory.map((item) => (
                        <li key={item.id} className="border-b pb-2">
                          {formatDate(item.created_at)} · {item.action} ·{" "}
                          {data.milestones.find(
                            (milestone) => milestone.id === item.milestone_id,
                          )?.name ?? "Milestone"}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </FormSection>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function OverviewSection({
  summaries,
  transactions,
}: {
  summaries: Summary[];
  transactions: Transaction[];
}) {
  return (
    <div className="space-y-5">
      {summaries.length === 0 ? (
        <FormSection title="No posted financial activity">
          <Empty text="Financial summaries appear only after a founder approves and posts verified transactions." />
        </FormSection>
      ) : (
        <section
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          aria-label="Financial summary"
        >
          {summaries.flatMap((summary) =>
            [
              ["Recognized revenue", summary.recognized_revenue],
              ["Operating expenses", summary.operating_expenses],
              ["Net profit", summary.net_profit],
              ["Available cash (cash + bank)", summary.available_cash],
              ["M-Pesa clearing", summary.mpesa_clearing_balance],
              ["Accounts receivable", summary.accounts_receivable],
              ["Liabilities", summary.liabilities],
              ["Distributable profit estimate", summary.distributable_profit],
            ].map(([label, amount]) => (
              <article
                key={`${summary.currency}-${label}`}
                className="rounded-2xl border bg-white p-4"
              >
                <p className="text-muted-foreground text-sm">{label}</p>
                <p className="mt-2 text-2xl font-semibold">
                  {money(String(amount), summary.currency)}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {summary.currency}
                </p>
              </article>
            )),
          )}
        </section>
      )}
      <FormSection
        title="Recent posted transactions"
        description="Only posted records are reflected in the financial summary."
      >
        {transactions.filter((transaction) => transaction.status === "posted")
          .length === 0 ? (
          <Empty text="No transactions have been approved and posted." />
        ) : (
          <ul className="divide-y">
            {transactions
              .filter((transaction) => transaction.status === "posted")
              .slice(0, 8)
              .map((transaction) => (
                <li
                  key={transaction.id}
                  className="flex flex-col justify-between gap-1 py-3 sm:flex-row"
                >
                  <span>
                    {transaction.description ?? "Financial transaction"}{" "}
                    <span className="text-muted-foreground text-xs">
                      ·{" "}
                      {kindLabels.get(transaction.financial_kind ?? "") ??
                        transaction.type}
                    </span>
                  </span>
                  <span className="font-medium">
                    {money(transaction.amount, transaction.currency)}
                  </span>
                </li>
              ))}
          </ul>
        )}
      </FormSection>
    </div>
  );
}

function PeriodTable({ rows }: { rows: PeriodSummary[] }) {
  if (rows.length === 0) {
    return <Empty text="No posted records are available for this period." />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-left text-sm">
        <thead>
          <tr className="text-muted-foreground border-b">
            <th className="py-2 pr-3">Period starts</th>
            <th className="py-2 pr-3">Currency</th>
            <th className="py-2 pr-3">Recognized revenue</th>
            <th className="py-2 pr-3">Operating expenses</th>
            <th className="py-2 pr-3">Capital expenditure</th>
            <th className="py-2">Net profit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={`${row.period_start}-${row.currency}`}
              className="border-b"
            >
              <td className="py-3 pr-3">{formatDate(row.period_start)}</td>
              <td className="py-3 pr-3">{row.currency}</td>
              <td className="py-3 pr-3">
                {money(row.recognized_revenue, row.currency)}
              </td>
              <td className="py-3 pr-3">
                {money(row.operating_expenses, row.currency)}
              </td>
              <td className="py-3 pr-3">
                {money(row.capital_expenditure, row.currency)}
              </td>
              <td className="py-3">{money(row.net_profit, row.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SimpleMoneyTable({
  rows,
  empty,
}: {
  rows: {
    id: string;
    label: string;
    currency: string;
    values: [string, string | number | null][];
  }[];
  empty: string;
}) {
  if (rows.length === 0) return <Empty text={empty} />;
  return (
    <ul className="divide-y">
      {rows.map((row) => (
        <li
          key={row.id}
          className="flex flex-col justify-between gap-2 py-3 lg:flex-row"
        >
          <span className="font-medium">{row.label}</span>
          <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {row.values.map(([label, value]) => (
              <span key={label}>
                <span className="text-muted-foreground">{label}: </span>
                {value === "—" ? "—" : money(value, row.currency)}
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="text-muted-foreground rounded-xl border border-dashed p-5 text-sm">
      {text}
    </p>
  );
}

function defaultPaymentMethod(kind: string) {
  if (kind === "receivable_invoice") return "accounts_receivable";
  if (kind === "payable_bill") return "accounts_payable";
  if (kind === "stakeholder_obligation") return "stakeholder_obligation";
  return "cash";
}

function getPaymentMethods(kind: string) {
  if (kind === "receivable_invoice") return ["accounts_receivable"];
  if (kind === "payable_bill") return ["accounts_payable"];
  if (kind === "stakeholder_obligation") return ["stakeholder_obligation"];
  if (kind === "distribution") {
    return ["cash", "mpesa", "bank", "stakeholder_obligation"];
  }
  if (["other_revenue"].includes(kind)) {
    return ["cash", "mpesa", "bank", "accounts_receivable"];
  }
  if (
    ["fuel", "maintenance", "operating_expense", "asset_acquisition"].includes(
      kind,
    )
  ) {
    return ["cash", "mpesa", "bank", "accounts_payable"];
  }
  return ["cash", "mpesa", "bank"];
}
