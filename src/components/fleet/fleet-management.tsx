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
  complianceSchema,
  maintenanceSchema,
  motorcycleSchema,
  ownershipSchema,
} from "@/lib/validations/fleet";
import {
  formatDate,
  formatMoney,
  messageFromError,
  readRows,
  type Assignment,
  type ComplianceRecord,
  type MaintenanceRecord,
  type Motorcycle,
  type OdometerReading,
  type OwnershipRecord,
  type Rider,
  type Stakeholder,
} from "@/lib/fleet/types";

type FleetData = {
  motorcycles: Motorcycle[];
  riders: Rider[];
  stakeholders: Stakeholder[];
  assignments: Assignment[];
  ownership: OwnershipRecord[];
  readings: OdometerReading[];
  maintenance: MaintenanceRecord[];
  compliance: ComplianceRecord[];
};

const emptyData: FleetData = {
  motorcycles: [],
  riders: [],
  stakeholders: [],
  assignments: [],
  ownership: [],
  readings: [],
  maintenance: [],
  compliance: [],
};

const motorcycleStatuses = [
  "active",
  "maintenance",
  "idle",
  "retired",
  "lost",
  "archived",
] as const;

function formText(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function isError(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
}

export function FleetManagement({ access }: { access: WorkspaceAccess }) {
  const { client, organization } = access;
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<Motorcycle | null>(null);
  const canManageFleet = organization.permissions.includes("manage_fleet");
  const canManageRiders = organization.permissions.includes("manage_riders");
  const canManageStakeholders = organization.permissions.includes(
    "manage_stakeholders",
  );

  const load = useCallback(async () => {
    const orgId = organization.id;
    const [
      motorcycles,
      riders,
      stakeholders,
      assignments,
      ownership,
      readings,
      maintenance,
      compliance,
    ] = await Promise.all([
      client.from("motorcycles").select("*").eq("organization_id", orgId),
      client
        .from("riders")
        .select("id, full_name, phone, license_number, status, availability")
        .eq("organization_id", orgId),
      client
        .from("stakeholders")
        .select("id, name, stakeholder_type")
        .eq("organization_id", orgId),
      client
        .from("rider_assignments")
        .select(
          "id, rider_id, motorcycle_id, assigned_from, assigned_to, status",
        )
        .eq("organization_id", orgId),
      client
        .from("ownership_records")
        .select(
          "id, motorcycle_id, stakeholder_id, ownership_percentage, effective_from, effective_to, status",
        )
        .eq("organization_id", orgId),
      client
        .from("motorcycle_odometer_readings")
        .select("id, motorcycle_id, recorded_at, odometer_km, notes")
        .eq("organization_id", orgId)
        .order("recorded_at", { ascending: false }),
      client
        .from("motorcycle_maintenance_records")
        .select(
          "id, motorcycle_id, service_type, description, serviced_at, odometer_km, cost, cost_currency, provider, next_service_due_odometer, status",
        )
        .eq("organization_id", orgId)
        .order("serviced_at", { ascending: false }),
      client
        .from("motorcycle_compliance_records")
        .select(
          "id, motorcycle_id, record_type, provider, reference_number, issued_on, expires_on, status",
        )
        .eq("organization_id", orgId)
        .order("expires_on"),
    ]);

    const nextData = {
      motorcycles: readRows<Motorcycle>(motorcycles),
      riders: readRows<Rider>(riders),
      stakeholders: readRows<Stakeholder>(stakeholders),
      assignments: readRows<Assignment>(assignments),
      ownership: readRows<OwnershipRecord>(ownership),
      readings: readRows<OdometerReading>(readings),
      maintenance: readRows<MaintenanceRecord>(maintenance),
      compliance: readRows<ComplianceRecord>(compliance),
    };
    setData(nextData);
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

  async function saveMotorcycle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = motorcycleSchema.safeParse({
      registrationNumber: formText(values, "registrationNumber"),
      make: formText(values, "make"),
      model: formText(values, "model"),
      year: formText(values, "year"),
      status: formText(values, "status"),
      acquisitionCost: formText(values, "acquisitionCost"),
      acquisitionCurrency: formText(values, "acquisitionCurrency"),
      acquiredOn: formText(values, "acquiredOn"),
    });

    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the motorcycle details.",
      );
      return;
    }

    const motorcycle = parsed.data;
    const payload = {
      registration_number: motorcycle.registrationNumber,
      make: motorcycle.make || null,
      model: motorcycle.model || null,
      year: motorcycle.year ?? null,
      status: motorcycle.status,
      acquisition_cost: motorcycle.acquisitionCost ?? null,
      acquisition_currency: motorcycle.acquisitionCurrency,
      acquired_on: motorcycle.acquiredOn || null,
    };

    await mutate(
      async () => {
        const result = editing
          ? await client
              .from("motorcycles")
              .update(payload)
              .eq("id", editing.id)
              .eq("organization_id", organization.id)
          : await client.from("motorcycles").insert({
              ...payload,
              organization_id: organization.id,
            });
        isError(result);
        setEditing(null);
        form.reset();
      },
      editing ? "Motorcycle updated." : "Motorcycle registered.",
    );
  }

  async function recordOdometer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const reading = Number(formText(values, "odometerKm"));
    if (!Number.isInteger(reading) || reading < 0) {
      setError("Enter a non-negative whole-number odometer reading.");
      return;
    }

    await mutate(async () => {
      const result = await client.rpc("record_motorcycle_odometer", {
        p_organization_id: organization.id,
        p_motorcycle_id: formText(values, "motorcycleId"),
        p_odometer_km: reading,
        p_notes: formText(values, "notes") || null,
      });
      isError(result);
      form.reset();
    }, "Odometer reading recorded.");
  }

  async function saveMaintenance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = maintenanceSchema.safeParse({
      motorcycleId: formText(values, "motorcycleId"),
      serviceType: formText(values, "serviceType"),
      description: formText(values, "description"),
      servicedAt: formText(values, "servicedAt"),
      odometerKm: formText(values, "odometerKm"),
      cost: formText(values, "cost"),
      costCurrency: formText(values, "costCurrency"),
      provider: formText(values, "provider"),
      nextServiceDueOdometer: formText(values, "nextServiceDueOdometer"),
      status: formText(values, "status"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the service details.");
      return;
    }
    const record = parsed.data;

    await mutate(async () => {
      const result = await client
        .from("motorcycle_maintenance_records")
        .insert({
          organization_id: organization.id,
          motorcycle_id: record.motorcycleId,
          service_type: record.serviceType,
          description: record.description || null,
          serviced_at: record.servicedAt,
          odometer_km: record.odometerKm ?? null,
          cost: record.cost ?? null,
          cost_currency: record.costCurrency,
          provider: record.provider || null,
          next_service_due_odometer: record.nextServiceDueOdometer ?? null,
          status: record.status,
        });
      isError(result);
      form.reset();
    }, "Maintenance record saved.");
  }

  async function saveCompliance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = complianceSchema.safeParse({
      motorcycleId: formText(values, "motorcycleId"),
      recordType: formText(values, "recordType"),
      status: formText(values, "complianceStatus"),
      provider: formText(values, "provider"),
      referenceNumber: formText(values, "referenceNumber"),
      issuedOn: formText(values, "issuedOn"),
      expiresOn: formText(values, "expiresOn"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the compliance details.",
      );
      return;
    }
    const record = parsed.data;

    await mutate(async () => {
      const result = await client.from("motorcycle_compliance_records").insert({
        organization_id: organization.id,
        motorcycle_id: record.motorcycleId,
        record_type: record.recordType,
        status: record.status,
        provider: record.provider || null,
        reference_number: record.referenceNumber || null,
        issued_on: record.issuedOn || null,
        expires_on: record.expiresOn,
      });
      isError(result);
      form.reset();
    }, "Insurance or licensing record saved.");
  }

  async function saveOwnership(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = ownershipSchema.safeParse({
      motorcycleId: formText(values, "motorcycleId"),
      stakeholderId: formText(values, "stakeholderId"),
      percentage: formText(values, "percentage"),
      effectiveFrom: formText(values, "effectiveFrom"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the ownership details.",
      );
      return;
    }
    const record = parsed.data;

    await mutate(async () => {
      const result = await client.from("ownership_records").insert({
        organization_id: organization.id,
        motorcycle_id: record.motorcycleId,
        stakeholder_id: record.stakeholderId,
        ownership_percentage: record.percentage,
        effective_from: record.effectiveFrom,
        status: "active",
      });
      isError(result);
      form.reset();
    }, "Legal ownership recorded.");
  }

  async function createStakeholder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = formText(values, "ownerName");
    const type = formText(values, "ownerType");
    if (name.length < 2 || name.length > 160) {
      setError("Owner name must be between 2 and 160 characters.");
      return;
    }

    await mutate(async () => {
      const result = await client.from("stakeholders").insert({
        organization_id: organization.id,
        name,
        stakeholder_type: type,
        email: formText(values, "ownerEmail") || null,
        phone: formText(values, "ownerPhone") || null,
      });
      isError(result);
      form.reset();
    }, "Legal owner added.");
  }

  async function endOwnership(record: OwnershipRecord) {
    const now = new Date();
    const effectiveTo = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (record.effective_from > effectiveTo) {
      setError(
        "A future ownership record cannot be ended before its effective date.",
      );
      return;
    }
    if (!window.confirm("End this legal ownership share as of today?")) return;
    await mutate(async () => {
      const result = await client
        .from("ownership_records")
        .update({ status: "ended", effective_to: effectiveTo })
        .eq("id", record.id)
        .eq("organization_id", organization.id);
      isError(result);
    }, "Ownership share ended.");
  }

  async function updateMaintenanceStatus(recordId: string, status: string) {
    if (!["scheduled", "completed", "cancelled"].includes(status)) {
      setError("Choose a valid maintenance status.");
      return;
    }
    await mutate(async () => {
      const result = await client
        .from("motorcycle_maintenance_records")
        .update({ status })
        .eq("id", recordId)
        .eq("organization_id", organization.id);
      isError(result);
    }, "Maintenance status updated.");
  }

  async function updateComplianceStatus(recordId: string, status: string) {
    if (!["active", "expired", "cancelled"].includes(status)) {
      setError("Choose a valid compliance status.");
      return;
    }
    await mutate(async () => {
      const result = await client
        .from("motorcycle_compliance_records")
        .update({ status })
        .eq("id", recordId)
        .eq("organization_id", organization.id);
      isError(result);
    }, "Compliance status updated.");
  }

  async function assignRider(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const riderId = formText(values, "riderId");
    if (!riderId) {
      setError("Select an active rider.");
      return;
    }

    const existing = data.assignments.find(
      (item) =>
        item.status === "active" &&
        (item.rider_id === riderId ||
          item.motorcycle_id === formText(values, "motorcycleId")),
    );
    if (
      existing &&
      !window.confirm(
        "This rider or motorcycle already has an active assignment. End the current assignment and continue?",
      )
    ) {
      return;
    }

    await mutate(async () => {
      const result = await client.rpc("assign_motorcycle_to_rider", {
        p_organization_id: organization.id,
        p_rider_id: riderId,
        p_motorcycle_id: formText(values, "motorcycleId"),
      });
      isError(result);
      form.reset();
    }, "Rider assignment updated.");
  }

  async function unassignRider(assignment: Assignment) {
    const rider = data.riders.find((item) => item.id === assignment.rider_id);
    if (
      !window.confirm(
        `End the active assignment for ${rider?.full_name ?? "this rider"} and ${data.motorcycles.find((item) => item.id === assignment.motorcycle_id)?.registration_number ?? "this motorcycle"}?`,
      )
    ) {
      return;
    }

    await mutate(async () => {
      const result = await client.rpc("end_rider_assignment", {
        p_organization_id: organization.id,
        p_rider_id: assignment.rider_id,
      });
      isError(result);
    }, "Rider assignment ended.");
  }

  async function archiveMotorcycle(motorcycle: Motorcycle) {
    if (
      !window.confirm(
        `Archive ${motorcycle.registration_number}? This keeps its ownership, service, and assignment history.`,
      )
    ) {
      return;
    }
    await mutate(async () => {
      const result = await client.rpc("archive_motorcycle", {
        p_organization_id: organization.id,
        p_motorcycle_id: motorcycle.id,
      });
      isError(result);
    }, `${motorcycle.registration_number} archived.`);
  }

  const filteredMotorcycles = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.motorcycles.filter((motorcycle) => {
      const matchesQuery =
        !query ||
        [
          motorcycle.registration_number,
          motorcycle.make,
          motorcycle.model,
          motorcycle.year?.toString(),
        ]
          .filter(Boolean)
          .some((value) => value!.toLowerCase().includes(query));
      return (
        matchesQuery &&
        (statusFilter === "all" || motorcycle.status === statusFilter)
      );
    });
  }, [data.motorcycles, search, statusFilter]);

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
      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard
          label="Registered motorcycles"
          value={data.motorcycles.length}
        />
        <SummaryCard
          label="Currently assigned"
          value={
            data.assignments.filter((item) => item.status === "active").length
          }
        />
        <SummaryCard
          label="Renewals to review"
          value={
            data.compliance.filter(
              (record) =>
                record.status === "active" &&
                new Date(`${record.expires_on}T00:00:00`).getTime() <
                  Date.now() + 30 * 24 * 60 * 60 * 1000,
            ).length
          }
        />
      </div>

      {canManageFleet && (
        <FormSection
          title={editing ? "Edit motorcycle" : "Register motorcycle"}
          description="Store the registration, acquisition details, and operational status. Add odometer readings separately to preserve history."
        >
          <form
            key={editing?.id ?? "new-motorcycle"}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={saveMotorcycle}
          >
            <FormField label="Registration number">
              <TextInput
                name="registrationNumber"
                required
                maxLength={40}
                defaultValue={editing?.registration_number ?? ""}
              />
            </FormField>
            <FormField label="Make">
              <TextInput
                name="make"
                maxLength={80}
                defaultValue={editing?.make ?? ""}
              />
            </FormField>
            <FormField label="Model">
              <TextInput
                name="model"
                maxLength={80}
                defaultValue={editing?.model ?? ""}
              />
            </FormField>
            <FormField label="Year">
              <TextInput
                name="year"
                type="number"
                min={1980}
                max={2100}
                defaultValue={editing?.year ?? ""}
              />
            </FormField>
            <FormField label="Acquisition cost">
              <TextInput
                name="acquisitionCost"
                type="number"
                min={0}
                step="0.01"
                defaultValue={editing?.acquisition_cost ?? ""}
              />
            </FormField>
            <FormField label="Currency">
              <TextInput
                name="acquisitionCurrency"
                minLength={3}
                maxLength={3}
                defaultValue={editing?.acquisition_currency ?? "KES"}
                required
              />
            </FormField>
            <FormField label="Acquired on">
              <TextInput
                name="acquiredOn"
                type="date"
                defaultValue={editing?.acquired_on ?? ""}
              />
            </FormField>
            <FormField label="Operational status">
              <SelectInput
                name="status"
                defaultValue={editing?.status ?? "active"}
              >
                {motorcycleStatuses.map((status) => (
                  <option value={status} key={status}>
                    {statusLabel(status)}
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
              <Button type="submit" disabled={pending}>
                {pending
                  ? "Saving…"
                  : editing
                    ? "Save changes"
                    : "Register motorcycle"}
              </Button>
              {editing && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(null)}
                >
                  Cancel edit
                </Button>
              )}
            </div>
          </form>
        </FormSection>
      )}

      <FormSection
        title="Motorcycles"
        description="Search, filter, and maintain the operational record for each motorcycle."
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_12rem]">
          <FormField label="Search fleet">
            <TextInput
              type="search"
              placeholder="Registration, make, or model"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </FormField>
          <FormField label="Filter by status">
            <SelectInput
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              {motorcycleStatuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status)}
                </option>
              ))}
            </SelectInput>
          </FormField>
        </div>
        {loading ? (
          <p className="text-muted-foreground py-6 text-sm" role="status">
            Loading fleet records…
          </p>
        ) : filteredMotorcycles.length === 0 ? (
          <div className="rounded-xl border border-dashed px-4 py-10 text-center">
            <p className="font-medium">
              {data.motorcycles.length
                ? "No motorcycles match those filters."
                : "No motorcycles registered yet."}
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              {data.motorcycles.length
                ? "Try a different search or status."
                : canManageFleet
                  ? "Register the first motorcycle above to start tracking fleet operations."
                  : "Ask an organization manager to register the fleet."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredMotorcycles.map((motorcycle) => {
              const activeAssignment = data.assignments.find(
                (assignment) =>
                  assignment.motorcycle_id === motorcycle.id &&
                  assignment.status === "active",
              );
              const assignedRider = data.riders.find(
                (rider) => rider.id === activeAssignment?.rider_id,
              );
              const owners = data.ownership.filter(
                (record) =>
                  record.motorcycle_id === motorcycle.id &&
                  record.status === "active",
              );
              const latestMaintenance = data.maintenance.find(
                (record) => record.motorcycle_id === motorcycle.id,
              );
              const expiringCompliance = data.compliance.filter(
                (record) => record.motorcycle_id === motorcycle.id,
              );

              return (
                <article
                  key={motorcycle.id}
                  className="rounded-xl border p-4 sm:p-5"
                >
                  <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold">
                          {motorcycle.registration_number}
                        </h3>
                        <StatusBadge status={motorcycle.status} />
                      </div>
                      <p className="text-muted-foreground mt-1 text-sm">
                        {[motorcycle.make, motorcycle.model, motorcycle.year]
                          .filter(Boolean)
                          .join(" ") || "Make and model not recorded"}
                      </p>
                      <div className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                        <p>
                          <span className="text-muted-foreground">
                            Acquisition:{" "}
                          </span>
                          {formatMoney(
                            motorcycle.acquisition_cost,
                            motorcycle.acquisition_currency,
                          )}
                        </p>
                        <p>
                          <span className="text-muted-foreground">
                            Odometer:{" "}
                          </span>
                          {motorcycle.current_odometer_km.toLocaleString()} km
                        </p>
                        <p>
                          <span className="text-muted-foreground">
                            Assigned rider:{" "}
                          </span>
                          {assignedRider?.full_name ?? "Unassigned"}
                        </p>
                        <p>
                          <span className="text-muted-foreground">
                            Last service:{" "}
                          </span>
                          {latestMaintenance
                            ? `${latestMaintenance.service_type} · ${formatDate(latestMaintenance.serviced_at)}`
                            : "No service recorded"}
                        </p>
                      </div>
                      {owners.length > 0 && (
                        <div className="mt-3 space-y-1">
                          {owners.map((owner) => {
                            const stakeholder = data.stakeholders.find(
                              (item) => item.id === owner.stakeholder_id,
                            );
                            return (
                              <div
                                key={owner.id}
                                className="flex flex-wrap items-center gap-2 text-sm"
                              >
                                <span className="text-muted-foreground">
                                  Legal owner:{" "}
                                  {stakeholder?.name ?? "Unknown owner"} ·{" "}
                                  {owner.ownership_percentage}% · from{" "}
                                  {formatDate(owner.effective_from)}
                                </span>
                                {organization.isFounder && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={pending}
                                    onClick={() => void endOwnership(owner)}
                                  >
                                    End share
                                  </Button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {expiringCompliance.length > 0 && (
                        <p className="text-muted-foreground mt-2 text-sm">
                          Insurance/licensing:{" "}
                          {expiringCompliance
                            .map(
                              (record) =>
                                `${record.record_type} expires ${formatDate(record.expires_on)}`,
                            )
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {canManageFleet && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditing(motorcycle)}
                        >
                          Edit
                        </Button>
                      )}
                      {canManageFleet && motorcycle.status !== "archived" && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => void archiveMotorcycle(motorcycle)}
                          disabled={pending}
                        >
                          Archive
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 border-t pt-4 md:grid-cols-2 xl:grid-cols-4">
                    {canManageFleet && (
                      <details className="bg-muted/50 rounded-lg p-3">
                        <summary className="cursor-pointer text-sm font-medium">
                          Record odometer
                        </summary>
                        <form
                          className="mt-3 space-y-3"
                          onSubmit={recordOdometer}
                        >
                          <input
                            type="hidden"
                            name="motorcycleId"
                            value={motorcycle.id}
                          />
                          <FormField label="Odometer (km)">
                            <TextInput
                              name="odometerKm"
                              type="number"
                              min={motorcycle.current_odometer_km}
                              step="1"
                              required
                            />
                          </FormField>
                          <FormField label="Notes">
                            <TextInput name="notes" maxLength={300} />
                          </FormField>
                          <Button size="sm" type="submit" disabled={pending}>
                            Save reading
                          </Button>
                        </form>
                        <p className="text-muted-foreground mt-3 text-xs">
                          Recent:{" "}
                          {data.readings
                            .filter(
                              (reading) =>
                                reading.motorcycle_id === motorcycle.id,
                            )
                            .slice(0, 3)
                            .map(
                              (reading) =>
                                `${reading.odometer_km.toLocaleString()} km (${formatDate(reading.recorded_at)})`,
                            )
                            .join(" · ") || "No readings yet"}
                        </p>
                      </details>
                    )}
                    {canManageFleet && (
                      <details className="bg-muted/50 rounded-lg p-3">
                        <summary className="cursor-pointer text-sm font-medium">
                          Service and maintenance
                        </summary>
                        <form
                          className="mt-3 space-y-3"
                          onSubmit={saveMaintenance}
                        >
                          <input
                            type="hidden"
                            name="motorcycleId"
                            value={motorcycle.id}
                          />
                          <FormField label="Service">
                            <TextInput
                              name="serviceType"
                              minLength={2}
                              maxLength={100}
                              required
                            />
                          </FormField>
                          <FormField label="Description">
                            <TextArea name="description" maxLength={2000} />
                          </FormField>
                          <div className="grid grid-cols-2 gap-2">
                            <FormField label="Date">
                              <TextInput
                                name="servicedAt"
                                type="date"
                                required
                              />
                            </FormField>
                            <FormField label="Status">
                              <SelectInput
                                name="status"
                                defaultValue=""
                                required
                              >
                                <option value="" disabled>
                                  Select status
                                </option>
                                <option value="completed">Completed</option>
                                <option value="scheduled">Scheduled</option>
                                <option value="cancelled">Cancelled</option>
                              </SelectInput>
                            </FormField>
                            <FormField label="Odometer (km)">
                              <TextInput
                                name="odometerKm"
                                type="number"
                                min={0}
                                step="1"
                              />
                            </FormField>
                            <FormField label="Cost">
                              <TextInput
                                name="cost"
                                type="number"
                                min={0}
                                step="0.01"
                              />
                            </FormField>
                            <FormField label="Cost currency">
                              <TextInput
                                name="costCurrency"
                                minLength={3}
                                maxLength={3}
                                defaultValue="KES"
                                required
                              />
                            </FormField>
                            <FormField label="Provider">
                              <TextInput name="provider" maxLength={160} />
                            </FormField>
                            <FormField label="Next service at (km)">
                              <TextInput
                                name="nextServiceDueOdometer"
                                type="number"
                                min={0}
                                step="1"
                              />
                            </FormField>
                          </div>
                          <Button size="sm" type="submit" disabled={pending}>
                            Save service
                          </Button>
                        </form>
                        <div className="text-muted-foreground mt-3 space-y-2 text-xs">
                          <p>History:</p>
                          {data.maintenance
                            .filter(
                              (record) =>
                                record.motorcycle_id === motorcycle.id,
                            )
                            .slice(0, 3)
                            .map((record) => (
                              <div
                                key={record.id}
                                className="flex flex-wrap items-center justify-between gap-2"
                              >
                                <span>
                                  {record.service_type} ·{" "}
                                  {formatDate(record.serviced_at)}
                                  {record.cost === null
                                    ? ""
                                    : ` · ${formatMoney(record.cost, record.cost_currency)}`}
                                </span>
                                {canManageFleet && (
                                  <SelectInput
                                    className="h-8 w-auto"
                                    aria-label={`${record.service_type} status`}
                                    value={record.status}
                                    disabled={pending}
                                    onChange={(event) =>
                                      void updateMaintenanceStatus(
                                        record.id,
                                        event.target.value,
                                      )
                                    }
                                  >
                                    {[
                                      "scheduled",
                                      "completed",
                                      "cancelled",
                                    ].map((status) => (
                                      <option key={status} value={status}>
                                        {status}
                                      </option>
                                    ))}
                                  </SelectInput>
                                )}
                              </div>
                            ))}
                          {!data.maintenance.some(
                            (record) => record.motorcycle_id === motorcycle.id,
                          ) && <p>No service history.</p>}
                        </div>
                      </details>
                    )}
                    {canManageFleet && (
                      <details className="bg-muted/50 rounded-lg p-3">
                        <summary className="cursor-pointer text-sm font-medium">
                          Insurance and licensing
                        </summary>
                        <form
                          className="mt-3 space-y-3"
                          onSubmit={saveCompliance}
                        >
                          <input
                            type="hidden"
                            name="motorcycleId"
                            value={motorcycle.id}
                          />
                          <FormField label="Record type">
                            <SelectInput name="recordType">
                              <option value="insurance">Insurance</option>
                              <option value="license">License</option>
                            </SelectInput>
                          </FormField>
                          <FormField label="Provider / authority">
                            <TextInput name="provider" maxLength={160} />
                          </FormField>
                          <FormField label="Record status">
                            <SelectInput
                              name="complianceStatus"
                              required
                              defaultValue=""
                            >
                              <option value="" disabled>
                                Select status
                              </option>
                              <option value="active">Active</option>
                              <option value="expired">Expired</option>
                              <option value="cancelled">Cancelled</option>
                            </SelectInput>
                          </FormField>
                          <FormField label="Policy / reference number">
                            <TextInput name="referenceNumber" maxLength={120} />
                          </FormField>
                          <div className="grid grid-cols-2 gap-2">
                            <FormField label="Issued on">
                              <TextInput name="issuedOn" type="date" />
                            </FormField>
                            <FormField label="Expires on">
                              <TextInput
                                name="expiresOn"
                                type="date"
                                required
                              />
                            </FormField>
                          </div>
                          <Button size="sm" type="submit" disabled={pending}>
                            Save record
                          </Button>
                        </form>
                        <div className="mt-3 space-y-2">
                          {expiringCompliance.map((record) => (
                            <div
                              key={record.id}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span>
                                {record.record_type} ·{" "}
                                {formatDate(record.expires_on)}
                              </span>
                              <SelectInput
                                className="h-8 w-auto"
                                aria-label={`${record.record_type} compliance status`}
                                value={record.status}
                                disabled={pending}
                                onChange={(event) =>
                                  void updateComplianceStatus(
                                    record.id,
                                    event.target.value,
                                  )
                                }
                              >
                                {["active", "expired", "cancelled"].map(
                                  (status) => (
                                    <option key={status} value={status}>
                                      {status}
                                    </option>
                                  ),
                                )}
                              </SelectInput>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                    {canManageFleet && canManageRiders && (
                      <details className="bg-muted/50 rounded-lg p-3">
                        <summary className="cursor-pointer text-sm font-medium">
                          Assign or reassign rider
                        </summary>
                        <form className="mt-3 space-y-3" onSubmit={assignRider}>
                          <input
                            type="hidden"
                            name="motorcycleId"
                            value={motorcycle.id}
                          />
                          <FormField label="Active rider">
                            <SelectInput
                              name="riderId"
                              defaultValue={activeAssignment?.rider_id ?? ""}
                            >
                              <option value="">Select a rider</option>
                              {data.riders
                                .filter((rider) => rider.status === "active")
                                .map((rider) => (
                                  <option key={rider.id} value={rider.id}>
                                    {rider.full_name}
                                  </option>
                                ))}
                            </SelectInput>
                          </FormField>
                          <Button
                            size="sm"
                            type="submit"
                            disabled={
                              pending ||
                              !["active", "idle"].includes(motorcycle.status)
                            }
                          >
                            {activeAssignment
                              ? "Reassign motorcycle"
                              : "Assign motorcycle"}
                          </Button>
                        </form>
                        {activeAssignment && (
                          <Button
                            className="mt-2"
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() => void unassignRider(activeAssignment)}
                          >
                            End current assignment
                          </Button>
                        )}
                        <p className="text-muted-foreground mt-3 text-xs">
                          Assignment history:{" "}
                          {data.assignments
                            .filter(
                              (item) => item.motorcycle_id === motorcycle.id,
                            )
                            .map((item) => {
                              const rider = data.riders.find(
                                (candidate) => candidate.id === item.rider_id,
                              );
                              return `${rider?.full_name ?? "Rider"} · ${item.status} · ${formatDate(item.assigned_from)}`;
                            })
                            .join(" · ") || "No assignment history"}
                        </p>
                      </details>
                    )}
                    {organization.isFounder && (
                      <details className="bg-muted/50 rounded-lg p-3">
                        <summary className="cursor-pointer text-sm font-medium">
                          Legal ownership
                        </summary>
                        {data.stakeholders.length === 0 && (
                          <p className="text-muted-foreground mt-3 text-xs">
                            Add the owner in the section below before recording
                            their share.
                          </p>
                        )}
                        <form
                          className="mt-3 space-y-3"
                          onSubmit={saveOwnership}
                        >
                          <input
                            type="hidden"
                            name="motorcycleId"
                            value={motorcycle.id}
                          />
                          <FormField label="Legal owner">
                            <SelectInput name="stakeholderId" required>
                              <option value="">Select a stakeholder</option>
                              {data.stakeholders.map((stakeholder) => (
                                <option
                                  key={stakeholder.id}
                                  value={stakeholder.id}
                                >
                                  {stakeholder.name}
                                </option>
                              ))}
                            </SelectInput>
                          </FormField>
                          <div className="grid grid-cols-2 gap-2">
                            <FormField label="Ownership (%)">
                              <TextInput
                                name="percentage"
                                type="number"
                                min="0.01"
                                max="100"
                                step="0.01"
                                required
                              />
                            </FormField>
                            <FormField label="Effective from">
                              <TextInput
                                name="effectiveFrom"
                                type="date"
                                required
                              />
                            </FormField>
                          </div>
                          <Button
                            size="sm"
                            type="submit"
                            disabled={pending || !data.stakeholders.length}
                          >
                            Record owner
                          </Button>
                        </form>
                        <p className="text-muted-foreground mt-3 text-xs">
                          Current shares:{" "}
                          {owners
                            .map((owner) => {
                              const stakeholder = data.stakeholders.find(
                                (item) => item.id === owner.stakeholder_id,
                              );
                              return `${stakeholder?.name ?? "Owner"} ${owner.ownership_percentage}%`;
                            })
                            .join(" · ") || "No ownership recorded"}
                        </p>
                      </details>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </FormSection>

      {organization.isFounder && canManageStakeholders && (
        <FormSection
          title="Legal owners"
          description="Stakeholders must be recorded before ownership shares can be assigned. Founder permission is required for legal ownership records."
        >
          <form
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
            onSubmit={createStakeholder}
          >
            <FormField label="Owner name">
              <TextInput
                name="ownerName"
                minLength={2}
                maxLength={160}
                required
              />
            </FormField>
            <FormField label="Owner type">
              <SelectInput name="ownerType">
                <option value="individual">Individual</option>
                <option value="company">Company</option>
                <option value="trust">Trust</option>
                <option value="partner">Partner</option>
              </SelectInput>
            </FormField>
            <FormField label="Email">
              <TextInput name="ownerEmail" type="email" maxLength={254} />
            </FormField>
            <FormField label="Phone">
              <TextInput name="ownerPhone" maxLength={40} />
            </FormField>
            <div className="flex items-end">
              <Button type="submit" disabled={pending}>
                Add stakeholder
              </Button>
            </div>
          </form>
        </FormSection>
      )}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <p className="text-muted-foreground text-sm">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value.toLocaleString()}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "active" || status === "completed"
      ? "bg-emerald-50 text-emerald-800"
      : status === "archived" || status === "retired" || status === "cancelled"
        ? "bg-muted text-muted-foreground"
        : "bg-amber-50 text-amber-800";
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>
      {statusLabel(status)}
    </span>
  );
}

function statusLabel(status: string) {
  return status
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
