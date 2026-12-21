"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { WorkspaceAccess } from "@/lib/supabase/use-workspace";
import {
  stakeholderGovernanceSchema,
  stakeholderSchema,
  positiveMoneyAmountSchema,
} from "@/lib/validations/stakeholder";
import { Button } from "@/components/ui/button";
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from "@/components/workspace/form-fields";

type Stakeholder = {
  id: string;
  name: string;
  stakeholder_type: string;
  email: string | null;
  phone: string | null;
  portal_user_id: string | null;
  status: string;
};

type Agreement = {
  id: string;
  stakeholder_id: string;
  title: string;
  status: string;
  arrangement_type: string | null;
  effective_date: string;
  expiry_date: string | null;
  currency: string | null;
  payment_amount: number | null;
  share_percentage: number | null;
  share_basis: string | null;
};

type GovernanceRequest = {
  id: string;
  stakeholder_id: string | null;
  agreement_id: string | null;
  request_type: string;
  amount: number | null;
  currency: string | null;
  details: Record<string, unknown>;
  status: string;
  created_at: string;
  review_note: string | null;
};

type Motorcycle = { id: string; registration_number: string };
type StakeholderRole = { stakeholder_id: string; role: string };
type OwnershipRecord = {
  id: string;
  stakeholder_id: string;
  motorcycle_id: string;
  ownership_percentage: number;
  effective_from: string;
  effective_to: string | null;
  status: string;
};

const requestTypes = [
  ["new_arrangement", "New agreement"],
  ["agreement_change", "Change an agreement"],
  ["ownership_change", "Motorcycle ownership change"],
  ["capital_withdrawal", "Capital withdrawal"],
  ["profit_distribution", "Profit distribution"],
  ["major_expenditure", "Major expenditure"],
] as const;

const arrangementTypes = [
  ["ownership", "Ownership"],
  ["loan", "Loan"],
  ["capital_commitment", "Capital commitment"],
  ["revenue_share", "Revenue share"],
  ["fixed_payment", "Fixed payment"],
  ["operational_partnership", "Operational partnership"],
  ["other", "Other"],
] as const;

