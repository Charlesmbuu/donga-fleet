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
  closingReportSchema,
  openingReportSchema,
  operationEntrySchema,
  paymentArrangementSchema,
} from "@/lib/validations/fleet";
import {
  formatDate,
  formatMoney,
  messageFromError,
  readRows,
} from "@/lib/fleet/types";

type DailyReport = {
  id: string;
  rider_id: string;
  motorcycle_id: string;
  report_date: string;
  currency: string;
  status: string;
  opening_odometer: number;
  opening_fuel_level: number;
  opening_condition: string;
  opening_faults: string | null;
  closing_odometer: number | null;
  total_collections: number | null;
  cash_collections: number | null;
  mpesa_collections: number | null;
  total_expenses: number | null;
  expected_remittance: number | null;
  actual_remittance: number | null;
  outstanding_balance: number | null;
  discrepancy_amount: number | null;
  declared_collections: number | null;
  declared_expenses: number | null;
  closing_notes: string | null;
  review_note: string | null;
};

type ActivityEntry = {
  id: string;
  report_id: string;
  entry_type: string;
  description: string;
  quantity: number;
  amount: number;
  currency: string;
  payment_method: string | null;
  expense_category: string | null;
  evidence_path: string | null;
  occurred_at: string;
};

type RiderRecord = {
  id: string;
  profile_id: string | null;
  full_name: string;
  status: string;
};

type AssignmentRecord = {
  rider_id: string;
  motorcycle_id: string;
  status: string;
};

type MotorcycleRecord = {
  id: string;
  registration_number: string;
  status: string;
  current_odometer_km: number;
};

type AgreementRecord = {
  id: string;
  rider_id: string;
  title: string;
  status: string;
  signed_at: string | null;
  document_path: string | null;
  effective_date: string;
  expiry_date: string | null;
};

type ArrangementRecord = {
  id: string;
  rider_id: string;
  agreement_id: string;
  frequency: string;
  method: string;
  fixed_amount: number | null;
  percentage_rate: number | null;
  percentage_basis: string | null;
  currency: string;
  weekly_due_weekday: number | null;
  effective_from: string;
  status: string;
};

type IdentityCandidate = {
  profile_id: string;
  email: string | null;
  display_name: string;
  linked_rider_id: string | null;
};

type AlertRecord = {
  rider_id: string;
  motorcycle_id: string | null;
  report_date: string;
  alert_type: string;
  description: string;
  amount: number | null;
  currency: string;
};

type MotorcycleActivity = {
  motorcycle_id: string;
  registration_number: string;
  report_date: string;
  rider_name: string;
  status: string;
  opening_odometer: number;
  closing_odometer: number | null;
  total_collections: number | null;
  total_expenses: number | null;
  currency: string;
};

type WorkspaceData = {
  reports: DailyReport[];
  entries: ActivityEntry[];
  riders: RiderRecord[];
  assignments: AssignmentRecord[];
  motorcycles: MotorcycleRecord[];
  agreements: AgreementRecord[];
  arrangements: ArrangementRecord[];
  identities: IdentityCandidate[];
  alerts: AlertRecord[];
  motorcycleActivity: MotorcycleActivity[];
};

const emptyData: WorkspaceData = {
  reports: [],
  entries: [],
  riders: [],
  assignments: [],
  motorcycles: [],
  agreements: [],
  arrangements: [],
  identities: [],
  alerts: [],
  motorcycleActivity: [],
};

