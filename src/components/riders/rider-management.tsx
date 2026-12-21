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
  agreementSchema,
  attendanceSchema,
  incidentSchema,
  riderSchema,
} from "@/lib/validations/fleet";
import {
  formatDate,
  formatMoney,
  messageFromError,
  readRows,
  type Assignment,
  type Motorcycle,
  type Rider,
} from "@/lib/fleet/types";

type RiderAgreement = {
  id: string;
  rider_id: string;
  title: string;
  terms: string | null;
  effective_date: string;
  expiry_date: string | null;
  status: string;
  signed_at: string | null;
  document_path: string | null;
};

type RiderDocument = {
  id: string;
  rider_id: string;
  name: string;
  document_type: string;
  storage_object_path: string;
  mime_type: string | null;
  created_at: string;
};

type AttendanceRecord = {
  id: string;
  rider_id: string;
  attendance_date: string;
  status: string;
  notes: string | null;
};

type IncidentRecord = {
  id: string;
  rider_id: string;
  motorcycle_id: string | null;
  occurred_at: string;
  incident_type: string;
  description: string;
  severity: string;
  status: string;
};

type StatementEntry = {
  id: string;
  rider_id: string | null;
  motorcycle_id: string | null;
  type: string;
  amount: number;
  currency: string;
  occurred_at: string;
  description: string | null;
  status: string;
};

type RiderData = {
  riders: Rider[];
  motorcycles: Motorcycle[];
  assignments: Assignment[];
  agreements: RiderAgreement[];
  documents: RiderDocument[];
  attendance: AttendanceRecord[];
  incidents: IncidentRecord[];
  statements: StatementEntry[];
};

const emptyData: RiderData = {
  riders: [],
  motorcycles: [],
  assignments: [],
  agreements: [],
  documents: [],
  attendance: [],
  incidents: [],
  statements: [],
};

