"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { WorkspaceAccess } from "@/lib/supabase/use-workspace";
import { serviceListingSchema } from "@/lib/validations/growth";
import { Button } from "@/components/ui/button";
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from "@/components/workspace/form-fields";

type BusinessProfile = {
  organization_id: string;
  display_name: string;
  tagline: string | null;
  summary: string;
  contact_email: string | null;
  contact_phone: string | null;
  is_published: boolean;
};

type Service = {
  id: string;
  name: string;
  category: string;
  summary: string;
  service_details: string | null;
  status: string;
  is_published: boolean;
};

type Customer = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  created_at: string;
};

type ServiceRequest = {
  id: string;
  customer_id: string;
  service_id: string;
  request_details: string;
  status: string;
  assigned_to: string | null;
  mobility_booking: boolean;
  created_at: string;
};

type PartnershipEnquiry = {
  id: string;
  organization_name: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  enquiry: string;
  status: string;
  created_at: string;
};

type RiderApplication = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  license_number: string | null;
  years_experience: number | null;
  availability: string | null;
  application_note: string | null;
  status: string;
  created_at: string;
};

type Member = { user_id: string; display_name: string; role_name: string };
type Activity = {
  id: string;
  subject_type: string;
  new_status: string;
  note: string | null;
  created_at: string;
};

const serviceCategories = [
  ["motorcycle_transport", "Motorcycle transport"],
  ["delivery", "Delivery"],
  ["fleet_services", "Fleet services"],
  ["maintenance", "Maintenance"],
  ["corporate_partnership", "Corporate partnership"],
  ["other", "Other"],
] as const;

const requestTransitions: Record<string, string[]> = {
  new: ["triaged", "cancelled"],
  triaged: ["assigned", "in_progress", "closed", "cancelled"],
  assigned: ["triaged", "in_progress", "cancelled"],
  in_progress: ["completed", "triaged", "cancelled"],
  completed: ["closed"],
};

const partnershipTransitions: Record<string, string[]> = {
  new: ["reviewing", "rejected", "closed"],
  reviewing: ["approved", "rejected", "closed"],
  approved: ["closed"],
  rejected: ["closed"],
};

const applicationTransitions: Record<string, string[]> = {
  new: ["screening", "rejected", "withdrawn"],
  screening: ["shortlisted", "interview", "rejected", "withdrawn"],
  shortlisted: ["interview", "accepted", "rejected", "withdrawn"],
  interview: ["accepted", "rejected", "withdrawn"],
};