export function StakeholderManagement({ access }: { access: WorkspaceAccess }) {
  const { client, organization, userId } = access;
  const [stakeholders, setStakeholders] = useState<Stakeholder[]>([]);
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [requests, setRequests] = useState<GovernanceRequest[]>([]);
  const [motorcycles, setMotorcycles] = useState<Motorcycle[]>([]);
  const [roles, setRoles] = useState<StakeholderRole[]>([]);
  const [ownershipRecords, setOwnershipRecords] = useState<OwnershipRecord[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canManage =
    organization.isFounder ||
    organization.permissions.includes("manage_stakeholders");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        stakeholderResult,
        agreementResult,
        requestResult,
        motorcycleResult,
        roleResult,
        ownershipResult,
      ] = await Promise.all([
        client
          .from("stakeholders")
          .select("id,name,stakeholder_type,email,phone,portal_user_id,status")
          .eq("organization_id", organization.id)
          .order("name"),
        client
          .from("stakeholder_agreements")
          .select(
            "id,stakeholder_id,title,status,arrangement_type,effective_date,expiry_date,currency,payment_amount,share_percentage,share_basis",
          )
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false }),
        client
          .from("stakeholder_governance_requests")
          .select(
            "id,stakeholder_id,agreement_id,request_type,amount,currency,details,status,created_at,review_note",
          )
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false }),
        client
          .from("motorcycles")
          .select("id,registration_number")
          .eq("organization_id", organization.id)
          .order("registration_number"),
        client
          .from("stakeholder_relationship_roles")
          .select("stakeholder_id,role")
          .eq("organization_id", organization.id),
        client
          .from("ownership_records")
          .select(
            "id,stakeholder_id,motorcycle_id,ownership_percentage,effective_from,effective_to,status",
          )
          .eq("organization_id", organization.id)
          .order("effective_from", { ascending: false }),
      ]);

      const firstError =
        stakeholderResult.error ??
        agreementResult.error ??
        requestResult.error ??
        motorcycleResult.error ??
        roleResult.error ??
        ownershipResult.error;
      if (firstError) {
        setError(firstError.message);
      } else {
        setStakeholders((stakeholderResult.data ?? []) as Stakeholder[]);
        setAgreements((agreementResult.data ?? []) as Agreement[]);
        setRequests((requestResult.data ?? []) as GovernanceRequest[]);
        setMotorcycles((motorcycleResult.data ?? []) as Motorcycle[]);
        setRoles((roleResult.data ?? []) as StakeholderRole[]);
        setOwnershipRecords((ownershipResult.data ?? []) as OwnershipRecord[]);
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load stakeholder records.",
      );
    } finally {
      setLoading(false);
    }
  }, [client, organization.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createStakeholder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const parsed = stakeholderSchema.safeParse({
      name: formData.get("name"),
      stakeholderType: formData.get("stakeholderType"),
      email: formData.get("email") || "",
      phone: formData.get("phone") || "",
      role: formData.get("role"),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the stakeholder details.",
      );
      return;
    }
    if (!parsed.data.email && !parsed.data.phone) {
      setError("Enter at least one contact method.");
      return;
    }

    const { data, error: insertError } = await client
      .from("stakeholders")
      .insert({
        organization_id: organization.id,
        name: parsed.data.name,
        stakeholder_type: parsed.data.stakeholderType,
        email: parsed.data.email || null,
        phone: parsed.data.phone || null,
      })
      .select("id")
      .single();
    if (insertError) {
      setError(insertError.message);
      return;
    }

    const { error: roleError } = await client
      .from("stakeholder_relationship_roles")
      .insert({
        organization_id: organization.id,
        stakeholder_id: data.id,
        role: parsed.data.role,
      });
    if (roleError) {
      setError(
        `Stakeholder was created, but the relationship role was not saved: ${roleError.message}`,
      );
      await load();
      return;
    }
    form.reset();
    setNotice("Stakeholder created.");
    await load();
  }

  async function submitGovernanceRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const form = event.currentTarget;
    const formData = new FormData(form);
    const parsed = stakeholderGovernanceSchema.safeParse({
      requestType: formData.get("requestType"),
      stakeholderId: formData.get("stakeholderId") || "",
      agreementId: formData.get("agreementId") || "",
      motorcycleId: formData.get("motorcycleId") || "",
      supersedeOwnershipId: formData.get("supersedeOwnershipId") || "",
      title: formData.get("title") || "",
      arrangementType: formData.get("arrangementType"),
      terms: formData.get("terms") || "",
      effectiveDate: formData.get("effectiveDate") || "",
      amount: formData.get("amount") || "",
      currency: formData.get("currency") || "KES",
      paymentFrequency: formData.get("paymentFrequency"),
      paymentAmount: formData.get("paymentAmount") || "",
      sharePercentage: formData.get("sharePercentage") || "",
      shareBasis: formData.get("shareBasis"),
      capitalCommitment: formData.get("capitalCommitment") || "",
      loanPrincipal: formData.get("loanPrincipal") || "",
      interestRate: formData.get("interestRate") || "",
      ownershipPercentage: formData.get("ownershipPercentage") || "",
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the request details.");
      return;
    }

    const value = parsed.data;
    const type = value.requestType;
    const requiresStakeholder = type !== "major_expenditure";
    if (requiresStakeholder && !value.stakeholderId) {
      setError("Select the stakeholder for this request.");
      return;
    }
    const details: Record<string, string> = {};
    if (type === "new_arrangement" || type === "agreement_change") {
      if (!value.title && type === "new_arrangement") {
        setError("Enter an agreement title.");
        return;
      }
      if (type === "new_arrangement" && !value.effectiveDate) {
        setError("Choose the agreement's effective date.");
        return;
      }
      if (type === "new_arrangement" && !value.arrangementType) {
        setError("Choose the arrangement type.");
        return;
      }
      if (value.title) details.title = value.title;
      if (value.terms) details.terms = value.terms;
      if (value.effectiveDate) details.effective_date = value.effectiveDate;
      if (value.arrangementType)
        details.arrangement_type = value.arrangementType;
      if (value.paymentFrequency)
        details.payment_frequency = value.paymentFrequency;
      if (value.paymentAmount) details.payment_amount = value.paymentAmount;
      if (value.currency) details.currency = value.currency;
      if (value.sharePercentage)
        details.share_percentage = value.sharePercentage;
      if (value.shareBasis) details.share_basis = value.shareBasis;
      if (value.capitalCommitment)
        details.capital_commitment = value.capitalCommitment;
      if (value.loanPrincipal) details.loan_principal = value.loanPrincipal;
      if (value.interestRate) details.interest_rate = value.interestRate;
      if (type === "agreement_change" && !value.agreementId) {
        setError("Select the agreement to change.");
        return;
      }
    }
    let amount: number | null = null;
    if (
      type === "capital_withdrawal" ||
      type === "profit_distribution" ||
      type === "major_expenditure"
    ) {
      const amountResult = positiveMoneyAmountSchema.safeParse(value.amount);
      if (!amountResult.success) {
        setError(
          amountResult.error.issues[0]?.message ?? "Enter a valid amount.",
        );
        return;
      }
      amount = Number(value.amount);
      if (!Number.isSafeInteger(Math.round(amount * 100))) {
        setError("Amount is outside the supported range.");
        return;
      }
      details.description = value.terms || value.title;
      if (!details.description) {
        setError("Describe the reason for this financial request.");
        return;
      }
    }
    let motorcycleId: string | null = null;
    if (type === "ownership_change") {
      if (!value.motorcycleId || !value.effectiveDate) {
        setError("Select a motorcycle and effective date.");
        return;
      }
      const ownershipPercentage = Number(value.ownershipPercentage);
      if (!(ownershipPercentage > 0 && ownershipPercentage <= 100)) {
        setError(
          "Ownership percentage must be greater than 0 and no more than 100.",
        );
        return;
      }
      motorcycleId = value.motorcycleId;
      details.motorcycle_id = value.motorcycleId;
      details.effective_from = value.effectiveDate;
      details.ownership_percentage = value.ownershipPercentage;
      if (value.terms) details.description = value.terms;
      if (value.supersedeOwnershipId) {
        details.supersede_ownership_id = value.supersedeOwnershipId;
      }
    }
    if (type === "agreement_change" && Object.keys(details).length === 0) {
      setError(
        "Enter at least one agreement change before submitting the request.",
      );
      return;
    }

    const documentFile = formData.get("agreementDocument");
    if (documentFile instanceof File && documentFile.size > 0) {
      if (type !== "new_arrangement" && type !== "agreement_change") {
        setError(
          "A signed document can only be attached to an agreement request.",
        );
        return;
      }
      const allowedTypes = [
        "application/pdf",
        "image/jpeg",
        "image/png",
        "text/plain",
      ];
      if (!value.stakeholderId) {
        setError(
          "Choose a stakeholder before attaching an agreement document.",
        );
        return;
      }
      if (
        !allowedTypes.includes(documentFile.type) ||
        documentFile.size > 20 * 1024 * 1024
      ) {
        setError(
          "Use a PDF, JPEG, PNG, or plain-text agreement file smaller than 20 MB.",
        );
        return;
      }
      const safeName = documentFile.name
        .normalize("NFKC")
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(-100);
      const documentPath = `${organization.id}/stakeholders/${value.stakeholderId}/${crypto.randomUUID()}-${safeName}`;
      const upload = await client.storage
        .from("organization-documents")
        .upload(documentPath, documentFile, {
          contentType: documentFile.type,
          upsert: false,
        });
      if (upload.error) {
        setError(upload.error.message);
        return;
      }
      const metadata = await client.from("organization_documents").insert({
        organization_id: organization.id,
        storage_bucket: "organization-documents",
        storage_object_path: documentPath,
        name: documentFile.name.slice(0, 255),
        mime_type: documentFile.type,
        size_bytes: documentFile.size,
        uploaded_by: userId,
      });
      if (metadata.error) {
        const cleanup = await client.storage
          .from("organization-documents")
          .remove([documentPath]);
        setError(
          cleanup.error
            ? `${metadata.error.message}. The private upload could not be removed: ${cleanup.error.message}`
            : metadata.error.message,
        );
        return;
      }
      details.document_path = documentPath;
    }

    const { error: requestError } = await client
      .from("stakeholder_governance_requests")
      .insert({
        organization_id: organization.id,
        stakeholder_id: value.stakeholderId || null,
        agreement_id: type === "agreement_change" ? value.agreementId : null,
        motorcycle_id: motorcycleId,
        request_type: type,
        amount,
        currency: amount === null ? null : value.currency,
        details,
        submitted_by: userId,
      });
    if (requestError) {
      setError(
        details.document_path
          ? `${requestError.message}. The uploaded agreement file remains private in organization documents and was not linked to this request.`
          : requestError.message,
      );
      return;
    }
    form.reset();
    setNotice("Request submitted for founder review.");
    await load();
  }

  async function reviewRequest(
    requestId: string,
    approve: boolean,
    note?: string,
  ) {
    setError(null);
    const reviewNote = note ?? (approve ? "Approved after review." : "");
    if (!approve && !reviewNote.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    const { error: reviewError } = await client.rpc(
      "review_stakeholder_governance_request",
      {
        p_request_id: requestId,
        p_approve: approve,
        p_note: reviewNote,
      },
    );
    if (reviewError) {
      setError(reviewError.message);
      return;
    }
    setNotice(approve ? "Request approved." : "Request rejected.");
    await load();
  }

  async function linkPortalAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    const stakeholderId = String(formData.get("portalStakeholderId") ?? "");
    const userIdValue = String(formData.get("portalUserId") ?? "").trim();
    if (!stakeholderId || !userIdValue) {
      setError(
        "Choose a stakeholder and enter an existing Supabase Auth user ID.",
      );
      return;
    }
    const { error: linkError } = await client.rpc(
      "link_stakeholder_portal_user",
      {
        p_organization_id: organization.id,
        p_stakeholder_id: stakeholderId,
        p_user_id: userIdValue,
      },
    );
    if (linkError) {
      setError(linkError.message);
      return;
    }
    setNotice("Stakeholder portal account linked.");
    await load();
  }

  if (!canManage) {
    return (
      <section className="rounded-2xl border border-dashed bg-white p-6">
        <h2 className="font-semibold">Stakeholder workspace access required</h2>
        <p className="text-muted-foreground mt-2 text-sm">
          This workspace is limited to founders and users with
          stakeholder-management permission.
        </p>
      </section>
    );
  }

  if (loading) {
    return (
      <p className="text-muted-foreground py-8 text-sm">
        Loading stakeholder records…
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <p
          className="bg-destructive/10 text-destructive rounded-xl p-3 text-sm"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p className="bg-primary/10 rounded-xl p-3 text-sm" role="status">
          {notice}
        </p>
      )}
      <section className="grid gap-4 xl:grid-cols-2">
        <form
          onSubmit={createStakeholder}
          className="space-y-4 rounded-2xl border bg-white p-4 sm:p-6"
        >
          <div>
            <h2 className="font-semibold">Add stakeholder</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Create the relationship record first; agreements and ownership
              changes require approval.
            </p>
          </div>
          <FormField label="Name">
            <TextInput name="name" required maxLength={160} />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Stakeholder type">
              <SelectInput name="stakeholderType" defaultValue="individual">
                <option value="individual">Individual</option>
                <option value="company">Company</option>
                <option value="trust">Trust</option>
                <option value="partner">Partner</option>
              </SelectInput>
            </FormField>
            <FormField label="Relationship role">
              <SelectInput
                name="role"
                defaultValue="other_contractual_stakeholder"
              >
                <option value="founder">Founder</option>
                <option value="shareholder">Shareholder</option>
                <option value="motorcycle_asset_owner">
                  Motorcycle asset owner
                </option>
                <option value="capital_contributor">Capital contributor</option>
                <option value="lender">Lender</option>
                <option value="operational_partner">Operational partner</option>
                <option value="other_contractual_stakeholder">
                  Other contractual stakeholder
                </option>
              </SelectInput>
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Email">
              <TextInput type="email" name="email" maxLength={254} />
            </FormField>
            <FormField label="Phone">
              <TextInput name="phone" maxLength={40} />
            </FormField>
          </div>
          <Button type="submit">Add stakeholder</Button>
        </form>

        <form
          onSubmit={submitGovernanceRequest}
          className="space-y-4 rounded-2xl border bg-white p-4 sm:p-6"
        >
          <div>
            <h2 className="font-semibold">Submit an approval request</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Approving a financial request records governance approval only. It
              does not create or post a financial transaction.
            </p>
          </div>
          <FormField label="Request type">
            <SelectInput name="requestType" defaultValue="new_arrangement">
              {requestTypes.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="Stakeholder">
            <SelectInput name="stakeholderId" defaultValue="">
              <option value="">Select stakeholder</option>
              {stakeholders.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="Agreement (for agreement changes)">
            <SelectInput name="agreementId" defaultValue="">
              <option value="">Select agreement</option>
              {agreements.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} —{" "}
                  {stakeholders.find((s) => s.id === item.stakeholder_id)
                    ?.name ?? "Stakeholder"}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Agreement title">
              <TextInput name="title" maxLength={180} />
            </FormField>
            <FormField label="Arrangement type">
              <SelectInput name="arrangementType" defaultValue="">
                <option value="">Select type</option>
                {arrangementTypes.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Effective date">
              <TextInput type="date" name="effectiveDate" />
            </FormField>
            <FormField label="Payment frequency">
              <SelectInput name="paymentFrequency" defaultValue="">
                <option value="">Not specified</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="once">Once</option>
                <option value="custom">Custom</option>
              </SelectInput>
            </FormField>
          </div>
          <FormField label="Agreement terms or request reason">
            <TextArea name="terms" maxLength={6000} />
          </FormField>
          <FormField label="Signed agreement document (optional)">
            <TextInput
              name="agreementDocument"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.txt,application/pdf,image/jpeg,image/png,text/plain"
              className="h-auto min-h-10 py-2"
            />
          </FormField>
          <fieldset className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
            <legend className="px-1 text-sm font-medium">
              Optional agreement values
            </legend>
            <FormField label="Payment amount">
              <TextInput name="paymentAmount" inputMode="decimal" />
            </FormField>
            <FormField label="Share percentage">
              <TextInput name="sharePercentage" inputMode="decimal" />
            </FormField>
            <FormField label="Share basis">
              <SelectInput name="shareBasis" defaultValue="">
                <option value="">Not specified</option>
                <option value="gross_revenue">Gross revenue</option>
                <option value="net_profit">Net profit</option>
                <option value="other">Other (see terms)</option>
              </SelectInput>
            </FormField>
            <FormField label="Capital commitment">
              <TextInput name="capitalCommitment" inputMode="decimal" />
            </FormField>
            <FormField label="Loan principal">
              <TextInput name="loanPrincipal" inputMode="decimal" />
            </FormField>
            <FormField label="Interest rate (%)">
              <TextInput name="interestRate" inputMode="decimal" />
            </FormField>
          </fieldset>
          <fieldset className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2">
            <legend className="px-1 text-sm font-medium">
              Ownership proposal
            </legend>
            <FormField label="Motorcycle">
              <SelectInput name="motorcycleId" defaultValue="">
                <option value="">Select motorcycle</option>
                {motorcycles.map((bike) => (
                  <option key={bike.id} value={bike.id}>
                    {bike.registration_number}
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Ownership percentage">
              <TextInput name="ownershipPercentage" inputMode="decimal" />
            </FormField>
            <FormField label="Replace existing ownership (optional)">
              <SelectInput name="supersedeOwnershipId" defaultValue="">
                <option value="">No existing share to replace</option>
                {ownershipRecords
                  .filter((record) => record.status === "active")
                  .map((record) => (
                    <option key={record.id} value={record.id}>
                      {motorcycles.find(
                        (bike) => bike.id === record.motorcycle_id,
                      )?.registration_number ?? "Motorcycle"}{" "}
                      ·{" "}
                      {stakeholders.find(
                        (person) => person.id === record.stakeholder_id,
                      )?.name ?? "Stakeholder"}{" "}
                      · {record.ownership_percentage}% since{" "}
                      {record.effective_from}
                    </option>
                  ))}
              </SelectInput>
            </FormField>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Requested amount">
              <TextInput name="amount" inputMode="decimal" />
            </FormField>
            <FormField label="Currency">
              <TextInput name="currency" defaultValue="KES" maxLength={3} />
            </FormField>
            <div className="self-end">
              <Button type="submit" className="w-full">
                Submit request
              </Button>
            </div>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <h2 className="font-semibold">Stakeholders</h2>
        {stakeholders.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No stakeholder records yet. Add the first relationship above.
          </p>
        ) : (
          <div className="mt-4 divide-y">
            {stakeholders.map((item) => (
              <article
                key={item.id}
                className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <h3 className="font-medium">{item.name}</h3>
                  <p className="text-muted-foreground text-sm">
                    {item.stakeholder_type} ·{" "}
                    {[item.email, item.phone].filter(Boolean).join(" · ") ||
                      "No contact details"}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {roles
                      .filter((role) => role.stakeholder_id === item.id)
                      .map((role) => role.role.replaceAll("_", " "))
                      .join(" · ") || "No relationship role recorded"}
                  </p>
                </div>
                <span className="text-muted-foreground text-xs">
                  {item.portal_user_id ? "Portal linked" : "No portal account"}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <h2 className="font-semibold">Agreements</h2>
        {agreements.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No agreements have been approved yet.
          </p>
        ) : (
          <div className="mt-4 divide-y">
            {agreements.map((agreement) => (
              <article key={agreement.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-medium">{agreement.title}</h3>
                  <span className="bg-muted rounded-full px-2.5 py-1 text-xs">
                    {agreement.status}
                  </span>
                </div>
                <p className="text-muted-foreground mt-1 text-sm">
                  {stakeholders.find(
                    (item) => item.id === agreement.stakeholder_id,
                  )?.name ?? "Stakeholder"}{" "}
                  · {agreement.arrangement_type ?? "Terms not classified"} ·
                  effective {agreement.effective_date}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {agreement.payment_amount != null
                    ? `${agreement.currency ?? ""} ${agreement.payment_amount} `
                    : ""}
                  {agreement.share_percentage != null
                    ? `· ${agreement.share_percentage}% of ${agreement.share_basis}`
                    : ""}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <h2 className="font-semibold">Approval queue</h2>
        {requests.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No governance requests have been submitted.
          </p>
        ) : (
          <div className="mt-4 divide-y">
            {requests.map((request) => (
              <article
                key={request.id}
                className="flex flex-col gap-3 py-4 lg:flex-row lg:items-start lg:justify-between"
              >
                <div>
                  <h3 className="font-medium">
                    {request.request_type.replaceAll("_", " ")}
                  </h3>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {request.stakeholder_id
                      ? stakeholders.find(
                          (item) => item.id === request.stakeholder_id,
                        )?.name
                      : "Organization"}{" "}
                    ·{" "}
                    {request.amount != null
                      ? `${request.currency} ${request.amount}`
                      : "No financial amount"}{" "}
                    · {new Date(request.created_at).toLocaleDateString()}
                  </p>
                  {typeof request.details.description === "string" && (
                    <p className="mt-2 text-sm">
                      {request.details.description}
                    </p>
                  )}
                  {request.review_note && (
                    <p className="text-muted-foreground mt-2 text-sm">
                      Review: {request.review_note}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-muted rounded-full px-2.5 py-1 text-xs">
                    {request.status}
                  </span>
                  {organization.isFounder && request.status === "pending" && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => {
                          if (
                            window.confirm(
                              "Approve this stakeholder governance request?",
                            )
                          ) {
                            void reviewRequest(request.id, true);
                          }
                        }}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const reason = window.prompt("Reason for rejection");
                          if (reason?.trim())
                            void reviewRequest(request.id, false, reason);
                        }}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <h2 className="font-semibold">Legal motorcycle ownership</h2>
        {ownershipRecords.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No motorcycle ownership records have been approved.
          </p>
        ) : (
          <div className="mt-4 divide-y">
            {ownershipRecords.map((record) => (
              <article
                key={record.id}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <h3 className="font-medium">
                    {motorcycles.find(
                      (bike) => bike.id === record.motorcycle_id,
                    )?.registration_number ?? "Motorcycle"}
                  </h3>
                  <p className="text-muted-foreground text-sm">
                    {stakeholders.find(
                      (person) => person.id === record.stakeholder_id,
                    )?.name ?? "Stakeholder"}{" "}
                    · {record.ownership_percentage}%
                  </p>
                </div>
                <p className="text-muted-foreground text-xs">
                  {record.status} · {record.effective_from}
                  {record.effective_to ? ` to ${record.effective_to}` : ""}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {organization.isFounder && (
        <form
          onSubmit={linkPortalAccount}
          className="grid gap-3 rounded-2xl border bg-white p-4 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end sm:p-6"
        >
          <FormField label="Stakeholder">
            <SelectInput name="portalStakeholderId" defaultValue="">
              <option value="">Select stakeholder</option>
              {stakeholders.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="Existing Supabase Auth user ID">
            <TextInput
              name="portalUserId"
              placeholder="UUID from the Auth user record"
            />
          </FormField>
          <Button type="submit">Link portal account</Button>
        </form>
      )}
      <p className="text-muted-foreground text-xs">
        Stakeholders access their own information at{" "}
        <a className="underline" href="/stakeholder">
          /stakeholder
        </a>
        . Only link an Auth account after verifying the person’s identity and
        agreement authority.
      </p>
    </div>
  );
}