function formText(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function isError(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
}

export function RiderManagement({ access }: { access: WorkspaceAccess }) {
  const { client, userId, organization } = access;
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<Rider | null>(null);
  const [agreementRiderId, setAgreementRiderId] = useState("");
  const [agreementDocumentPath, setAgreementDocumentPath] = useState("");
  const canManageRiders = organization.permissions.includes("manage_riders");
  const canManageFleet = organization.permissions.includes("manage_fleet");

  const load = useCallback(async () => {
    const orgId = organization.id;
    const [
      riders,
      motorcycles,
      assignments,
      agreements,
      documents,
      attendance,
      incidents,
      statements,
    ] = await Promise.all([
      client
        .from("riders")
        .select(
          "id, profile_id, full_name, phone, license_number, status, availability",
        )
        .eq("organization_id", orgId),
      client.from("motorcycles").select("*").eq("organization_id", orgId),
      client
        .from("rider_assignments")
        .select(
          "id, rider_id, motorcycle_id, assigned_from, assigned_to, status",
        )
        .eq("organization_id", orgId)
        .order("assigned_from", { ascending: false }),
      client
        .from("rider_agreements")
        .select(
          "id, rider_id, title, terms, effective_date, expiry_date, status, signed_at, document_path",
        )
        .eq("organization_id", orgId)
        .order("effective_date", { ascending: false }),
      client
        .from("rider_documents")
        .select(
          "id, rider_id, name, document_type, storage_object_path, mime_type, created_at",
        )
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false }),
      client
        .from("rider_attendance")
        .select("id, rider_id, attendance_date, status, notes")
        .eq("organization_id", orgId)
        .order("attendance_date", { ascending: false }),
      client
        .from("rider_incidents")
        .select(
          "id, rider_id, motorcycle_id, occurred_at, incident_type, description, severity, status",
        )
        .eq("organization_id", orgId)
        .order("occurred_at", { ascending: false }),
      client
        .from("financial_transactions")
        .select(
          "id, rider_id, motorcycle_id, type, amount, currency, occurred_at, description, status",
        )
        .eq("organization_id", orgId)
        .not("rider_id", "is", null)
        .order("occurred_at", { ascending: false }),
    ]);

    setData({
      riders: readRows<Rider>(riders),
      motorcycles: readRows<Motorcycle>(motorcycles),
      assignments: readRows<Assignment>(assignments),
      agreements: readRows<RiderAgreement>(agreements),
      documents: readRows<RiderDocument>(documents),
      attendance: readRows<AttendanceRecord>(attendance),
      incidents: readRows<IncidentRecord>(incidents),
      statements: readRows<StatementEntry>(statements),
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

  async function saveRider(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = riderSchema.safeParse({
      fullName: formText(values, "fullName"),
      phone: formText(values, "phone"),
      licenseNumber: formText(values, "licenseNumber"),
      status: formText(values, "status"),
      availability: formText(values, "availability"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the rider details.");
      return;
    }
    const rider = parsed.data;
    const payload = {
      full_name: rider.fullName,
      phone: rider.phone || null,
      license_number: rider.licenseNumber || null,
      status: rider.status,
      availability: rider.availability,
    };

    await mutate(
      async () => {
        const result = editing
          ? await client
              .from("riders")
              .update(payload)
              .eq("id", editing.id)
              .eq("organization_id", organization.id)
          : await client.from("riders").insert({
              ...payload,
              organization_id: organization.id,
            });
        isError(result);
        form.reset();
        setEditing(null);
      },
      editing ? "Rider profile updated." : "Rider registered.",
    );
  }

  async function archiveRider(rider: Rider) {
    if (
      !window.confirm(
        `Archive ${rider.full_name}? Their agreements, attendance, incidents, and assignment history will be retained.`,
      )
    ) {
      return;
    }
    await mutate(async () => {
      const result = await client.rpc("archive_rider", {
        p_organization_id: organization.id,
        p_rider_id: rider.id,
      });
      isError(result);
    }, `${rider.full_name} archived.`);
  }

  async function assignMotorcycle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const riderId = formText(values, "riderId");
    const motorcycleId = formText(values, "motorcycleId");
    const active = data.assignments.find(
      (assignment) =>
        assignment.status === "active" &&
        (assignment.rider_id === riderId ||
          assignment.motorcycle_id === motorcycleId),
    );
    if (
      active &&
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
        p_motorcycle_id: motorcycleId,
      });
      isError(result);
      form.reset();
    }, "Motorcycle assignment saved.");
  }

  async function endAssignment(rider: Rider) {
    if (
      !window.confirm(
        `End the active motorcycle assignment for ${rider.full_name}?`,
      )
    ) {
      return;
    }
    await mutate(async () => {
      const result = await client.rpc("end_rider_assignment", {
        p_organization_id: organization.id,
        p_rider_id: rider.id,
      });
      isError(result);
    }, "Motorcycle assignment ended.");
  }

  async function saveAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = attendanceSchema.safeParse({
      riderId: formText(values, "riderId"),
      attendanceDate: formText(values, "attendanceDate"),
      status: formText(values, "attendanceStatus"),
      notes: formText(values, "attendanceNotes"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the attendance details.",
      );
      return;
    }
    const record = parsed.data;

    await mutate(async () => {
      const result = await client.from("rider_attendance").upsert(
        {
          organization_id: organization.id,
          rider_id: record.riderId,
          attendance_date: record.attendanceDate,
          status: record.status,
          notes: record.notes || null,
          recorded_by: userId,
        },
        { onConflict: "organization_id,rider_id,attendance_date" },
      );
      isError(result);
      form.reset();
    }, "Attendance record saved.");
  }

  async function saveIncident(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = incidentSchema.safeParse({
      riderId: formText(values, "riderId"),
      motorcycleId: formText(values, "motorcycleId") || undefined,
      incidentType: formText(values, "incidentType"),
      description: formText(values, "incidentDescription"),
      severity: formText(values, "severity"),
      occurredAt: formText(values, "occurredAt"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the incident details.",
      );
      return;
    }
    const incident = parsed.data;

    await mutate(async () => {
      const result = await client.from("rider_incidents").insert({
        organization_id: organization.id,
        rider_id: incident.riderId,
        motorcycle_id: incident.motorcycleId || null,
        incident_type: incident.incidentType,
        description: incident.description,
        severity: incident.severity,
        occurred_at: new Date(incident.occurredAt).toISOString(),
        recorded_by: userId,
      });
      isError(result);
      form.reset();
    }, "Incident report saved.");
  }

  async function saveAgreement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = agreementSchema.safeParse({
      riderId: formText(values, "agreementRiderId"),
      title: formText(values, "agreementTitle"),
      terms: formText(values, "agreementTerms"),
      effectiveDate: formText(values, "effectiveDate"),
      expiryDate: formText(values, "expiryDate"),
      status: formText(values, "agreementStatus"),
      signedAt: formText(values, "signedAt"),
      signedDocumentPath: formText(values, "signedDocumentPath"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the agreement details.",
      );
      return;
    }
    const agreement = parsed.data;

    await mutate(async () => {
      const result = await client.from("rider_agreements").insert({
        organization_id: organization.id,
        rider_id: agreement.riderId,
        title: agreement.title,
        terms: agreement.terms || null,
        effective_date: agreement.effectiveDate,
        expiry_date: agreement.expiryDate || null,
        status: agreement.status,
        signed_at: agreement.signedAt
          ? new Date(agreement.signedAt).toISOString()
          : null,
        document_path: agreement.signedDocumentPath || null,
      });
      isError(result);
      form.reset();
      setAgreementRiderId("");
      setAgreementDocumentPath("");
    }, "Rider agreement recorded.");
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const riderId = formText(values, "documentRiderId");
    const documentType = formText(values, "documentType");
    const file = values.get("file");
    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "text/plain",
    ];
    if (!(file instanceof File) || file.size === 0) {
      setError("Choose a document to upload.");
      return;
    }
    if (!allowedTypes.includes(file.type) || file.size > 20 * 1024 * 1024) {
      setError("Use a PDF, JPEG, PNG, or plain-text file smaller than 20 MB.");
      return;
    }
    if (documentType.length < 2 || documentType.length > 80) {
      setError("Document type must be between 2 and 80 characters.");
      return;
    }

    await mutate(async () => {
      const safeName = file.name
        .normalize("NFKC")
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(-100);
      const path = `${organization.id}/riders/${riderId}/${crypto.randomUUID()}-${safeName}`;
      const upload = await client.storage
        .from("organization-documents")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (upload.error) throw new Error(upload.error.message);

      const metadata = await client.from("rider_documents").insert({
        organization_id: organization.id,
        rider_id: riderId,
        name: file.name.slice(0, 255),
        document_type: documentType,
        storage_object_path: path,
        mime_type: file.type,
        size_bytes: file.size,
        uploaded_by: userId,
      });
      if (metadata.error) {
        const cleanup = await client.storage
          .from("organization-documents")
          .remove([path]);
        if (cleanup.error) {
          throw new Error(
            `${metadata.error.message}. The uploaded file could not be removed: ${cleanup.error.message}`,
          );
        }
        throw new Error(metadata.error.message);
      }
      form.reset();
    }, "Rider document uploaded to private storage.");
  }

  async function updateIncidentStatus(incidentId: string, status: string) {
    if (!["open", "investigating", "resolved", "closed"].includes(status)) {
      setError("Choose a valid incident status.");
      return;
    }
    await mutate(async () => {
      const result = await client
        .from("rider_incidents")
        .update({ status })
        .eq("id", incidentId)
        .eq("organization_id", organization.id);
      isError(result);
    }, "Incident status updated.");
  }

  async function openDocument(path: string) {
    setError(null);
    const preview = window.open("about:blank", "_blank");
    if (!preview) {
      setError("Allow pop-ups to open private rider documents.");
      return;
    }
    preview.opener = null;
    try {
      const { data: signedUrl, error: signedUrlError } = await client.storage
        .from("organization-documents")
        .createSignedUrl(path, 300);
      if (signedUrlError) {
        preview.close();
        setError(signedUrlError.message);
        return;
      }
      preview.location.assign(signedUrl.signedUrl);
    } catch (signingError) {
      preview.close();
      setError(messageFromError(signingError));
    }
  }

  const filteredRiders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.riders.filter((rider) => {
      const matchesQuery =
        !query ||
        [rider.full_name, rider.phone, rider.license_number]
          .filter(Boolean)
          .some((value) => value?.toLowerCase().includes(query));
      return (
        matchesQuery &&
        (statusFilter === "all" || rider.status === statusFilter)
      );
    });
  }, [data.riders, search, statusFilter]);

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
        <SummaryCard label="Registered riders" value={data.riders.length} />
        <SummaryCard
          label="Available"
          value={
            data.riders.filter(
              (rider) =>
                rider.availability === "available" && rider.status === "active",
            ).length
          }
        />
        <SummaryCard
          label="Open incidents"
          value={
            data.incidents.filter(
              (item) =>
                item.status === "open" || item.status === "investigating",
            ).length
          }
        />
      </div>

      {canManageRiders && (
        <FormSection
          title={editing ? "Edit rider profile" : "Register rider"}
          description="Store verified contact and licence information. Use the records below for agreements, attendance, documents, and incidents."
        >
          <form
            key={editing?.id ?? "new-rider"}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
            onSubmit={saveRider}
          >
            <FormField label="Full name">
              <TextInput
                name="fullName"
                minLength={2}
                maxLength={160}
                required
                defaultValue={editing?.full_name ?? ""}
              />
            </FormField>
            <FormField label="Phone">
              <TextInput
                name="phone"
                type="tel"
                maxLength={40}
                defaultValue={editing?.phone ?? ""}
              />
            </FormField>
            <FormField label="Licence number">
              <TextInput
                name="licenseNumber"
                maxLength={80}
                defaultValue={editing?.license_number ?? ""}
              />
            </FormField>
            <FormField label="Profile status">
              <SelectInput
                name="status"
                defaultValue={editing?.status ?? "active"}
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </SelectInput>
            </FormField>
            <FormField label="Availability">
              <SelectInput
                name="availability"
                defaultValue={editing?.availability ?? "available"}
              >
                <option value="available">Available</option>
                <option value="assigned">Assigned</option>
                <option value="unavailable">Unavailable</option>
                <option value="on_leave">On leave</option>
              </SelectInput>
            </FormField>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5">
              <Button type="submit" disabled={pending}>
                {pending
                  ? "Saving…"
                  : editing
                    ? "Save profile"
                    : "Register rider"}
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

      {canManageRiders && (
        <div className="grid gap-4 xl:grid-cols-2">
          {canManageFleet && (
            <FormSection title="Assign or reassign a motorcycle">
              <form
                className="grid gap-3 sm:grid-cols-3"
                onSubmit={assignMotorcycle}
              >
                <FormField label="Active rider">
                  <SelectInput name="riderId" required>
                    <option value="">Select rider</option>
                    {data.riders
                      .filter((rider) => rider.status === "active")
                      .map((rider) => (
                        <option key={rider.id} value={rider.id}>
                          {rider.full_name}
                        </option>
                      ))}
                  </SelectInput>
                </FormField>
                <FormField label="Operational motorcycle">
                  <SelectInput name="motorcycleId" required>
                    <option value="">Select motorcycle</option>
                    {data.motorcycles
                      .filter((motorcycle) =>
                        ["active", "idle"].includes(motorcycle.status),
                      )
                      .map((motorcycle) => (
                        <option key={motorcycle.id} value={motorcycle.id}>
                          {motorcycle.registration_number}
                        </option>
                      ))}
                  </SelectInput>
                </FormField>
                <div className="flex items-end">
                  <Button type="submit" disabled={pending}>
                    Assign motorcycle
                  </Button>
                </div>
              </form>
            </FormSection>
          )}
          <FormSection title="Daily attendance">
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={saveAttendance}
            >
              <FormField label="Rider">
                <SelectInput name="riderId" required>
                  <option value="">Select rider</option>
                  {data.riders
                    .filter((rider) => rider.status !== "archived")
                    .map((rider) => (
                      <option key={rider.id} value={rider.id}>
                        {rider.full_name}
                      </option>
                    ))}
                </SelectInput>
              </FormField>
              <FormField label="Date">
                <TextInput
                  name="attendanceDate"
                  type="date"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                  required
                />
              </FormField>
              <FormField label="Attendance">
                <SelectInput name="attendanceStatus">
                  <option value="present">Present</option>
                  <option value="late">Late</option>
                  <option value="absent">Absent</option>
                  <option value="excused">Excused</option>
                </SelectInput>
              </FormField>
              <FormField label="Notes">
                <TextInput name="attendanceNotes" maxLength={1000} />
              </FormField>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={pending}>
                  Save attendance
                </Button>
              </div>
            </form>
          </FormSection>
          <FormSection title="Rider agreement">
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={saveAgreement}
            >
              <FormField label="Rider">
                <SelectInput
                  name="agreementRiderId"
                  value={agreementRiderId}
                  onChange={(event) => {
                    setAgreementRiderId(event.target.value);
                    setAgreementDocumentPath("");
                  }}
                  required
                >
                  <option value="">Select rider</option>
                  {data.riders
                    .filter((rider) => rider.status !== "archived")
                    .map((rider) => (
                      <option key={rider.id} value={rider.id}>
                        {rider.full_name}
                      </option>
                    ))}
                </SelectInput>
              </FormField>
              <FormField label="Agreement title">
                <TextInput
                  name="agreementTitle"
                  minLength={2}
                  maxLength={180}
                  required
                />
              </FormField>
              <FormField label="Effective date">
                <TextInput name="effectiveDate" type="date" required />
              </FormField>
              <FormField label="Expiry date (optional)">
                <TextInput name="expiryDate" type="date" />
              </FormField>
              <FormField label="Agreement status">
                <SelectInput
                  name="agreementStatus"
                  required
                  defaultValue="draft"
                >
                  <option value="draft">Draft / not yet active</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="terminated">Terminated</option>
                </SelectInput>
              </FormField>
              <FormField label="Signed at (required for active agreements)">
                <TextInput name="signedAt" type="datetime-local" />
              </FormField>
              <FormField label="Signed agreement document">
                <SelectInput
                  name="signedDocumentPath"
                  value={agreementDocumentPath}
                  onChange={(event) =>
                    setAgreementDocumentPath(event.target.value)
                  }
                >
                  <option value="">Select a signed_agreement document</option>
                  {data.documents
                    .filter(
                      (document) =>
                        document.rider_id === agreementRiderId &&
                        document.document_type === "signed_agreement",
                    )
                    .map((document) => (
                      <option
                        key={document.id}
                        value={document.storage_object_path}
                      >
                        {document.name}
                      </option>
                    ))}
                </SelectInput>
              </FormField>
              <FormField label="Terms summary" className="sm:col-span-2">
                <TextArea name="agreementTerms" maxLength={4000} />
              </FormField>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={pending}>
                  Save agreement
                </Button>
              </div>
            </form>
          </FormSection>
          <FormSection title="Incident report">
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={saveIncident}>
              <FormField label="Rider">
                <SelectInput name="riderId" required>
                  <option value="">Select rider</option>
                  {data.riders
                    .filter((rider) => rider.status !== "archived")
                    .map((rider) => (
                      <option key={rider.id} value={rider.id}>
                        {rider.full_name}
                      </option>
                    ))}
                </SelectInput>
              </FormField>
              <FormField label="Related motorcycle (optional)">
                <SelectInput name="motorcycleId" defaultValue="">
                  <option value="">Not specified</option>
                  {data.motorcycles.map((motorcycle) => (
                    <option key={motorcycle.id} value={motorcycle.id}>
                      {motorcycle.registration_number}
                    </option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField label="Incident type">
                <TextInput
                  name="incidentType"
                  minLength={2}
                  maxLength={100}
                  required
                />
              </FormField>
              <FormField label="Severity">
                <SelectInput name="severity">
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </SelectInput>
              </FormField>
              <FormField label="Occurred at" className="sm:col-span-2">
                <TextInput name="occurredAt" type="datetime-local" required />
              </FormField>
              <FormField label="Description" className="sm:col-span-2">
                <TextArea
                  name="incidentDescription"
                  minLength={2}
                  maxLength={4000}
                  required
                />
              </FormField>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={pending}>
                  Save incident
                </Button>
              </div>
            </form>
          </FormSection>
          <FormSection
            title="Private rider documents"
            description="PDF, JPEG, PNG, or plain text. Maximum size: 20 MB."
          >
            <form
              className="grid gap-3 sm:grid-cols-3"
              onSubmit={uploadDocument}
            >
              <FormField label="Rider">
                <SelectInput name="documentRiderId" required>
                  <option value="">Select rider</option>
                  {data.riders
                    .filter((rider) => rider.status !== "archived")
                    .map((rider) => (
                      <option key={rider.id} value={rider.id}>
                        {rider.full_name}
                      </option>
                    ))}
                </SelectInput>
              </FormField>
              <FormField label="Document type">
                <TextInput
                  name="documentType"
                  placeholder="Licence, ID, signed_agreement, etc."
                  minLength={2}
                  maxLength={80}
                  required
                />
              </FormField>
              <FormField label="File">
                <TextInput
                  name="file"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.txt,application/pdf,image/jpeg,image/png,text/plain"
                  required
                  className="h-auto min-h-10 py-2"
                />
              </FormField>
              <div className="sm:col-span-3">
                <Button type="submit" disabled={pending}>
                  Upload private document
                </Button>
              </div>
            </form>
          </FormSection>
        </div>
      )}

      <FormSection
        title="Riders"
        description="Search profiles and review each rider's operational, legal, and financial history."
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_12rem]">
          <FormField label="Search riders">
            <TextInput
              type="search"
              placeholder="Name, phone, or licence number"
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
              {["active", "suspended", "inactive", "archived"].map((status) => (
                <option key={status} value={status}>
                  {status.replaceAll("_", " ")}
                </option>
              ))}
            </SelectInput>
          </FormField>
        </div>
        {loading ? (
          <p className="text-muted-foreground py-6 text-sm" role="status">
            Loading rider records…
          </p>
        ) : filteredRiders.length === 0 ? (
          <div className="rounded-xl border border-dashed px-4 py-10 text-center">
            <p className="font-medium">
              {data.riders.length
                ? "No riders match those filters."
                : "No riders registered yet."}
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              {data.riders.length
                ? "Try a different search or status."
                : canManageRiders
                  ? "Register the first rider above to begin assigning motorcycles and recording activity."
                  : "Ask an organization manager to register riders."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredRiders.map((rider) => {
              const riderAssignments = data.assignments.filter(
                (item) => item.rider_id === rider.id,
              );
              const activeAssignment = riderAssignments.find(
                (item) => item.status === "active",
              );
              const motorcycle = data.motorcycles.find(
                (item) => item.id === activeAssignment?.motorcycle_id,
              );
              const riderAgreements = data.agreements.filter(
                (item) => item.rider_id === rider.id,
              );
              const riderDocuments = data.documents.filter(
                (item) => item.rider_id === rider.id,
              );
              const riderAttendance = data.attendance.filter(
                (item) => item.rider_id === rider.id,
              );
              const riderIncidents = data.incidents.filter(
                (item) => item.rider_id === rider.id,
              );
              const riderStatement = data.statements.filter(
                (item) => item.rider_id === rider.id,
              );
              const postedStatementTotal = riderStatement
                .filter((item) => item.status === "posted")
                .reduce<Record<string, Record<string, number>>>(
                  (totals, item) => {
                    totals[item.type] ??= {};
                    totals[item.type][item.currency.trim()] =
                      (totals[item.type][item.currency.trim()] ?? 0) +
                      Number(item.amount);
                    return totals;
                  },
                  {},
                );

              return (
                <article
                  key={rider.id}
                  className="rounded-xl border p-4 sm:p-5"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold">
                          {rider.full_name}
                        </h3>
                        <StatusBadge status={rider.status} />
                        <StatusBadge status={rider.availability} />
                      </div>
                      <p className="text-muted-foreground mt-1 text-sm">
                        {[
                          rider.phone,
                          rider.license_number
                            ? `Licence ${rider.license_number}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "No phone or licence recorded"}
                      </p>
                      <p className="mt-2 text-sm">
                        Current motorcycle:{" "}
                        <span className="font-medium">
                          {motorcycle?.registration_number ?? "Unassigned"}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canManageRiders &&
                        canManageFleet &&
                        activeAssignment && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() => void endAssignment(rider)}
                          >
                            End assignment
                          </Button>
                        )}
                      {canManageRiders && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditing(rider)}
                        >
                          Edit
                        </Button>
                      )}
                      {canManageRiders && rider.status !== "archived" && (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={pending}
                          onClick={() => void archiveRider(rider)}
                        >
                          Archive
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2 xl:grid-cols-3">
                    <HistoryList
                      title="Assignment history"
                      empty="No assignments"
                    >
                      {riderAssignments.map((item) => {
                        const assignedMotorcycle = data.motorcycles.find(
                          (entry) => entry.id === item.motorcycle_id,
                        );
                        return (
                          <HistoryItem
                            key={item.id}
                            primary={
                              assignedMotorcycle?.registration_number ??
                              "Motorcycle"
                            }
                            secondary={`${formatDate(item.assigned_from)} – ${item.assigned_to ? formatDate(item.assigned_to) : "current"} · ${item.status}`}
                          />
                        );
                      })}
                    </HistoryList>
                    <HistoryList title="Agreements" empty="No agreements">
                      {riderAgreements.map((item) => (
                        <HistoryItem
                          key={item.id}
                          primary={item.title}
                          secondary={`${item.status} · ${formatDate(item.effective_date)}${item.expiry_date ? ` – ${formatDate(item.expiry_date)}` : ""}`}
                        />
                      ))}
                    </HistoryList>
                    <HistoryList
                      title="Attendance"
                      empty="No attendance recorded"
                    >
                      {riderAttendance.slice(0, 5).map((item) => (
                        <HistoryItem
                          key={item.id}
                          primary={`${formatDate(item.attendance_date)} · ${item.status}`}
                          secondary={item.notes || "No note"}
                        />
                      ))}
                    </HistoryList>
                    <HistoryList
                      title="Incidents"
                      empty="No incidents recorded"
                    >
                      {riderIncidents.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 border-b py-2 last:border-0"
                        >
                          <div>
                            <p className="text-sm font-medium">
                              {item.incident_type} · {item.severity}
                            </p>
                            <p className="text-muted-foreground text-xs">
                              {formatDate(item.occurred_at)} ·{" "}
                              {item.description}
                            </p>
                          </div>
                          {canManageRiders && (
                            <SelectInput
                              className="h-8 w-auto min-w-32"
                              aria-label={`Status for ${item.incident_type}`}
                              value={item.status}
                              disabled={pending}
                              onChange={(event) =>
                                void updateIncidentStatus(
                                  item.id,
                                  event.target.value,
                                )
                              }
                            >
                              {[
                                "open",
                                "investigating",
                                "resolved",
                                "closed",
                              ].map((status) => (
                                <option key={status} value={status}>
                                  {status}
                                </option>
                              ))}
                            </SelectInput>
                          )}
                        </div>
                      ))}
                    </HistoryList>
                    <HistoryList title="Private documents" empty="No documents">
                      {riderDocuments.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 border-b py-2 last:border-0"
                        >
                          <p className="min-w-0">
                            <span className="block truncate text-sm font-medium">
                              {item.name}
                            </span>
                            <span className="text-muted-foreground text-xs">
                              {item.document_type} ·{" "}
                              {formatDate(item.created_at)}
                            </span>
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void openDocument(item.storage_object_path)
                            }
                          >
                            Open
                          </Button>
                        </div>
                      ))}
                    </HistoryList>
                    <HistoryList
                      title="Rider statement"
                      empty="No linked transactions"
                    >
                      {Object.entries(postedStatementTotal).flatMap(
                        ([type, amounts]) =>
                          Object.entries(amounts).map(([currency, total]) => (
                            <p
                              className="border-b py-2 text-sm font-semibold last:border-0"
                              key={`${type}-${currency}`}
                            >
                              Posted {type} volume ·{" "}
                              {formatMoney(total, currency)}
                            </p>
                          )),
                      )}
                      {riderStatement.map((item) => (
                        <HistoryItem
                          key={item.id}
                          primary={`${item.type} · ${formatMoney(Number(item.amount), item.currency)}`}
                          secondary={`${formatDate(item.occurred_at)} · ${item.status}${item.description ? ` · ${item.description}` : ""}`}
                        />
                      ))}
                    </HistoryList>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </FormSection>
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
    status === "active" || status === "available" || status === "assigned"
      ? "bg-emerald-50 text-emerald-800"
      : status === "archived" || status === "inactive"
        ? "bg-muted text-muted-foreground"
        : "bg-amber-50 text-amber-800";
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

function HistoryList({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: React.ReactNode;
}) {
  const hasRecords = Array.isArray(children)
    ? children.length > 0
    : Boolean(children);
  return (
    <section className="bg-muted/50 rounded-lg p-3">
      <h4 className="text-sm font-medium">{title}</h4>
      {hasRecords ? (
        <div className="mt-2 divide-y">{children}</div>
      ) : (
        <p className="text-muted-foreground mt-2 text-xs">{empty}</p>
      )}
    </section>
  );
}

function HistoryItem({
  primary,
  secondary,
}: {
  primary: string;
  secondary: string;
}) {
  return (
    <div className="py-2">
      <p className="text-sm font-medium">{primary}</p>
      <p className="text-muted-foreground text-xs">{secondary}</p>
    </div>
  );
}
