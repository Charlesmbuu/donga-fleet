"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  CircleDollarSign,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { WorkspaceAccess } from "@/lib/supabase/use-workspace";
import { formatDate, formatMoney } from "@/lib/fleet/types";

type AlertRecord = {
  alert_key: string;
  alert_type: string;
  severity: string;
  title: string;
  description: string;
  event_date: string;
  subject_id: string | null;
  amount: string | number | null;
  currency: string | null;
  comparison_amount: string | number | null;
};

type MonthlySummary = {
  period_start: string;
  currency: string;
  recognized_revenue: string | number;
  operating_expenses: string | number;
  capital_expenditure: string | number;
  net_profit: string | number;
};

type MotorcycleSummary = {
  period_start: string;
  motorcycle_id: string;
  registration_number: string;
  currency: string;
  recognized_revenue: string | number;
  operating_expenses: string | number;
  net_operating_profit: string | number;
};

type ExpenseRecord = {
  month_start: string;
  currency: string;
  account_name: string;
  amount: string | number;
};

type TargetRecord = {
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

type WeeklySummary = {
  period_start: string;
  currency: string;
  recognized_revenue: string | number;
  operating_expenses: string | number;
  net_profit: string | number;
};

type IntelligenceData = {
  alerts: AlertRecord[];
  months: MonthlySummary[];
  motorcycles: MotorcycleSummary[];
  expenses: ExpenseRecord[];
  targets: TargetRecord[];
  weeks: WeeklySummary[];
};

type QuestionKind =
  | "profit"
  | "motorcycle"
  | "remittance"
  | "expenses"
  | "expansion"
  | "unsupported";

const emptyData: IntelligenceData = {
  alerts: [],
  months: [],
  motorcycles: [],
  expenses: [],
  targets: [],
  weeks: [],
};

function monthStart(date: Date, offset = 0) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1),
  )
    .toISOString()
    .slice(0, 10);
}

function mondayStart(date: Date, offsetWeeks = 0) {
  const start = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const weekday = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - weekday + offsetWeeks * 7);
  return start.toISOString().slice(0, 10);
}

function classifyQuestion(question: string): QuestionKind {
  const normalized = question.toLowerCase();
  if (
    (normalized.includes("add") ||
      normalized.includes("adding") ||
      normalized.includes("expansion") ||
      normalized.includes("capacity")) &&
    (normalized.includes("motorcycle") ||
      normalized.includes("bike") ||
      normalized.includes("fleet"))
  ) {
    return "expansion";
  }
  if (normalized.includes("profit") && !normalized.includes("profitability"))
    return "profit";
  if (
    normalized.includes("motorcycle") &&
    (normalized.includes("highest") ||
      normalized.includes("contribution") ||
      normalized.includes("generated"))
  ) {
    return "motorcycle";
  }
  if (
    normalized.includes("rider") &&
    (normalized.includes("outstanding") || normalized.includes("remittance"))
  ) {
    return "remittance";
  }
  if (normalized.includes("expense")) return "expenses";
  return "unsupported";
}

function groupByCurrency<T extends { currency: string }>(rows: T[]) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const currencyRows = grouped.get(row.currency) ?? [];
    currencyRows.push(row);
    grouped.set(row.currency, currencyRows);
  }
  return grouped;
}