export function GrowthManagement({ access }: { access: WorkspaceAccess }) {
  const { client, organization, userId } = access;
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [partnerships, setPartnerships] = useState<PartnershipEnquiry[]>([]);
  const [applications, setApplications] = useState<RiderApplication[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canManage =
    organization.isFounder ||
    organization.permissions.includes("manage_growth");
  const canEditProfile = organization.isFounder;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        profileResult,
        serviceResult,
        customerResult,
        requestResult,
        partnershipResult,
        applicationResult,
        memberResult,
        activityResult,
      ] = await Promise.all([
        client
          .from("public_business_profiles")
          .select(
            "organization_id,display_name,tagline,summary,contact_email,contact_phone,is_published",
          )
          .eq("organization_id", organization.id)
          .maybeSingle(),
        client
          .from("service_catalog")
          .select(
            "id,name,category,summary,service_details,status,is_published",
          )
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false }),
        client
          .from("public_customer_records")
          .select("id,full_name,email,phone,created_at")
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .limit(100),
        client
          .from("service_requests")
          .select(
            "id,customer_id,service_id,request_details,status,assigned_to,created_at,mobility_booking",
          )
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .limit(100),
        client
          .from("partnership_enquiries")
          .select(
            "id,organization_name,contact_name,email,phone,enquiry,status,created_at",
          )
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .limit(100),
        client
          .from("rider_recruitment_applications")
          .select(
            "id,full_name,email,phone,license_number,years_experience,availability,application_note,status,created_at",
          )
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .limit(100),
        client
          .from("organization_member_directory")
          .select("user_id,display_name,role_name")
          .eq("organization_id", organization.id),
        client
          .from("growth_activity")
          .select("id,subject_type,new_status,note,created_at")
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      const firstError =
        profileResult.error ??
        serviceResult.error ??
        customerResult.error ??
        requestResult.error ??
        partnershipResult.error ??
        applicationResult.error ??
        memberResult.error ??
        activityResult.error;
      if (firstError) {
        setError(firstError.message);
      } else {
        setProfile((profileResult.data as BusinessProfile | null) ?? null);
        setServices((serviceResult.data ?? []) as Service[]);
        setCustomers((customerResult.data ?? []) as Customer[]);
        setRequests((requestResult.data ?? []) as ServiceRequest[]);
        setPartnerships((partnershipResult.data ?? []) as PartnershipEnquiry[]);
        setApplications((applicationResult.data ?? []) as RiderApplication[]);
        setMembers((memberResult.data ?? []) as Member[]);
        setActivity((activityResult.data ?? []) as Activity[]);
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load growth management records.",
      );
    } finally {
      setLoading(false);
    }
  }, [client, organization.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!canEditProfile) {
      setError(
        "Only a founder can publish or change the public business profile.",
      );
      return;
    }
    const data = new FormData(event.currentTarget);
    const values = {
      organization_id: organization.id,
      display_name: String(data.get("displayName") ?? "").trim(),
      tagline: String(data.get("tagline") ?? "").trim() || null,
      summary: String(data.get("summary") ?? "").trim(),
      contact_email:
        String(data.get("contactEmail") ?? "")
          .trim()
          .toLowerCase() || null,
      contact_phone: String(data.get("contactPhone") ?? "").trim() || null,
      is_published: data.get("isPublished") === "on",
      updated_by: userId,
    };
    if (
      values.display_name.length < 2 ||
      values.display_name.length > 160 ||
      values.summary.length < 10 ||
      values.summary.length > 1200
    ) {
      setError(
        "Business name must be 2–160 characters and summary 10–1200 characters.",
      );
      return;
    }
    if (!values.contact_email && !values.contact_phone) {
      setError("Provide at least one public contact method.");
      return;
    }
    if (
      values.contact_email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.contact_email)
    ) {
      setError("Enter a valid public contact email.");
      return;
    }
    const { error: saveError } = await client
      .from("public_business_profiles")
      .upsert(values, { onConflict: "organization_id" });
    if (saveError) {
      setError(saveError.message);
      return;
    }
    setNotice(
      values.is_published
        ? "Public business profile published."
        : "Public business profile saved as unpublished.",
    );
    await load();
  }

  async function createService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = serviceListingSchema.safeParse({
      name: data.get("serviceName"),
      category: data.get("serviceCategory"),
      summary: data.get("serviceSummary"),
      serviceDetails: data.get("serviceDetails") || "",
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the service listing.");
      return;
    }
    const { error: insertError } = await client.from("service_catalog").insert({
      organization_id: organization.id,
      name: parsed.data.name,
      category: parsed.data.category,
      summary: parsed.data.summary,
      service_details: parsed.data.serviceDetails || null,
      status: data.get("serviceStatus"),
      is_published: data.get("servicePublished") === "on",
      created_by: userId,
    });
    if (insertError) {
      setError(insertError.message);
      return;
    }
    form.reset();
    setNotice("Service listing saved.");
    await load();
  }

  async function updateService(
    service: Service,
    status: string,
    isPublished: boolean,
  ) {
    setError(null);
    const { error: updateError } = await client
      .from("service_catalog")
      .update({ status, is_published: isPublished })
      .eq("id", service.id)
      .eq("organization_id", organization.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice("Service listing updated.");
    await load();
  }

  async function editService(
    event: FormEvent<HTMLFormElement>,
    serviceId: string,
  ) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = serviceListingSchema.safeParse({
      name: data.get("name"),
      category: data.get("category"),
      summary: data.get("summary"),
      serviceDetails: data.get("serviceDetails") || "",
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the service listing.");
      return;
    }
    const { error: editError } = await client
      .from("service_catalog")
      .update({
        name: parsed.data.name,
        category: parsed.data.category,
        summary: parsed.data.summary,
        service_details: parsed.data.serviceDetails || null,
      })
      .eq("id", serviceId)
      .eq("organization_id", organization.id);
    if (editError) {
      setError(editError.message);
      return;
    }
    setNotice("Service listing details updated.");
    await load();
  }

  async function updateCustomer(
    event: FormEvent<HTMLFormElement>,
    customerId: string,
  ) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const data = new FormData(event.currentTarget);
    const fullName = String(data.get("fullName") ?? "").trim();
    const email =
      String(data.get("email") ?? "")
        .trim()
        .toLowerCase() || null;
    const phone = String(data.get("phone") ?? "").trim() || null;
    if (fullName.length < 2 || fullName.length > 160 || (!email && !phone)) {
      setError("Enter a customer name and at least one contact method.");
      return;
    }
    if (
      email &&
      (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    ) {
      setError("Enter a valid customer email address.");
      return;
    }
    if (phone && phone.length > 40) {
      setError("Phone number must be 40 characters or fewer.");
      return;
    }
    const { error: customerError } = await client
      .from("public_customer_records")
      .update({ full_name: fullName, email, phone })
      .eq("id", customerId)
      .eq("organization_id", organization.id);
    if (customerError) {
      setError(customerError.message);
      return;
    }
    setNotice("Customer record updated.");
    await load();
  }

  async function updateRequest(
    event: FormEvent<HTMLFormElement>,
    request: ServiceRequest,
  ) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const status = String(data.get("status") ?? "");
    const assignedTo = String(data.get("assignedTo") ?? "") || null;
    const { error: updateError } = await client.rpc(
      "update_service_request_status",
      {
        p_request_id: request.id,
        p_status: status,
        p_assigned_to: assignedTo,
        p_note: null,
      },
    );
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice("Service request updated.");
    await load();
  }

  async function updateStatus(
    type: "partnership" | "application",
    id: string,
    status: string,
  ) {
    const functionName =
      type === "partnership"
        ? "update_partnership_enquiry_status"
        : "update_rider_application_status";
    const args =
      type === "partnership"
        ? { p_enquiry_id: id, p_status: status, p_note: null }
        : { p_application_id: id, p_status: status, p_note: null };
    const { error: updateError } = await client.rpc(functionName, args);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice("Record status updated.");
    await load();
  }

  if (!canManage) {
    return (
      <section className="rounded-2xl border border-dashed bg-white p-6">
        <h2 className="font-semibold">Growth management permission required</h2>
        <p className="text-muted-foreground mt-2 text-sm">
          Public service, customer, partnership, and recruitment records are
          restricted to founders and authorized growth managers.
        </p>
      </section>
    );
  }
  if (loading)
    return (
      <p className="text-muted-foreground py-8 text-sm">
        Loading customer and growth records…
      </p>
    );

  const customerById = new Map(
    customers.map((customer) => [customer.id, customer]),
  );
  const serviceById = new Map(services.map((service) => [service.id, service]));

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
          onSubmit={saveProfile}
          className="space-y-3 rounded-2xl border bg-white p-4 sm:p-6"
        >
          <div>
            <h2 className="font-semibold">Public business profile</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Only publish contact details and services that are confirmed and
              currently available.
            </p>
          </div>
          <FormField label="Public business name">
            <TextInput
              name="displayName"
              required
              defaultValue={profile?.display_name ?? organization.name}
              maxLength={160}
            />
          </FormField>
          <FormField label="Tagline">
            <TextInput
              name="tagline"
              defaultValue={profile?.tagline ?? ""}
              maxLength={180}
            />
          </FormField>
          <FormField label="Public summary">
            <TextArea
              name="summary"
              required
              defaultValue={profile?.summary ?? ""}
              minLength={10}
              maxLength={1200}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Public email">
              <TextInput
                type="email"
                name="contactEmail"
                defaultValue={profile?.contact_email ?? ""}
                maxLength={254}
              />
            </FormField>
            <FormField label="Public phone">
              <TextInput
                name="contactPhone"
                defaultValue={profile?.contact_phone ?? ""}
                maxLength={40}
              />
            </FormField>
          </div>
          {canEditProfile ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="isPublished"
                  defaultChecked={profile?.is_published ?? false}
                />{" "}
                Publish public profile
              </label>
              <Button type="submit">Save profile</Button>
            </div>
          ) : (
            <p className="text-muted-foreground text-xs">
              Only the founder can publish the business profile.
            </p>
          )}
        </form>

        <form
          onSubmit={createService}
          className="space-y-3 rounded-2xl border bg-white p-4 sm:p-6"
        >
          <div>
            <h2 className="font-semibold">Add service listing</h2>
            <p className="text-muted-foreground mt-1 text-sm">
              New listings are private drafts unless explicitly activated and
              published.
            </p>
          </div>
          <FormField label="Service name">
            <TextInput name="serviceName" required maxLength={120} />
          </FormField>
          <FormField label="Category">
            <SelectInput name="serviceCategory" defaultValue="other">
              {serviceCategories.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="Public summary">
            <TextArea
              name="serviceSummary"
              required
              minLength={10}
              maxLength={600}
            />
          </FormField>
          <FormField label="Scope, availability, and limitations">
            <TextArea name="serviceDetails" maxLength={2000} />
          </FormField>
          <div className="flex flex-wrap items-center gap-4">
            <SelectInput name="serviceStatus" className="max-w-40">
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
            </SelectInput>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="servicePublished" /> Publish publicly
            </label>
            <Button type="submit" className="ml-auto">
              Save listing
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Service catalog</h2>
          <span className="text-muted-foreground text-sm">
            {services.length} listed
          </span>
        </div>
        {services.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No services are configured. The public website will not claim any
            services until a listing is created and published.
          </p>
        ) : (
          <div className="mt-4 divide-y">
            {services.map((service) => (
              <article key={service.id} className="py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="font-medium">{service.name}</h3>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {service.category.replaceAll("_", " ")} · {service.status}{" "}
                      · {service.is_published ? "Public" : "Private"}
                    </p>
                    <p className="mt-2 text-sm">{service.summary}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={service.status === "active"}
                      onClick={() =>
                        void updateService(
                          service,
                          "active",
                          service.is_published,
                        )
                      }
                    >
                      Activate
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={
                        service.status === "paused" ||
                        service.status === "archived"
                      }
                      onClick={() =>
                        void updateService(service, "paused", false)
                      }
                    >
                      Pause and unpublish
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={
                        service.is_published || service.status === "archived"
                      }
                      onClick={() =>
                        void updateService(service, "active", true)
                      }
                    >
                      Publish
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={service.status === "archived"}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Archive "${service.name}" and remove it from public listings?`,
                          )
                        )
                          void updateService(service, "archived", false);
                      }}
                    >
                      Archive
                    </Button>
                  </div>
                </div>
                <details className="mt-3">
                  <summary className="text-primary cursor-pointer text-sm">
                    Edit listing details
                  </summary>
                  <form
                    className="mt-3 grid gap-3 sm:grid-cols-2"
                    onSubmit={(event) => void editService(event, service.id)}
                  >
                    <FormField label="Name">
                      <TextInput
                        name="name"
                        defaultValue={service.name}
                        required
                        maxLength={120}
                      />
                    </FormField>
                    <FormField label="Category">
                      <SelectInput
                        name="category"
                        defaultValue={service.category}
                      >
                        {serviceCategories.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    <FormField label="Summary">
                      <TextArea
                        name="summary"
                        defaultValue={service.summary}
                        required
                        minLength={10}
                        maxLength={600}
                      />
                    </FormField>
                    <FormField label="Scope and limitations">
                      <TextArea
                        name="serviceDetails"
                        defaultValue={service.service_details ?? ""}
                        maxLength={2000}
                      />
                    </FormField>
                    <Button size="sm" type="submit">
                      Save changes
                    </Button>
                  </form>
                </details>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <h2 className="font-semibold">Customer records and service history</h2>
        {customers.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No customers have registered or submitted a service request.
          </p>
        ) : (
          <div className="mt-4 divide-y">
            {customers.map((customer) => {
              const history = requests.filter(
                (request) => request.customer_id === customer.id,
              );
              return (
                <article key={customer.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-medium">{customer.full_name}</h3>
                    <span className="text-muted-foreground text-xs">
                      Registered{" "}
                      {new Date(customer.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {[customer.email, customer.phone]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <details className="mt-3">
                    <summary className="text-primary cursor-pointer text-sm">
                      Edit customer contact
                    </summary>
                    <form
                      className="mt-3 grid gap-3 sm:grid-cols-3 sm:items-end"
                      onSubmit={(event) =>
                        void updateCustomer(event, customer.id)
                      }
                    >
                      <FormField label="Name">
                        <TextInput
                          name="fullName"
                          defaultValue={customer.full_name}
                          required
                          maxLength={160}
                        />
                      </FormField>
                      <FormField label="Email">
                        <TextInput
                          name="email"
                          type="email"
                          defaultValue={customer.email ?? ""}
                          maxLength={254}
                        />
                      </FormField>
                      <FormField label="Phone">
                        <TextInput
                          name="phone"
                          defaultValue={customer.phone ?? ""}
                          maxLength={40}
                        />
                      </FormField>
                      <Button size="sm" type="submit">
                        Save contact
                      </Button>
                    </form>
                  </details>
                  {history.length > 0 ? (
                    <ul className="mt-3 space-y-2 border-l pl-3">
                      {history.map((item) => (
                        <li key={item.id} className="text-sm">
                          <span className="font-medium">
                            {serviceById.get(item.service_id)?.name ??
                              "Service request"}
                          </span>
                          <span className="text-muted-foreground">
                            {" "}
                            · {item.status} ·{" "}
                            {new Date(item.created_at).toLocaleDateString()}
                          </span>
                          <p className="text-muted-foreground mt-1">
                            {item.request_details}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground mt-2 text-xs">
                      No service requests yet.
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <h2 className="font-semibold">Service request workflow</h2>
        {requests.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            There are no service requests to review.
          </p>
        ) : (
          <div className="mt-4 divide-y">
            {requests.map((request) => {
              const isMobilityBooking =
                request.mobility_booking ||
                ["motorcycle_transport", "delivery"].includes(
                  serviceById.get(request.service_id)?.category ?? "",
                );
              const next = isMobilityBooking
                ? []
                : (requestTransitions[request.status] ?? []);
              return (
                <article key={request.id} className="py-4">
                  <div className="flex flex-wrap justify-between gap-2">
                    <h3 className="font-medium">
                      {serviceById.get(request.service_id)?.name ??
                        "Service request"}{" "}
                      ·{" "}
                      {customerById.get(request.customer_id)?.full_name ??
                        "Customer"}
                    </h3>
                    <span className="bg-muted rounded-full px-2.5 py-1 text-xs">
                      {request.status}
                    </span>
                  </div>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {request.request_details}
                  </p>
                  {isMobilityBooking && (
                    <p className="text-muted-foreground mt-2 text-xs">
                      Manage rider assignment and service status in Mobility
                      dispatch below.
                    </p>
                  )}
                  {next.length > 0 && (
                    <form
                      className="mt-3 flex flex-wrap items-end gap-2"
                      onSubmit={(event) => void updateRequest(event, request)}
                    >
                      <FormField label="Next status">
                        <SelectInput name="status" defaultValue={next[0]}>
                          {next.map((status) => (
                            <option key={status} value={status}>
                              {status.replaceAll("_", " ")}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>
                      <FormField label="Assign to (required for assigned)">
                        <SelectInput
                          name="assignedTo"
                          defaultValue={request.assigned_to ?? ""}
                        >
                          <option value="">Unassigned</option>
                          {members.map((member) => (
                            <option key={member.user_id} value={member.user_id}>
                              {member.display_name} · {member.role_name}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>
                      <Button size="sm" type="submit">
                        Update request
                      </Button>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <h2 className="font-semibold">Partnership enquiries</h2>
        {partnerships.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No partnership enquiries have been received.
          </p>
        ) : (
          <div className="mt-4 divide-y">
            {partnerships.map((item) => (
              <article key={item.id} className="py-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="font-medium">
                    {item.organization_name} · {item.contact_name}
                  </h3>
                  <span className="text-xs">{item.status}</span>
                </div>
                <p className="text-muted-foreground mt-1 text-sm">
                  {[item.email, item.phone].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-2 text-sm">{item.enquiry}</p>
                <StatusActions
                  current={item.status}
                  transitions={partnershipTransitions[item.status] ?? []}
                  onUpdate={(status) =>
                    void updateStatus("partnership", item.id, status)
                  }
                />
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <h2 className="font-semibold">Rider recruitment</h2>
        {applications.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No rider applications have been received.
          </p>
        ) : (
          <div className="mt-4 divide-y">
            {applications.map((item) => (
              <article key={item.id} className="py-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="font-medium">{item.full_name}</h3>
                  <span className="text-xs">{item.status}</span>
                </div>
                <p className="text-muted-foreground mt-1 text-sm">
                  {[item.email, item.phone].filter(Boolean).join(" · ")}
                  {item.license_number
                    ? ` · License ${item.license_number}`
                    : ""}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {item.years_experience ?? "Unspecified"} years&apos;
                  experience ·{" "}
                  {item.availability ?? "Availability not specified"}
                </p>
                {item.application_note && (
                  <p className="mt-2 text-sm">{item.application_note}</p>
                )}
                <StatusActions
                  current={item.status}
                  transitions={applicationTransitions[item.status] ?? []}
                  onUpdate={(status) =>
                    void updateStatus("application", item.id, status)
                  }
                />
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-4 sm:p-6">
        <h2 className="font-semibold">Recent workflow history</h2>
        {activity.length === 0 ? (
          <p className="text-muted-foreground mt-3 text-sm">
            No status changes yet.
          </p>
        ) : (
          <ul className="mt-3 divide-y">
            {activity.map((item) => (
              <li key={item.id} className="py-3 text-sm">
                <span className="font-medium">
                  {item.subject_type.replaceAll("_", " ")}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  · {item.new_status} ·{" "}
                  {new Date(item.created_at).toLocaleString()}
                </span>
                {item.note && (
                  <p className="text-muted-foreground mt-1">{item.note}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StatusActions({
  current,
  transitions,
  onUpdate,
}: {
  current: string;
  transitions: string[];
  onUpdate: (status: string) => void;
}) {
  const [status, setStatus] = useState(transitions[0] ?? "");
  useEffect(() => setStatus(transitions[0] ?? ""), [current, transitions]);
  if (transitions.length === 0) return null;
  return (
    <div className="mt-3 flex items-center gap-2">
      <SelectInput
        aria-label={`Next status after ${current}`}
        className="max-w-52"
        value={status}
        onChange={(event) => setStatus(event.target.value)}
      >
        {transitions.map((item) => (
          <option key={item} value={item}>
            {item.replaceAll("_", " ")}
          </option>
        ))}
      </SelectInput>
      <Button size="sm" variant="outline" onClick={() => onUpdate(status)}>
        Update status
      </Button>
    </div>
  );
}