function formText(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function weekdayName(day: number | null) {
  if (!day) return "weekly";
  return new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(
    new Date(2024, 0, day),
  );
}

export function DailyOperationsWorkspace({
  access,
}: {
  access: WorkspaceAccess;
}) {
  const { client, userId, organization } = access;
  const canManage = organization.permissions.includes("manage_riders");
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [entryType, setEntryType] = useState("collection");
  const [activityAmount, setActivityAmount] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const reportResult = await client
      .from("daily_operation_reports")
      .select("*")
      .eq("organization_id", organization.id)
      .order("report_date", { ascending: false })
      .limit(180);
    const reports = readRows<DailyReport>(reportResult);
    const reportIds = reports.map((report) => report.id);
    const [
      entriesResult,
      ridersResult,
      assignmentsResult,
      motorcyclesResult,
      agreementsResult,
      arrangementsResult,
      identitiesResult,
      alertsResult,
      activityResult,
    ] = await Promise.all([
      reportIds.length
        ? client
            .from("daily_operation_entries")
            .select("*")
            .eq("organization_id", organization.id)
            .in("report_id", reportIds)
            .order("occurred_at", { ascending: false })
            .limit(600)
        : Promise.resolve({ data: [], error: null }),
      client
        .from("riders")
        .select("id, profile_id, full_name, status")
        .eq("organization_id", organization.id),
      client
        .from("rider_assignments")
        .select("rider_id, motorcycle_id, status")
        .eq("organization_id", organization.id)
        .eq("status", "active"),
      client
        .from("motorcycles")
        .select("id, registration_number, status, current_odometer_km")
        .eq("organization_id", organization.id),
      client
        .from("rider_agreements")
        .select(
          "id, rider_id, title, status, signed_at, document_path, effective_date, expiry_date",
        )
        .eq("organization_id", organization.id)
        .order("effective_date", { ascending: false }),
      client
        .from("rider_payment_arrangements")
        .select("*")
        .eq("organization_id", organization.id)
        .order("effective_from", { ascending: false }),
      canManage
        ? client.rpc("list_rider_identity_candidates", {
            p_organization_id: organization.id,
          })
        : Promise.resolve({ data: [], error: null }),
      canManage
        ? client
            .from("daily_operations_alerts")
            .select("*")
            .eq("organization_id", organization.id)
            .order("report_date", { ascending: false })
            .limit(100)
        : Promise.resolve({ data: [], error: null }),
      canManage
        ? client
            .from("motorcycle_daily_activity")
            .select("*")
            .eq("organization_id", organization.id)
            .order("report_date", { ascending: false })
            .limit(60)
        : Promise.resolve({ data: [], error: null }),
    ]);

    setData({
      reports,
      entries: readRows<ActivityEntry>(entriesResult),
      riders: readRows<RiderRecord>(ridersResult),
      assignments: readRows<AssignmentRecord>(assignmentsResult),
      motorcycles: readRows<MotorcycleRecord>(motorcyclesResult),
      agreements: readRows<AgreementRecord>(agreementsResult),
      arrangements: readRows<ArrangementRecord>(arrangementsResult),
      identities: readRows<IdentityCandidate>(identitiesResult),
      alerts: readRows<AlertRecord>(alertsResult),
      motorcycleActivity: readRows<MotorcycleActivity>(activityResult),
    });
  }, [canManage, client, organization.id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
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

  async function startShift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = openingReportSchema.safeParse({
      reportDate: formText(values, "reportDate"),
      currency: formText(values, "currency").toUpperCase(),
      openingOdometer: formText(values, "openingOdometer"),
      openingFuelLevel: formText(values, "openingFuelLevel"),
      openingCondition: formText(values, "openingCondition"),
      openingFaults: formText(values, "openingFaults"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the opening details.");
      return;
    }

    await mutate(async () => {
      const result = await client.rpc("start_daily_operation_report", {
        p_organization_id: organization.id,
        p_report_date: parsed.data.reportDate,
        p_opening_odometer: parsed.data.openingOdometer,
        p_opening_fuel_level: parsed.data.openingFuelLevel,
        p_opening_condition: parsed.data.openingCondition,
        p_opening_faults: parsed.data.openingFaults || null,
        p_currency: parsed.data.currency,
      });
      if (result.error) throw new Error(result.error.message);
    }, "Shift opening recorded.");
  }

  async function addActivity(
    event: FormEvent<HTMLFormElement>,
    report: DailyReport,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = operationEntrySchema.safeParse({
      entryType: formText(values, "entryType"),
      description: formText(values, "description"),
      quantity: formText(values, "quantity"),
      amount: formText(values, "amount"),
      paymentMethod: formText(values, "paymentMethod"),
      expenseCategory: formText(values, "expenseCategory"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the activity details.",
      );
      return;
    }
    const file = values.get("evidence");
    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "text/plain",
    ];
    if (
      file instanceof File &&
      file.size > 0 &&
      (!allowedTypes.includes(file.type) || file.size > 20 * 1024 * 1024)
    ) {
      setError("Evidence must be a PDF, JPEG, PNG, or text file under 20 MB.");
      return;
    }

    await mutate(async () => {
      let evidencePath: string | null = null;
      if (file instanceof File && file.size > 0) {
        const safeName = file.name
          .normalize("NFKC")
          .replace(/[^a-zA-Z0-9._-]/g, "_")
          .slice(-100);
        evidencePath = `${organization.id}/daily-operations/${report.id}/${crypto.randomUUID()}-${safeName}`;
        const upload = await client.storage
          .from("organization-documents")
          .upload(evidencePath, file, {
            contentType: file.type,
            upsert: false,
          });
        if (upload.error) throw new Error(upload.error.message);
      }

      const entry = parsed.data;
      const result = await client.from("daily_operation_entries").insert({
        organization_id: organization.id,
        report_id: report.id,
        entry_type: entry.entryType,
        description: entry.description,
        quantity: entry.quantity,
        amount: entry.amount,
        currency: report.currency.trim(),
        payment_method:
          entry.entryType === "collection" ? entry.paymentMethod : null,
        expense_category:
          entry.entryType === "expense" ? entry.expenseCategory : null,
        evidence_path: evidencePath,
        created_by: userId,
      });
      if (result.error) {
        if (evidencePath) {
          const cleanup = await client.storage
            .from("organization-documents")
            .remove([evidencePath]);
          if (cleanup.error) {
            throw new Error(
              `${result.error.message}. Evidence cleanup failed: ${cleanup.error.message}`,
            );
          }
        }
        throw new Error(result.error.message);
      }
      form.reset();
      setEntryType("collection");
      setActivityAmount("");
    }, "Activity recorded.");
  }

  async function submitClosing(
    event: FormEvent<HTMLFormElement>,
    report: DailyReport,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = closingReportSchema.safeParse({
      openingOdometer: formText(values, "openingOdometer"),
      openingFuelLevel: formText(values, "openingFuelLevel"),
      openingCondition: formText(values, "openingCondition"),
      openingFaults: formText(values, "openingFaults"),
      closingOdometer: formText(values, "closingOdometer"),
      declaredCollections: formText(values, "declaredCollections"),
      declaredExpenses: formText(values, "declaredExpenses"),
      actualRemittance: formText(values, "actualRemittance"),
      closingNotes: formText(values, "closingNotes"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the closing details.");
      return;
    }

    await mutate(async () => {
      const result = await client.rpc("submit_daily_operation_report", {
        p_organization_id: organization.id,
        p_report_id: report.id,
        p_opening_odometer: parsed.data.openingOdometer,
        p_opening_fuel_level: parsed.data.openingFuelLevel,
        p_opening_condition: parsed.data.openingCondition,
        p_opening_faults: parsed.data.openingFaults || null,
        p_closing_odometer: parsed.data.closingOdometer,
        p_declared_collections: parsed.data.declaredCollections,
        p_declared_expenses: parsed.data.declaredExpenses,
        p_actual_remittance: parsed.data.actualRemittance,
        p_closing_notes: parsed.data.closingNotes || null,
      });
      if (result.error) throw new Error(result.error.message);
    }, "Daily report submitted for manager review.");
  }

  async function removeActivity(entry: ActivityEntry) {
    if (!window.confirm("Remove this activity entry from the open report?")) {
      return;
    }
    await mutate(async () => {
      const result = await client
        .from("daily_operation_entries")
        .delete()
        .eq("id", entry.id)
        .eq("organization_id", organization.id);
      if (result.error) throw new Error(result.error.message);
      if (entry.evidence_path) {
        const cleanup = await client.storage
          .from("organization-documents")
          .remove([entry.evidence_path]);
        if (cleanup.error) {
          throw new Error(
            `Activity entry was removed, but its evidence file could not be deleted: ${cleanup.error.message}`,
          );
        }
      }
    }, "Activity entry removed.");
  }

  async function openEvidence(path: string) {
    const preview = window.open("about:blank", "_blank");
    if (!preview) {
      setError("Allow pop-ups to open private report evidence.");
      return;
    }
    preview.opener = null;
    const { data: signedUrl, error: signedUrlError } = await client.storage
      .from("organization-documents")
      .createSignedUrl(path, 300);
    if (signedUrlError) {
      preview.close();
      setError(signedUrlError.message);
      return;
    }
    preview.location.assign(signedUrl.signedUrl);
  }

  async function reviewReport(
    report: DailyReport,
    decision: "approve" | "reject",
  ) {
    if (
      !window.confirm(
        decision === "approve"
          ? "Approve this report? Approved records cannot be edited."
          : "Return this report? The rider will need to correct and resubmit it.",
      )
    ) {
      return;
    }
    await mutate(
      async () => {
        const result = await client.rpc("review_daily_operation_report", {
          p_organization_id: organization.id,
          p_report_id: report.id,
          p_decision: decision,
          p_review_note: reviewNotes[report.id]?.trim() || null,
        });
        if (result.error) throw new Error(result.error.message);
        setReviewNotes((current) => ({ ...current, [report.id]: "" }));
      },
      decision === "approve"
        ? "Daily report approved."
        : "Report returned for correction.",
    );
  }

  async function linkRider(event: FormEvent<HTMLFormElement>, riderId: string) {
    event.preventDefault();
    const profileId = formText(new FormData(event.currentTarget), "profileId");
    if (!profileId) {
      setError("Select an active organization account.");
      return;
    }
    await mutate(async () => {
      const result = await client.rpc("link_rider_identity", {
        p_organization_id: organization.id,
        p_rider_id: riderId,
        p_profile_id: profileId,
      });
      if (result.error) throw new Error(result.error.message);
    }, "Rider account linked.");
  }

  async function saveArrangement(
    event: FormEvent<HTMLFormElement>,
    riderId: string,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = paymentArrangementSchema.safeParse({
      agreementId: formText(values, "agreementId"),
      frequency: formText(values, "frequency"),
      method: formText(values, "method"),
      fixedAmount: formText(values, "fixedAmount"),
      percentageRate: formText(values, "percentageRate"),
      percentageBasis: formText(values, "percentageBasis"),
      currency: formText(values, "currency").toUpperCase(),
      weeklyDueWeekday: formText(values, "weeklyDueWeekday"),
      effectiveFrom: formText(values, "effectiveFrom"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the signed payment terms.",
      );
      return;
    }
    const arrangement = parsed.data;
    await mutate(async () => {
      const result = await client.rpc("replace_rider_payment_arrangement", {
        p_organization_id: organization.id,
        p_rider_id: riderId,
        p_agreement_id: arrangement.agreementId,
        p_frequency: arrangement.frequency,
        p_method: arrangement.method,
        p_fixed_amount:
          arrangement.method === "fixed" ? arrangement.fixedAmount : null,
        p_percentage_rate:
          arrangement.method === "percentage"
            ? arrangement.percentageRate
            : null,
        p_percentage_basis:
          arrangement.method === "percentage"
            ? arrangement.percentageBasis
            : null,
        p_currency: arrangement.currency,
        p_weekly_due_weekday:
          arrangement.frequency === "weekly"
            ? (arrangement.weeklyDueWeekday ?? null)
            : null,
        p_effective_from: arrangement.effectiveFrom,
      });
      if (result.error) throw new Error(result.error.message);
      form.reset();
    }, "Signed payment arrangement saved.");
  }

  const activeRider = useMemo(
    () =>
      data.riders.find(
        (rider) => rider.profile_id === userId && rider.status === "active",
      ),
    [data.riders, userId],
  );
  const activeAssignment = data.assignments.find(
    (assignment) => assignment.rider_id === activeRider?.id,
  );
  const activeMotorcycle = data.motorcycles.find(
    (motorcycle) => motorcycle.id === activeAssignment?.motorcycle_id,
  );
  const activeArrangement = data.arrangements.find(
    (arrangement) =>
      arrangement.rider_id === activeRider?.id &&
      arrangement.status === "active" &&
      arrangement.effective_from <= localDate(),
  );
  const editableReport = data.reports.find(
    (report) =>
      report.rider_id === activeRider?.id &&
      ["open", "rejected"].includes(report.status),
  );
  const riderReports = data.reports.filter(
    (report) => report.rider_id === activeRider?.id,
  );
  const submittedReports = data.reports.filter(
    (report) => report.status === "submitted",
  );
  const entriesByReport = useMemo(() => {
    return data.entries.reduce<Record<string, ActivityEntry[]>>(
      (grouped, entry) => {
        (grouped[entry.report_id] ??= []).push(entry);
        return grouped;
      },
      {},
    );
  }, [data.entries]);

  if (loading) {
    return (
      <p className="text-muted-foreground py-8 text-sm" role="status">
        Loading daily operations…
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <p
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-xl border p-3 text-sm"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
          role="status"
        >
          {notice}
        </p>
      )}

      {activeRider && (
        <RiderDailyWorkflow
          rider={activeRider}
          motorcycle={activeMotorcycle}
          arrangement={activeArrangement}
          report={editableReport}
          reports={riderReports}
          entriesByReport={entriesByReport}
          pending={pending}
          onStart={startShift}
          onAddActivity={addActivity}
          onSubmitClosing={submitClosing}
          onRemoveActivity={removeActivity}
          onOpenEvidence={openEvidence}
          entryType={entryType}
          setEntryType={setEntryType}
          activityAmount={activityAmount}
          setActivityAmount={setActivityAmount}
        />
      )}

      {canManage && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard
              label="Awaiting review"
              value={submittedReports.length}
            />
            <SummaryCard
              label="Operational alerts"
              value={data.alerts.length}
            />
            <SummaryCard label="Reports recorded" value={data.reports.length} />
          </div>
          <FormSection
            title="Review and approve reports"
            description="Check activity, declared totals, remittance, and discrepancies. Notes are required when approving a report with a discrepancy or unknown remittance terms."
          >
            {submittedReports.length === 0 ? (
              <EmptyMessage text="No submitted daily reports are awaiting review." />
            ) : (
              <div className="space-y-4">
                {submittedReports.map((report) => {
                  const rider = data.riders.find(
                    (item) => item.id === report.rider_id,
                  );
                  const motorcycle = data.motorcycles.find(
                    (item) => item.id === report.motorcycle_id,
                  );
                  return (
                    <article key={report.id} className="rounded-xl border p-4">
                      <div className="flex flex-col justify-between gap-2 sm:flex-row">
                        <div>
                          <h3 className="font-semibold">
                            {rider?.full_name ?? "Rider"} ·{" "}
                            {motorcycle?.registration_number ?? "Motorcycle"}
                          </h3>
                          <p className="text-muted-foreground text-sm">
                            {formatDate(report.report_date)} · submitted for
                            review
                          </p>
                        </div>
                        <StatusBadge status={report.status} />
                      </div>
                      <ReportTotals report={report} />
                      <p className="mt-3 text-sm">
                        Odometer {report.opening_odometer.toLocaleString()} →{" "}
                        {report.closing_odometer?.toLocaleString() ?? "—"} km ·{" "}
                        Discrepancy{" "}
                        {formatMoney(
                          Number(report.discrepancy_amount ?? 0),
                          report.currency,
                        )}{" "}
                        · Outstanding{" "}
                        {report.outstanding_balance === null
                          ? "unknown (no signed terms)"
                          : formatMoney(
                              Number(report.outstanding_balance),
                              report.currency,
                            )}
                      </p>
                      <p className="mt-2 text-sm">
                        Opening condition:{" "}
                        {report.opening_condition.replaceAll("_", " ")}
                        {report.opening_faults
                          ? ` · Faults: ${report.opening_faults}`
                          : ""}
                      </p>
                      {report.closing_notes && (
                        <p className="mt-1 text-sm">
                          Rider closing note: {report.closing_notes}
                        </p>
                      )}
                      <EntryList
                        entries={entriesByReport[report.id] ?? []}
                        editable={false}
                        onOpenEvidence={openEvidence}
                      />
                      <FormField label="Review note" className="mt-4">
                        <TextArea
                          value={reviewNotes[report.id] ?? ""}
                          onChange={(event) =>
                            setReviewNotes((current) => ({
                              ...current,
                              [report.id]: event.target.value,
                            }))
                          }
                          maxLength={2000}
                        />
                      </FormField>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          disabled={pending}
                          onClick={() => void reviewReport(report, "approve")}
                        >
                          Approve report
                        </Button>
                        <Button
                          variant="outline"
                          disabled={pending}
                          onClick={() => void reviewReport(report, "reject")}
                        >
                          Return for correction
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </FormSection>

          <FormSection
            title="Rider identity and signed payment terms"
            description="Link an active organization account to the correct rider. Configure daily or weekly fixed or percentage terms only from an active, signed rider agreement."
          >
            {data.riders.filter((rider) => rider.status !== "archived")
              .length === 0 ? (
              <EmptyMessage text="Register riders before configuring daily operations." />
            ) : (
              <div className="space-y-4">
                {data.riders
                  .filter((rider) => rider.status !== "archived")
                  .map((rider) => {
                    const arrangement = data.arrangements.find(
                      (item) =>
                        item.rider_id === rider.id && item.status === "active",
                    );
                    const riderAgreements = data.agreements.filter(
                      (agreement) =>
                        agreement.rider_id === rider.id &&
                        agreement.status === "active" &&
                        agreement.signed_at &&
                        agreement.document_path &&
                        (!agreement.expiry_date ||
                          agreement.expiry_date >= localDate()),
                    );
                    const selectedAgreement =
                      riderAgreements.find(
                        (agreement) =>
                          agreement.id === arrangement?.agreement_id,
                      ) ?? riderAgreements[0];
                    const effectiveFromDefault =
                      arrangement?.effective_from ??
                      (selectedAgreement &&
                      selectedAgreement.effective_date > localDate()
                        ? selectedAgreement.effective_date
                        : localDate());
                    const candidates = data.identities.filter(
                      (candidate) =>
                        !candidate.linked_rider_id ||
                        candidate.linked_rider_id === rider.id,
                    );
                    return (
                      <article key={rider.id} className="rounded-xl border p-4">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row">
                          <div>
                            <h3 className="font-semibold">{rider.full_name}</h3>
                            <p className="text-muted-foreground text-sm">
                              {rider.profile_id
                                ? "Rider account linked"
                                : "No rider account linked"}
                            </p>
                          </div>
                          {arrangement && (
                            <p className="text-sm">
                              Current terms: {arrangement.frequency}{" "}
                              {arrangement.method === "fixed"
                                ? formatMoney(
                                    Number(arrangement.fixed_amount),
                                    arrangement.currency,
                                  )
                                : `${arrangement.percentage_rate}% of ${arrangement.percentage_basis?.replaceAll("_", " ")}`}{" "}
                              · effective{" "}
                              {formatDate(arrangement.effective_from)}
                            </p>
                          )}
                        </div>
                        {!rider.profile_id && (
                          <form
                            className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]"
                            onSubmit={(event) =>
                              void linkRider(event, rider.id)
                            }
                          >
                            <FormField label="Active organization account">
                              <SelectInput
                                name="profileId"
                                required
                                defaultValue=""
                              >
                                <option value="">
                                  Select a member account
                                </option>
                                {candidates
                                  .filter(
                                    (candidate) => !candidate.linked_rider_id,
                                  )
                                  .map((candidate) => (
                                    <option
                                      key={candidate.profile_id}
                                      value={candidate.profile_id}
                                    >
                                      {candidate.display_name}
                                      {candidate.email
                                        ? ` · ${candidate.email}`
                                        : ""}
                                    </option>
                                  ))}
                              </SelectInput>
                            </FormField>
                            <div className="flex items-end">
                              <Button
                                type="submit"
                                disabled={
                                  pending ||
                                  candidates.every(
                                    (candidate) => candidate.linked_rider_id,
                                  )
                                }
                              >
                                Link rider account
                              </Button>
                            </div>
                          </form>
                        )}
                        <details className="mt-4 border-t pt-3">
                          <summary className="cursor-pointer text-sm font-medium">
                            Configure signed payment terms
                          </summary>
                          {riderAgreements.length === 0 ? (
                            <p className="text-muted-foreground mt-3 text-sm">
                              Record an active agreement with its signed date
                              and private signed_agreement document in Rider
                              Management first.
                            </p>
                          ) : (
                            <form
                              key={`${rider.id}-${arrangement?.id ?? "new"}`}
                              className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                              onSubmit={(event) =>
                                void saveArrangement(event, rider.id)
                              }
                            >
                              <FormField label="Signed active agreement">
                                <SelectInput
                                  name="agreementId"
                                  required
                                  defaultValue={selectedAgreement?.id ?? ""}
                                >
                                  <option value="">Select agreement</option>
                                  {riderAgreements.map((agreement) => (
                                    <option
                                      key={agreement.id}
                                      value={agreement.id}
                                    >
                                      {agreement.title} · signed{" "}
                                      {formatDate(agreement.signed_at)}
                                    </option>
                                  ))}
                                </SelectInput>
                              </FormField>
                              <FormField label="Payment frequency">
                                <SelectInput
                                  name="frequency"
                                  defaultValue={
                                    arrangement?.frequency ?? "daily"
                                  }
                                >
                                  <option value="daily">Daily</option>
                                  <option value="weekly">Weekly</option>
                                </SelectInput>
                              </FormField>
                              <FormField label="Calculation">
                                <SelectInput
                                  name="method"
                                  defaultValue={arrangement?.method ?? "fixed"}
                                >
                                  <option value="fixed">Fixed amount</option>
                                  <option value="percentage">Percentage</option>
                                </SelectInput>
                              </FormField>
                              <FormField label="Fixed amount">
                                <TextInput
                                  name="fixedAmount"
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  defaultValue={arrangement?.fixed_amount ?? ""}
                                />
                              </FormField>
                              <FormField label="Percentage rate">
                                <TextInput
                                  name="percentageRate"
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.01"
                                  defaultValue={
                                    arrangement?.percentage_rate ?? ""
                                  }
                                />
                              </FormField>
                              <FormField label="Percentage basis">
                                <SelectInput
                                  name="percentageBasis"
                                  defaultValue={
                                    arrangement?.percentage_basis ??
                                    "collections"
                                  }
                                >
                                  <option value="collections">
                                    Collections
                                  </option>
                                  <option value="collections_less_expenses">
                                    Collections less expenses
                                  </option>
                                </SelectInput>
                              </FormField>
                              <FormField label="Currency">
                                <TextInput
                                  name="currency"
                                  minLength={3}
                                  maxLength={3}
                                  defaultValue={
                                    arrangement?.currency.trim() ?? "KES"
                                  }
                                  required
                                />
                              </FormField>
                              <FormField label="Weekly due day">
                                <SelectInput
                                  name="weeklyDueWeekday"
                                  defaultValue={
                                    arrangement?.weekly_due_weekday ?? ""
                                  }
                                >
                                  <option value="">Choose day</option>
                                  {Array.from({ length: 7 }, (_, index) => (
                                    <option key={index + 1} value={index + 1}>
                                      {weekdayName(index + 1)}
                                    </option>
                                  ))}
                                </SelectInput>
                              </FormField>
                              <FormField label="Effective from">
                                <TextInput
                                  name="effectiveFrom"
                                  type="date"
                                  defaultValue={effectiveFromDefault}
                                  required
                                />
                              </FormField>
                              <div className="flex items-end">
                                <Button type="submit" disabled={pending}>
                                  Save arrangement
                                </Button>
                              </div>
                            </form>
                          )}
                        </details>
                      </article>
                    );
                  })}
              </div>
            )}
          </FormSection>

          <div className="grid gap-4 xl:grid-cols-2">
            <FormSection title="Missing reports and overdue remittances">
              {data.alerts.length === 0 ? (
                <EmptyMessage text="No missing-report or overdue-remittance alerts are currently recorded." />
              ) : (
                <div className="divide-y">
                  {data.alerts.map((alert, index) => {
                    const rider = data.riders.find(
                      (item) => item.id === alert.rider_id,
                    );
                    return (
                      <div
                        key={`${alert.alert_type}-${alert.rider_id}-${alert.report_date}-${index}`}
                        className="py-3"
                      >
                        <p className="font-medium">
                          {rider?.full_name ?? "Rider"} · {alert.description}
                        </p>
                        <p className="text-muted-foreground text-sm">
                          {formatDate(alert.report_date)}
                          {alert.amount === null
                            ? ""
                            : ` · ${formatMoney(Number(alert.amount), alert.currency)}`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </FormSection>
            <FormSection title="Recent motorcycle activity">
              {data.motorcycleActivity.length === 0 ? (
                <EmptyMessage text="Motorcycle summaries will appear after reports are submitted." />
              ) : (
                <div className="divide-y">
                  {data.motorcycleActivity.slice(0, 12).map((item, index) => (
                    <div
                      key={`${item.motorcycle_id}-${item.report_date}-${index}`}
                      className="py-3"
                    >
                      <p className="font-medium">
                        {item.registration_number} · {item.rider_name}
                      </p>
                      <p className="text-muted-foreground text-sm">
                        {formatDate(item.report_date)} · {item.status} ·{" "}
                        {item.opening_odometer.toLocaleString()} →{" "}
                        {item.closing_odometer?.toLocaleString() ?? "—"} km
                      </p>
                      <p className="text-sm">
                        Collections{" "}
                        {formatMoney(
                          Number(item.total_collections ?? 0),
                          item.currency,
                        )}{" "}
                        · Expenses{" "}
                        {formatMoney(
                          Number(item.total_expenses ?? 0),
                          item.currency,
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </FormSection>
          </div>
        </>
      )}
    </div>
  );
}

function RiderDailyWorkflow({
  rider,
  motorcycle,
  arrangement,
  report,
  reports,
  entriesByReport,
  pending,
  onStart,
  onAddActivity,
  onSubmitClosing,
  onRemoveActivity,
  onOpenEvidence,
  entryType,
  setEntryType,
  activityAmount,
  setActivityAmount,
}: {
  rider: RiderRecord | undefined;
  motorcycle: MotorcycleRecord | undefined;
  arrangement: ArrangementRecord | undefined;
  report: DailyReport | undefined;
  reports: DailyReport[];
  entriesByReport: Record<string, ActivityEntry[]>;
  pending: boolean;
  onStart: (event: FormEvent<HTMLFormElement>) => void;
  onAddActivity: (
    event: FormEvent<HTMLFormElement>,
    report: DailyReport,
  ) => void;
  onSubmitClosing: (
    event: FormEvent<HTMLFormElement>,
    report: DailyReport,
  ) => void;
  onRemoveActivity: (entry: ActivityEntry) => void;
  onOpenEvidence: (path: string) => void;
  entryType: string;
  setEntryType: (type: string) => void;
  activityAmount: string;
  setActivityAmount: (amount: string) => void;
}) {
  if (!rider) {
    return (
      <FormSection title="Rider daily workflow">
        <EmptyMessage text="This account is not linked to an active rider profile. Ask an organization manager to link your account in Daily Operations." />
      </FormSection>
    );
  }

  const entries = report ? (entriesByReport[report.id] ?? []) : [];
  const totalCollections = entries
    .filter((entry) => entry.entry_type === "collection")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);
  const totalExpenses = entries
    .filter((entry) => entry.entry_type === "expense")
    .reduce((sum, entry) => sum + Number(entry.amount), 0);

  return (
    <>
      <FormSection title={`Welcome, ${rider.full_name}`}>
        <p className="text-sm">
          Assigned motorcycle:{" "}
          <strong>
            {motorcycle?.registration_number ??
              "No operational motorcycle assigned"}
          </strong>
        </p>
        {report ? (
          <>
            <p className="text-muted-foreground mt-1 text-sm">
              {formatDate(report.report_date)} ·{" "}
              {report.status.replaceAll("_", " ")} · opening odometer{" "}
              {report.opening_odometer.toLocaleString()} km
            </p>
            {report.status === "rejected" && report.review_note && (
              <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                Manager correction request: {report.review_note}
              </p>
            )}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <SummaryCard
                label="Collections recorded"
                value={totalCollections}
                currency={report.currency}
              />
              <SummaryCard
                label="Expenses recorded"
                value={totalExpenses}
                currency={report.currency}
              />
            </div>
          </>
        ) : (
          <p className="text-muted-foreground mt-1 text-sm">
            Record your identity, motorcycle condition, odometer, and fuel level
            before starting the shift.
          </p>
        )}
      </FormSection>

      {!report && (
        <FormSection title="Open shift">
          {!motorcycle ? (
            <EmptyMessage text="An active motorcycle assignment is required to open a shift. Contact your manager." />
          ) : (
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={onStart}>
              <FormField label="Report date">
                <TextInput
                  name="reportDate"
                  type="date"
                  defaultValue={localDate()}
                  required
                />
              </FormField>
              <FormField label="Opening odometer (km)">
                <TextInput
                  name="openingOdometer"
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={motorcycle.current_odometer_km}
                  required
                />
              </FormField>
              <FormField label="Report currency">
                <TextInput
                  name="currency"
                  minLength={3}
                  maxLength={3}
                  defaultValue={arrangement?.currency.trim() ?? "KES"}
                  required
                />
              </FormField>
              <FormField label="Fuel level (%)">
                <TextInput
                  name="openingFuelLevel"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  required
                />
              </FormField>
              <FormField label="Motorcycle condition">
                <SelectInput name="openingCondition">
                  <option value="good">Good</option>
                  <option value="minor_faults">Minor faults</option>
                  <option value="unsafe">Unsafe to operate</option>
                </SelectInput>
              </FormField>
              <p className="text-muted-foreground self-end text-sm sm:pb-2">
                Do not operate an unsafe motorcycle. Contact your manager if a
                serious fault is found.
              </p>
              <FormField
                label="Existing faults or safety notes"
                className="sm:col-span-2"
              >
                <TextArea name="openingFaults" maxLength={2000} />
              </FormField>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={pending}>
                  Start shift
                </Button>
              </div>
            </form>
          )}
        </FormSection>
      )}

      {report && ["open", "rejected"].includes(report.status) && (
        <>
          <FormSection
            title="Daily activity"
            description="Record trip/service activity, collections, expenses, and optional supporting evidence as they happen."
          >
            <form
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
              onSubmit={(event) => onAddActivity(event, report)}
            >
              <FormField label="Activity type">
                <SelectInput
                  name="entryType"
                  value={entryType}
                  onChange={(event) => {
                    const nextType = event.target.value;
                    setEntryType(nextType);
                    setActivityAmount(
                      ["trip", "service"].includes(nextType) ? "0" : "",
                    );
                  }}
                >
                  <option value="collection">Collection</option>
                  <option value="expense">Expense</option>
                  <option value="trip">Trip</option>
                  <option value="service">Service activity</option>
                </SelectInput>
              </FormField>
              <FormField label="Description">
                <TextInput
                  name="description"
                  minLength={2}
                  maxLength={1000}
                  required
                />
              </FormField>
              <FormField label="Quantity">
                <TextInput
                  name="quantity"
                  type="number"
                  min="1"
                  max="10000"
                  step="1"
                  defaultValue="1"
                  required
                />
              </FormField>
              <FormField label={`Amount (${report.currency.trim()})`}>
                <TextInput
                  name="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={activityAmount}
                  onChange={(event) => setActivityAmount(event.target.value)}
                  required
                />
              </FormField>
              {entryType === "collection" && (
                <FormField label="Collection method">
                  <SelectInput name="paymentMethod" required>
                    <option value="cash">Cash</option>
                    <option value="mpesa">M-Pesa</option>
                    <option value="other">Other</option>
                  </SelectInput>
                </FormField>
              )}
              {entryType === "expense" && (
                <FormField label="Expense category">
                  <SelectInput name="expenseCategory" required>
                    <option value="fuel">Fuel</option>
                    <option value="repair">Repair</option>
                    <option value="other">Other</option>
                  </SelectInput>
                </FormField>
              )}
              <FormField label="Evidence (optional)">
                <TextInput
                  name="evidence"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.txt,application/pdf,image/jpeg,image/png,text/plain"
                  className="h-auto min-h-10 py-2"
                />
              </FormField>
              <div className="flex items-end">
                <Button type="submit" disabled={pending}>
                  Add activity
                </Button>
              </div>
            </form>
            <EntryList
              entries={entries}
              editable
              onRemove={onRemoveActivity}
              onOpenEvidence={onOpenEvidence}
            />
          </FormSection>

          <FormSection
            title="Close and submit shift"
            description="Totals are calculated from the activity entries. Declarations remain separate so the system can flag any difference."
          >
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(event) => onSubmitClosing(event, report)}
            >
              <FormField label="Opening odometer (km)">
                <TextInput
                  name="openingOdometer"
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={report.opening_odometer}
                  required
                />
              </FormField>
              <FormField label="Opening fuel level (%)">
                <TextInput
                  name="openingFuelLevel"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  defaultValue={report.opening_fuel_level}
                  required
                />
              </FormField>
              <FormField label="Opening condition">
                <SelectInput
                  name="openingCondition"
                  defaultValue={report.opening_condition}
                >
                  <option value="good">Good</option>
                  <option value="minor_faults">Minor faults</option>
                  <option value="unsafe">Unsafe to operate</option>
                </SelectInput>
              </FormField>
              <FormField label="Opening faults">
                <TextInput
                  name="openingFaults"
                  maxLength={2000}
                  defaultValue={report.opening_faults ?? ""}
                />
              </FormField>
              <FormField label="Closing odometer (km)">
                <TextInput
                  name="closingOdometer"
                  type="number"
                  min={report.opening_odometer}
                  step="1"
                  required
                />
              </FormField>
              <FormField
                label={`Declared collections (${report.currency.trim()})`}
              >
                <TextInput
                  name="declaredCollections"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={report.declared_collections ?? totalCollections}
                  required
                />
              </FormField>
              <FormField
                label={`Declared expenses (${report.currency.trim()})`}
              >
                <TextInput
                  name="declaredExpenses"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={report.declared_expenses ?? totalExpenses}
                  required
                />
              </FormField>
              <FormField
                label={`Actual remittance (${report.currency.trim()})`}
              >
                <TextInput
                  name="actualRemittance"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={report.actual_remittance ?? ""}
                  required
                />
              </FormField>
              <FormField label="Closing notes" className="sm:col-span-2">
                <TextArea name="closingNotes" maxLength={2000} />
              </FormField>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={pending}>
                  Submit daily report
                </Button>
              </div>
            </form>
          </FormSection>
        </>
      )}

      <FormSection title="Daily statements">
        {reports.length === 0 ? (
          <EmptyMessage text="No daily reports have been recorded for this rider." />
        ) : (
          <div className="divide-y">
            {reports.map((item) => (
              <div key={item.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{formatDate(item.report_date)}</p>
                  <StatusBadge status={item.status} />
                </div>
                <ReportTotals report={item} />
                {item.review_note && (
                  <p className="text-muted-foreground mt-1 text-sm">
                    Manager note: {item.review_note}
                  </p>
                )}
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm">
                    View activity and evidence
                  </summary>
                  <EntryList
                    entries={entriesByReport[item.id] ?? []}
                    editable={false}
                    onOpenEvidence={onOpenEvidence}
                  />
                </details>
              </div>
            ))}
          </div>
        )}
      </FormSection>
    </>
  );
}

function ReportTotals({ report }: { report: DailyReport }) {
  return (
    <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <p>
        Collections:{" "}
        {formatMoney(Number(report.total_collections ?? 0), report.currency)}
      </p>
      <p>
        Cash / M-Pesa:{" "}
        {formatMoney(Number(report.cash_collections ?? 0), report.currency)} /{" "}
        {formatMoney(Number(report.mpesa_collections ?? 0), report.currency)}
      </p>
      <p>
        Expenses:{" "}
        {formatMoney(Number(report.total_expenses ?? 0), report.currency)}
      </p>
      <p>
        Remitted:{" "}
        {formatMoney(Number(report.actual_remittance ?? 0), report.currency)} ·
        expected{" "}
        {report.expected_remittance === null
          ? "unknown"
          : formatMoney(Number(report.expected_remittance), report.currency)}
      </p>
    </div>
  );
}

function EntryList({
  entries,
  editable,
  onRemove,
  onOpenEvidence,
}: {
  entries: ActivityEntry[];
  editable: boolean;
  onRemove?: (entry: ActivityEntry) => void;
  onOpenEvidence: (path: string) => void;
}) {
  if (entries.length === 0) {
    return (
      <p className="text-muted-foreground mt-4 text-sm">
        No activity entries recorded yet.
      </p>
    );
  }
  return (
    <div className="mt-4 divide-y rounded-lg border px-3">
      {entries.map((entry) => (
        <div
          key={entry.id}
          className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
        >
          <div>
            <p className="font-medium">
              {entry.entry_type} · {entry.description}
            </p>
            <p className="text-muted-foreground text-xs">
              {entry.quantity > 1 ? `${entry.quantity} · ` : ""}
              {entry.payment_method ??
                entry.expense_category ??
                "activity"} ·{" "}
              {formatMoney(Number(entry.amount), entry.currency)} ·{" "}
              {new Date(entry.occurred_at).toLocaleString()}
            </p>
          </div>
          <div className="flex gap-2">
            {entry.evidence_path && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onOpenEvidence(entry.evidence_path!)}
              >
                View evidence
              </Button>
            )}
            {editable && onRemove && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onRemove(entry)}
              >
                Remove
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  currency,
}: {
  label: string;
  value: number;
  currency?: string;
}) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="mt-1 text-xl font-semibold">
        {currency ? formatMoney(value, currency) : value.toLocaleString()}
      </p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "approved" || status === "active"
      ? "bg-emerald-50 text-emerald-800"
      : status === "rejected" || status === "unsafe"
        ? "bg-rose-50 text-rose-800"
        : "bg-amber-50 text-amber-800";
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

function EmptyMessage({ text }: { text: string }) {
  return (
    <p className="text-muted-foreground rounded-lg border border-dashed p-5 text-sm">
      {text}
    </p>
  );
}