export function BusinessIntelligenceWorkspace({
  access,
}: {
  access: WorkspaceAccess;
}) {
  const canViewFinancials =
    access.organization.isFounder ||
    access.organization.permissions.includes("view_financial_reports");
  const canManageFleet =
    access.organization.isFounder ||
    access.organization.permissions.includes("manage_fleet");
  const canManageRiders =
    access.organization.isFounder ||
    access.organization.permissions.includes("manage_riders");
  const canViewIntelligence =
    canViewFinancials || canManageFleet || canManageRiders;

  const [data, setData] = useState<IntelligenceData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [scenarioMotorcycles, setScenarioMotorcycles] = useState("2");
  const [monthlyAddedCost, setMonthlyAddedCost] = useState("");
  const [targetMonthlyContribution, setTargetMonthlyContribution] =
    useState("");
  const [scenarioCurrency, setScenarioCurrency] = useState("KES");
  const [breakEvenCost, setBreakEvenCost] = useState("");
  const [contributionMargin, setContributionMargin] = useState("");
  const [breakEvenAnswer, setBreakEvenAnswer] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!canViewIntelligence) {
        setData(emptyData);
        return;
      }

      const currentDate = new Date();
      const lastMonth = monthStart(currentDate, -1);
      const currentMonth = monthStart(currentDate);
      const previousWeek = mondayStart(currentDate, -1);
      const currentWeek = mondayStart(currentDate);

      const alertQuery = access.client
        .from("business_intelligence_alerts")
        .select(
          "alert_key,alert_type,severity,title,description,event_date,subject_id,amount,currency,comparison_amount",
        )
        .eq("organization_id", access.organization.id)
        .order("severity", { ascending: true })
        .order("event_date", { ascending: false })
        .limit(100);

      const [
        alertResult,
        monthResult,
        motorcycleResult,
        expenseResult,
        targetResult,
        weekResult,
      ] = await Promise.all([
        alertQuery,
        canViewFinancials
          ? access.client
              .from("financial_monthly_profit_loss")
              .select(
                "period_start,currency,recognized_revenue,operating_expenses,capital_expenditure,net_profit",
              )
              .eq("organization_id", access.organization.id)
              .gte("period_start", monthStart(currentDate, -12))
              .lt("period_start", currentMonth)
              .order("period_start", { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        canViewFinancials
          ? access.client
              .from("financial_motorcycle_monthly_profitability")
              .select(
                "period_start,motorcycle_id,registration_number,currency,recognized_revenue,operating_expenses,net_operating_profit",
              )
              .eq("organization_id", access.organization.id)
              .eq("period_start", lastMonth)
              .order("registration_number", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        canViewFinancials
          ? access.client
              .from("financial_expense_analysis")
              .select("month_start,currency,account_name,amount")
              .eq("organization_id", access.organization.id)
              .eq("month_start", lastMonth)
              .order("account_name", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        canViewFinancials
          ? access.client
              .from("financial_target_progress")
              .select(
                "target_id,name,metric,target_amount,currency,period_start,period_end,current_amount,progress_percent",
              )
              .eq("organization_id", access.organization.id)
              .order("period_end", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        canViewFinancials
          ? access.client
              .from("financial_weekly_summary")
              .select(
                "period_start,currency,recognized_revenue,operating_expenses,net_profit",
              )
              .eq("organization_id", access.organization.id)
              .eq("period_start", previousWeek)
              .lt("period_start", currentWeek)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const queryError = [
        alertResult.error,
        monthResult.error,
        motorcycleResult.error,
        expenseResult.error,
        targetResult.error,
        weekResult.error,
      ].find(Boolean);
      if (queryError) throw new Error(queryError.message);

      setData({
        alerts: (alertResult.data ?? []) as AlertRecord[],
        months: (monthResult.data ?? []) as MonthlySummary[],
        motorcycles: (motorcycleResult.data ?? []) as MotorcycleSummary[],
        expenses: (expenseResult.data ?? []) as ExpenseRecord[],
        targets: (targetResult.data ?? []) as TargetRecord[],
        weeks: (weekResult.data ?? []) as WeeklySummary[],
      });
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load business intelligence.",
      );
    } finally {
      setLoading(false);
    }
  }, [
    access.client,
    access.organization.id,
    canViewFinancials,
    canViewIntelligence,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const lastMonth = monthStart(new Date(), -1);
  const lastMonthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        month: "long",
        year: "numeric",
      }).format(new Date(`${lastMonth}T00:00:00`)),
    [lastMonth],
  );
  const monthSummary = data.months.filter(
    (summary) => summary.period_start === lastMonth,
  );
  const motorcyclesByCurrency = groupByCurrency(data.motorcycles);
  const expensesByCurrency = groupByCurrency(data.expenses);
  const underperformingMotorcycles = data.motorcycles
    .filter((motorcycle) => Number(motorcycle.net_operating_profit) < 0)
    .slice()
    .sort((left, right) =>
      left.registration_number.localeCompare(right.registration_number),
    );
  const currencies = Array.from(
    new Set(data.motorcycles.map((motorcycle) => motorcycle.currency)),
  );
  const scenarioMotorcycleRows = data.motorcycles.filter(
    (motorcycle) => motorcycle.currency === scenarioCurrency,
  );
  const averageMonthlyContribution =
    scenarioMotorcycleRows.length > 0
      ? scenarioMotorcycleRows.reduce(
          (sum, motorcycle) => sum + Number(motorcycle.net_operating_profit),
          0,
        ) / scenarioMotorcycleRows.length
      : null;

  function answerQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const kind = classifyQuestion(question);
    if (kind === "unsupported") {
      setAnswer(
        "I can answer questions about last month's net profit, motorcycle contribution, outstanding rider remittances, biggest expenses, and an expansion scenario. Answers are calculated from authorized database records; no external AI service is used.",
      );
      return;
    }
    if (!canViewFinancials && kind !== "remittance") {
      setAnswer(
        "Your current role does not have permission to view financial reports. Ask an organization founder to review your access.",
      );
      return;
    }

    if (kind === "profit") {
      if (monthSummary.length === 0) {
        setAnswer(
          `No posted financial activity was found for ${lastMonthLabel}; this is not treated as a zero-profit result.`,
        );
        return;
      }
      setAnswer(
        `${lastMonthLabel} posted net profit by currency: ${monthSummary
          .map(
            (row) =>
              `${formatMoney(Number(row.net_profit), row.currency)} (recognized revenue ${formatMoney(Number(row.recognized_revenue), row.currency)} less operating expenses ${formatMoney(Number(row.operating_expenses), row.currency)})`,
          )
          .join("; ")}. Source: posted monthly profit-and-loss records.`,
      );
      return;
    }

    if (kind === "motorcycle") {
      const byCurrency = new Map<string, MotorcycleSummary[]>();
      for (const motorcycle of data.motorcycles) {
        const currencyRows = byCurrency.get(motorcycle.currency) ?? [];
        currencyRows.push(motorcycle);
        byCurrency.set(motorcycle.currency, currencyRows);
      }
      const leaders = Array.from(byCurrency.entries()).map(
        ([currency, motorcycles]) => {
          const highestContribution = Math.max(
            ...motorcycles.map((motorcycle) =>
              Number(motorcycle.net_operating_profit),
            ),
          );
          const topMotorcycles = motorcycles.filter(
            (motorcycle) =>
              Number(motorcycle.net_operating_profit) === highestContribution,
          );
          return `${topMotorcycles
            .map(
              (motorcycle) =>
                `${motorcycle.registration_number} (${formatMoney(Number(motorcycle.recognized_revenue), currency)} revenue - ${formatMoney(Number(motorcycle.operating_expenses), currency)} expenses = ${formatMoney(Number(motorcycle.net_operating_profit), currency)})`,
            )
            .join("; ")} led ${lastMonthLabel}`;
        },
      );
      setAnswer(
        leaders.length > 0
          ? `${leaders.join("; ")}. Results are ranked separately by currency. Only posted journal lines assigned to a motorcycle are included.`
          : `No motorcycle-attributed posted revenue or expenses were found for ${lastMonthLabel}.`,
      );
      return;
    }

    if (kind === "remittance") {
      const outstanding = data.alerts.filter(
        (alert) => alert.alert_type === "overdue_remittance",
      );
      setAnswer(
        outstanding.length > 0
          ? `There are ${outstanding.length} overdue remittance alerts. ${outstanding
              .slice(0, 8)
              .map((alert) =>
                alert.amount === null
                  ? alert.description
                  : `${alert.description} ${formatMoney(Number(alert.amount), alert.currency)}`,
              )
              .join(
                "; ",
              )}. Alerts are based on configured signed rider terms and submitted operational reports; missing reports are not assigned an assumed amount.`
          : "No overdue rider remittance alerts are present in the records available to your role.",
      );
      return;
    }

    if (kind === "expenses") {
      const expensesByCurrency = new Map<string, ExpenseRecord[]>();
      for (const expense of data.expenses) {
        const currencyExpenses = expensesByCurrency.get(expense.currency) ?? [];
        currencyExpenses.push(expense);
        expensesByCurrency.set(expense.currency, currencyExpenses);
      }
      const biggest = Array.from(expensesByCurrency.entries()).flatMap(
        ([currency, expenses]) =>
          expenses
            .slice()
            .sort((left, right) => Number(right.amount) - Number(left.amount))
            .slice(0, 5)
            .map(
              (expense) =>
                `${expense.account_name}: ${formatMoney(Number(expense.amount), currency)}`,
            ),
      );
      setAnswer(
        biggest.length > 0
          ? `Largest posted expense categories in ${lastMonthLabel}, ranked separately by currency: ${biggest.join("; ")}. Source: posted expense analysis.`
          : `No posted expense entries were found for ${lastMonthLabel}.`,
      );
      return;
    }

    if (averageMonthlyContribution === null) {
      setAnswer(
        `There are no motorcycle-attributed posted transactions for ${lastMonthLabel}, so an evidence-based expansion estimate is unavailable. Record and approve motorcycle-linked transactions before modelling fleet growth.`,
      );
      return;
    }
    const count = Number(scenarioMotorcycles);
    const enteredExtraCost = monthlyAddedCost.trim() !== "";
    const extraCost = enteredExtraCost ? Number(monthlyAddedCost) : null;
    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > 50 ||
      (extraCost !== null && (!Number.isFinite(extraCost) || extraCost < 0))
    ) {
      setAnswer(
        "Enter 1–50 additional motorcycles and a non-negative monthly operating cost assumption.",
      );
      return;
    }
    const grossContribution = averageMonthlyContribution * count;
    const projectedChange =
      extraCost === null ? null : grossContribution - extraCost * count;
    const target = Number(targetMonthlyContribution);
    const requiredBikes =
      Number.isFinite(target) &&
      target > 0 &&
      extraCost !== null &&
      averageMonthlyContribution - extraCost > 0
        ? Math.ceil(target / (averageMonthlyContribution - extraCost))
        : null;
    setAnswer(
      `Using ${scenarioMotorcycleRows.length} motorcycle(s) with attributed posted transactions in ${lastMonthLabel}, average net operating contribution was ${formatMoney(averageMonthlyContribution, scenarioCurrency)} per motorcycle. ${count} additional motorcycle(s) yield a historical gross run-rate of ${formatMoney(grossContribution, scenarioCurrency)}${projectedChange === null ? " before incremental operating costs, which you have not entered" : ` after your entered monthly operating cost of ${formatMoney(extraCost, scenarioCurrency)} per motorcycle`}. ${requiredBikes === null ? "Enter a positive monthly contribution target and a per-motorcycle cost assumption that leaves positive contribution to estimate required capacity." : `At that historical average and your entered per-motorcycle cost, reaching the monthly contribution target would require about ${requiredBikes} additional motorcycle(s).`} This is a simple run-rate scenario, not a forecast; it excludes acquisition cost, ramp-up, financing, tax, and capacity constraints.`,
    );
  }

  function calculateBreakEven(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fixedCost = Number(breakEvenCost);
    const marginPercent = Number(contributionMargin);
    if (
      !Number.isFinite(fixedCost) ||
      fixedCost < 0 ||
      !Number.isFinite(marginPercent) ||
      marginPercent <= 0 ||
      marginPercent > 100
    ) {
      setBreakEvenAnswer(
        "Enter fixed monthly costs of zero or more and a contribution margin above 0% and at most 100%.",
      );
      return;
    }
    setBreakEvenAnswer(
      `Break-even revenue from your assumptions is ${formatMoney(fixedCost / (marginPercent / 100), scenarioCurrency)} per month (fixed monthly costs ÷ contribution margin). These inputs are user-supplied and are not inferred from the ledger.`,
    );
  }

  if (!canViewIntelligence) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Intelligence access is restricted</CardTitle>
          <CardDescription>
            This workspace requires fleet management, rider management, or
            financial reporting permission.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <section
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Business summaries"
      >
        {canViewFinancials &&
          (monthSummary.length > 0 ? (
            monthSummary.map((summary) => (
              <Card key={`${summary.period_start}-${summary.currency}`}>
                <CardHeader>
                  <CardDescription>
                    {lastMonthLabel} net profit · {summary.currency}
                  </CardDescription>
                  <CardTitle className="text-2xl">
                    {formatMoney(Number(summary.net_profit), summary.currency)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-muted-foreground text-xs">
                  Posted revenue{" "}
                  {formatMoney(
                    Number(summary.recognized_revenue),
                    summary.currency,
                  )}{" "}
                  less operating expenses{" "}
                  {formatMoney(
                    Number(summary.operating_expenses),
                    summary.currency,
                  )}
                </CardContent>
              </Card>
            ))
          ) : (
            <Card>
              <CardHeader>
                <CardDescription>{lastMonthLabel} net profit</CardDescription>
                <CardTitle className="text-base">No posted activity</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-xs">
                No verified monthly ledger data is available; no zero result is
                inferred.
              </CardContent>
            </Card>
          ))}
        <Card>
          <CardHeader>
            <CardDescription>Live alerts</CardDescription>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <BellRing className="size-5" />
              {data.alerts.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">
            Derived from current operational and authorized finance records.
          </CardContent>
        </Card>
      </section>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-muted-foreground text-sm">
          Alerts refresh from live records; no email or external AI service is
          configured.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw className="size-4" />
          Refresh
        </Button>
      </div>

      {error && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border p-3 text-sm"
        >
          Could not load intelligence records: {error}
        </p>
      )}
      {loading && (
        <p className="text-muted-foreground text-sm" role="status">
          Loading authorized business records…
        </p>
      )}

      <section className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-5" />
              Actionable alerts
            </CardTitle>
            <CardDescription>
              Permission-scoped conditions recalculated from operational and
              posted financial records.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.alerts.length === 0 ? (
              <p className="text-muted-foreground rounded-lg border border-dashed p-5 text-sm">
                No actionable alerts were found in the records available to your
                role.
              </p>
            ) : (
              <ul className="divide-y">
                {data.alerts.map((alert) => (
                  <li
                    key={alert.alert_key}
                    className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{alert.title}</span>
                        <Badge
                          variant={
                            alert.severity === "high"
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {alert.severity}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground mt-1 text-sm">
                        {alert.description}
                      </p>
                      <p className="text-muted-foreground mt-1 text-xs">
                        {formatDate(alert.event_date)} · {alert.alert_type}
                      </p>
                    </div>
                    {alert.amount !== null && (
                      <span className="shrink-0 text-sm font-medium">
                        {formatMoney(Number(alert.amount), alert.currency)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-5" />
              Ask DongaFleet
            </CardTitle>
            <CardDescription>
              Deterministic answers from records your role can access. Nothing
              is sent to a language model.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={answerQuestion} className="space-y-3">
              <label className="sr-only" htmlFor="business-question">
                Ask a business question
              </label>
              <textarea
                id="business-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="e.g. What was our net profit last month?"
                className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 min-h-24 w-full rounded-md border px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
                maxLength={500}
              />
              <Button type="submit" disabled={!question.trim()}>
                <Search className="size-4" />
                Answer from records
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {[
                "What was our net profit last month?",
                "Which motorcycle generated the highest contribution?",
                "Which rider has outstanding remittances?",
                "What are our biggest operating expenses?",
                "What would adding two motorcycles do?",
              ].map((example) => (
                <button
                  key={example}
                  type="button"
                  className="border-input hover:bg-muted rounded-full border px-3 py-1.5 text-left text-xs"
                  onClick={() => {
                    setQuestion(example);
                    setAnswer("");
                  }}
                >
                  {example}
                </button>
              ))}
            </div>
            {answer && (
              <p
                role="status"
                className="bg-muted rounded-lg p-4 text-sm leading-6"
              >
                {answer}
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      {canViewFinancials && (
        <>
          <section className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ArrowDownRight className="size-5" />
                  Motorcycle contribution · {lastMonthLabel}
                </CardTitle>
                <CardDescription>
                  Only posted journal revenue and expenses explicitly linked to
                  each motorcycle.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.motorcycles.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    No attributed motorcycle financial entries were found for
                    this month.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {Array.from(motorcyclesByCurrency.entries()).map(
                      ([currency, motorcycles]) => (
                        <div key={currency}>
                          <p className="text-muted-foreground mb-2 text-xs font-medium">
                            {currency}
                          </p>
                          <ul className="divide-y">
                            {motorcycles.map((motorcycle) => (
                              <li
                                key={motorcycle.motorcycle_id}
                                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                              >
                                <span className="font-medium">
                                  {motorcycle.registration_number}
                                </span>
                                <span
                                  className={
                                    Number(motorcycle.net_operating_profit) < 0
                                      ? "text-destructive"
                                      : ""
                                  }
                                >
                                  {formatMoney(
                                    Number(motorcycle.net_operating_profit),
                                    currency,
                                  )}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ),
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ArrowUpRight className="size-5" />
                  Expense analysis · {lastMonthLabel}
                </CardTitle>
                <CardDescription>
                  Latest complete month; unusual-spend alerts compare against
                  the preceding three calendar months.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.expenses.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    No posted expense entries were found for this month.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {Array.from(expensesByCurrency.entries()).map(
                      ([currency, expenses]) => (
                        <div key={currency}>
                          <p className="text-muted-foreground mb-2 text-xs font-medium">
                            {currency}
                          </p>
                          <ul className="divide-y">
                            {expenses
                              .slice()
                              .sort(
                                (left, right) =>
                                  Number(right.amount) - Number(left.amount),
                              )
                              .map((expense) => (
                                <li
                                  key={expense.account_name}
                                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                                >
                                  <span>{expense.account_name}</span>
                                  <span>
                                    {formatMoney(
                                      Number(expense.amount),
                                      currency,
                                    )}
                                  </span>
                                </li>
                              ))}
                          </ul>
                        </div>
                      ),
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CircleDollarSign className="size-5" />
                  Targets and weekly summary
                </CardTitle>
                <CardDescription>
                  Actual values come from posted ledger records and configured
                  targets.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {data.targets.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    No financial targets are configured.
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {data.targets.map((target) => (
                      <li key={target.target_id}>
                        <div className="flex justify-between gap-3 text-sm">
                          <span className="font-medium">{target.name}</span>
                          <span className="text-muted-foreground text-right">
                            {formatMoney(
                              Number(target.current_amount),
                              target.currency,
                            )}{" "}
                            /{" "}
                            {formatMoney(
                              Number(target.target_amount),
                              target.currency,
                            )}
                          </span>
                        </div>
                        <div
                          className="bg-muted mt-2 h-2 overflow-hidden rounded-full"
                          role="progressbar"
                          aria-label={`${target.name} progress`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.max(
                            0,
                            Math.min(100, Number(target.progress_percent ?? 0)),
                          )}
                        >
                          <div
                            className="bg-primary h-full rounded-full"
                            style={{
                              width: `${Math.max(0, Math.min(100, Number(target.progress_percent ?? 0)))}%`,
                            }}
                          />
                        </div>
                        <p className="text-muted-foreground mt-1 text-xs">
                          {target.metric.replaceAll("_", " ")} ·{" "}
                          {formatDate(target.period_start)} to{" "}
                          {formatDate(target.period_end)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="border-t pt-4">
                  <p className="mb-2 text-sm font-medium">Previous week</p>
                  {data.weeks.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      No posted weekly activity was found.
                    </p>
                  ) : (
                    data.weeks.map((week) => (
                      <div
                        key={`${week.period_start}-${week.currency}`}
                        className="flex flex-wrap justify-between gap-2 text-sm"
                      >
                        <span>
                          {week.currency} · Revenue{" "}
                          {formatMoney(
                            Number(week.recognized_revenue),
                            week.currency,
                          )}{" "}
                          · Expenses{" "}
                          {formatMoney(
                            Number(week.operating_expenses),
                            week.currency,
                          )}
                        </span>
                        <span className="font-medium">
                          Net{" "}
                          {formatMoney(Number(week.net_profit), week.currency)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Transparent expansion scenario</CardTitle>
                  <CardDescription>
                    Uses last month&apos;s average contribution for motorcycles
                    with attributed postings. User assumptions remain visible.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {currencies.length > 1 && (
                    <label className="block text-sm">
                      Currency
                      <select
                        value={scenarioCurrency}
                        onChange={(event) =>
                          setScenarioCurrency(event.target.value)
                        }
                        className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                      >
                        {currencies.map((currency) => (
                          <option key={currency} value={currency}>
                            {currency}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="block text-sm">
                    Additional motorcycles
                    <input
                      type="number"
                      min="1"
                      max="50"
                      step="1"
                      value={scenarioMotorcycles}
                      onChange={(event) =>
                        setScenarioMotorcycles(event.target.value)
                      }
                      className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                    />
                  </label>
                  <label className="block text-sm">
                    Additional monthly operating cost per motorcycle (optional)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={monthlyAddedCost}
                      onChange={(event) =>
                        setMonthlyAddedCost(event.target.value)
                      }
                      className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                    />
                  </label>
                  <label className="block text-sm">
                    Monthly contribution target for capacity estimate (optional)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={targetMonthlyContribution}
                      onChange={(event) =>
                        setTargetMonthlyContribution(event.target.value)
                      }
                      className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                    />
                  </label>
                  <p className="text-muted-foreground text-xs">
                    Estimate: added motorcycles × (average historical monthly
                    contribution − per-motorcycle monthly cost). Acquisition,
                    ramp-up, financing, tax, and utilization are excluded.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Break-even calculator</CardTitle>
                  <CardDescription>
                    Enter assumptions; the ledger does not classify fixed costs
                    or contribution margins.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <form onSubmit={calculateBreakEven} className="space-y-3">
                    <label className="block text-sm">
                      Fixed monthly costs ({scenarioCurrency})
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={breakEvenCost}
                        onChange={(event) =>
                          setBreakEvenCost(event.target.value)
                        }
                        className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                      />
                    </label>
                    <label className="block text-sm">
                      Contribution margin (%)
                      <input
                        type="number"
                        min="0.01"
                        max="100"
                        step="0.01"
                        required
                        value={contributionMargin}
                        onChange={(event) =>
                          setContributionMargin(event.target.value)
                        }
                        className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                      />
                    </label>
                    <Button type="submit" variant="outline">
                      Calculate break-even
                    </Button>
                  </form>
                  {breakEvenAnswer && (
                    <p
                      role="status"
                      className="bg-muted rounded-lg p-3 text-sm"
                    >
                      {breakEvenAnswer}
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          </section>
        </>
      )}

      {canViewFinancials && (
        <Card>
          <CardHeader>
            <CardTitle>Motorcycles with negative contribution</CardTitle>
            <CardDescription>
              Flagged only when posted attributed operating expenses exceed
              recognized revenue in {lastMonthLabel}; missing attribution is not
              treated as a loss.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {underperformingMotorcycles.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No motorcycles with negative attributed contribution were
                identified for this month.
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {underperformingMotorcycles.map((motorcycle) => (
                  <li
                    key={`${motorcycle.motorcycle_id}-${motorcycle.currency}`}
                    className="rounded-lg border p-3"
                  >
                    <p className="font-medium">
                      {motorcycle.registration_number}
                    </p>
                    <p className="text-destructive mt-1 text-sm">
                      {formatMoney(
                        Number(motorcycle.net_operating_profit),
                        motorcycle.currency,
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {canViewFinancials && (
        <Card>
          <CardHeader>
            <CardTitle>Automation and delivery status</CardTitle>
            <CardDescription>
              In-app alert conditions are derived when this workspace refreshes.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground space-y-2 text-sm">
            <p>
              Daily missing-report, overdue-remittance, discrepancy, compliance,
              maintenance, outstanding-balance, and expense-spike alerts are
              available here when their source records and permissions allow.
            </p>
            <p>
              Email, SMS, push delivery, scheduled weekly/monthly digests, and
              stakeholder-specific reporting deadlines are not configured. Those
              require an approved delivery provider, schedules, recipient
              preferences, and explicit agreement due dates.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
