"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { ZodType } from "zod";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  customerRegistrationSchema,
  partnershipEnquirySchema,
  riderApplicationSchema,
  serviceRequestSchema,
} from "@/lib/validations/growth";
import { Button } from "@/components/ui/button";
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from "@/components/workspace/form-fields";

type BusinessProfile = {
  display_name: string;
  tagline: string | null;
  summary: string;
  contact_email: string | null;
  contact_phone: string | null;
};

type PublicService = {
  id: string;
  name: string;
  category: string;
  summary: string;
  service_details: string | null;
};

type FormMessage = { state: "error" | "success"; text: string };

export function PublicGrowthSection() {
  const [client] = useState(() => createBrowserSupabaseClient());
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [services, setServices] = useState<PublicService[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, FormMessage>>({});

  useEffect(() => {
    let active = true;
    async function loadPublicListings() {
      if (!client) {
        setLoading(false);
        return;
      }
      try {
        const [profileResult, serviceResult] = await Promise.all([
          client
            .from("public_business_profiles")
            .select("display_name,tagline,summary,contact_email,contact_phone")
            .eq("is_published", true)
            .maybeSingle(),
          client
            .from("service_catalog")
            .select("id,name,category,summary,service_details")
            .eq("status", "active")
            .eq("is_published", true)
            .order("name"),
        ]);
        if (!active) return;
        const queryError = profileResult.error ?? serviceResult.error;
        if (queryError) {
          setLoadError(queryError.message);
        } else {
          setBusiness((profileResult.data as BusinessProfile | null) ?? null);
          setServices((serviceResult.data ?? []) as PublicService[]);
        }
      } catch (loadError) {
        if (active) {
          setLoadError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load public service listings.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void loadPublicListings();
    return () => {
      active = false;
    };
  }, [client]);

  async function submit<T>(
    event: FormEvent<HTMLFormElement>,
    messageKey: string,
    schema: ZodType<T>,
    rpcName: string,
    toPayload: (data: T) => Record<string, unknown>,
  ) {
    event.preventDefault();
    setMessages((current) => ({
      ...current,
      [messageKey]: { state: "success", text: "" },
    }));
    if (!client) {
      setMessages((current) => ({
        ...current,
        [messageKey]: {
          state: "error",
          text: "Supabase is not configured. Your request was not sent.",
        },
      }));
      return;
    }
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form).entries());
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      setMessages((current) => ({
        ...current,
        [messageKey]: {
          state: "error",
          text: parsed.error.issues[0]?.message ?? "Check the form details.",
        },
      }));
      return;
    }

    try {
      const { error } = await client.rpc(rpcName, toPayload(parsed.data));
      if (error) {
        setMessages((current) => ({
          ...current,
          [messageKey]: { state: "error", text: error.message },
        }));
        return;
      }
      form.reset();
      setMessages((current) => ({
        ...current,
        [messageKey]: {
          state: "success",
          text: "Received. The DongaFleet team will follow up using your contact details.",
        },
      }));
    } catch (submitError) {
      setMessages((current) => ({
        ...current,
        [messageKey]: {
          state: "error",
          text:
            submitError instanceof Error
              ? submitError.message
              : "The request could not be submitted.",
        },
      }));
    }
  }

  return (
    <section id="services" className="border-border border-t bg-[#f4f6f2]">
      <div className="mx-auto max-w-7xl space-y-12 px-5 py-20 sm:px-8">
        <div className="max-w-3xl">
          <p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
            Customer and rider access
          </p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
            {business?.display_name ?? "Work with DongaFleet"}
          </h2>
          <p className="text-muted-foreground mt-3 leading-7">
            {business?.summary ??
              "Explore the services currently published by DongaFleet, request information, or apply to ride with us."}
          </p>
          {business?.tagline && (
            <p className="text-primary mt-3 font-medium">{business.tagline}</p>
          )}
          {business && (
            <p className="text-muted-foreground mt-3 text-sm">
              {[business.contact_email, business.contact_phone]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>

        {loading ? (
          <p className="text-muted-foreground text-sm" role="status">
            Loading current service listings…
          </p>
        ) : loadError ? (
          <p
            className="bg-destructive/10 text-destructive rounded-xl p-4 text-sm"
            role="alert"
          >
            Could not load live service listings: {loadError}
          </p>
        ) : !client ? (
          <p className="rounded-xl border border-dashed bg-white p-5 text-sm">
            Public customer forms are unavailable until Supabase is configured.
            No request has been submitted.
          </p>
        ) : !business ? (
          <p className="rounded-xl border border-dashed bg-white p-5 text-sm">
            Public intake is not configured yet. Contact DongaFleet directly
            while the business profile is being set up.
          </p>
        ) : (
          <>
            <div>
              <h3 className="text-xl font-semibold">
                Currently available services
              </h3>
              {services.length === 0 ? (
                <p className="text-muted-foreground mt-3 rounded-xl border border-dashed bg-white p-5 text-sm">
                  There are no published service listings right now. We do not
                  accept service requests for unlisted or unverified services.
                </p>
              ) : (
                <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {services.map((service) => (
                    <article
                      key={service.id}
                      className="rounded-2xl border bg-white p-5"
                    >
                      <p className="text-primary text-xs font-semibold tracking-wide uppercase">
                        {service.category.replaceAll("_", " ")}
                      </p>
                      <h4 className="mt-2 text-lg font-semibold">
                        {service.name}
                      </h4>
                      <p className="text-muted-foreground mt-2 text-sm leading-6">
                        {service.summary}
                      </p>
                      {service.service_details && (
                        <p className="mt-3 text-sm whitespace-pre-wrap">
                          {service.service_details}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <PublicForm
                title="Register as a customer"
                message={messages.customer}
              >
                <form
                  className="space-y-3"
                  onSubmit={(event) =>
                    void submit(
                      event,
                      "customer",
                      customerRegistrationSchema,
                      "register_public_customer",
                      (data) => ({
                        p_full_name: data.fullName,
                        p_email: data.email || null,
                        p_phone: data.phone || null,
                      }),
                    )
                  }
                >
                  <FormField label="Full name">
                    <TextInput
                      name="fullName"
                      autoComplete="name"
                      required
                      maxLength={160}
                    />
                  </FormField>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Email">
                      <TextInput
                        name="email"
                        type="email"
                        autoComplete="email"
                        maxLength={254}
                      />
                    </FormField>
                    <FormField label="Phone">
                      <TextInput
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        maxLength={40}
                      />
                    </FormField>
                  </div>
                  <Button type="submit">Register</Button>
                </form>
              </PublicForm>

              <PublicForm
                title="Request a listed service"
                message={messages.service}
              >
                {services.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Service requests are not open because there are no currently
                    published services.
                  </p>
                ) : (
                  <form
                    className="space-y-3"
                    onSubmit={(event) =>
                      void submit(
                        event,
                        "service",
                        serviceRequestSchema,
                        "submit_public_service_request",
                        (data) => ({
                          p_service_id: data.serviceId,
                          p_full_name: data.fullName,
                          p_email: data.email || null,
                          p_phone: data.phone || null,
                          p_request_details: data.requestDetails,
                        }),
                      )
                    }
                  >
                    <FormField label="Service">
                      <SelectInput name="serviceId" required defaultValue="">
                        <option value="" disabled>
                          Select a published service
                        </option>
                        {services.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.name}
                          </option>
                        ))}
                      </SelectInput>
                    </FormField>
                    <FormField label="Full name">
                      <TextInput
                        name="fullName"
                        required
                        autoComplete="name"
                        maxLength={160}
                      />
                    </FormField>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField label="Email">
                        <TextInput name="email" type="email" maxLength={254} />
                      </FormField>
                      <FormField label="Phone">
                        <TextInput name="phone" type="tel" maxLength={40} />
                      </FormField>
                    </div>
                    <FormField label="Request details">
                      <TextArea
                        name="requestDetails"
                        required
                        minLength={10}
                        maxLength={2000}
                      />
                    </FormField>
                    <Button type="submit">Send service request</Button>
                  </form>
                )}
              </PublicForm>

              <PublicForm
                title="Corporate partnership enquiry"
                message={messages.partnership}
              >
                <form
                  className="space-y-3"
                  onSubmit={(event) =>
                    void submit(
                      event,
                      "partnership",
                      partnershipEnquirySchema,
                      "submit_public_partnership_enquiry",
                      (data) => ({
                        p_organization_name: data.organizationName,
                        p_contact_name: data.contactName,
                        p_email: data.email || null,
                        p_phone: data.phone || null,
                        p_enquiry: data.enquiry,
                      }),
                    )
                  }
                >
                  <FormField label="Organization">
                    <TextInput
                      name="organizationName"
                      required
                      maxLength={180}
                    />
                  </FormField>
                  <FormField label="Contact name">
                    <TextInput
                      name="contactName"
                      required
                      autoComplete="name"
                      maxLength={160}
                    />
                  </FormField>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Email">
                      <TextInput name="email" type="email" maxLength={254} />
                    </FormField>
                    <FormField label="Phone">
                      <TextInput name="phone" type="tel" maxLength={40} />
                    </FormField>
                  </div>
                  <FormField label="Enquiry">
                    <TextArea
                      name="enquiry"
                      required
                      minLength={10}
                      maxLength={2000}
                    />
                  </FormField>
                  <Button type="submit">Send enquiry</Button>
                </form>
              </PublicForm>

              <PublicForm
                title="Apply to ride with DongaFleet"
                message={messages.rider}
              >
                <form
                  className="space-y-3"
                  onSubmit={(event) =>
                    void submit(
                      event,
                      "rider",
                      riderApplicationSchema,
                      "submit_rider_recruitment_application",
                      (data) => ({
                        p_full_name: data.fullName,
                        p_email: data.email || null,
                        p_phone: data.phone || null,
                        p_license_number: data.licenseNumber || null,
                        p_years_experience: data.yearsExperience
                          ? Number(data.yearsExperience)
                          : null,
                        p_availability: data.availability || null,
                        p_application_note: data.applicationNote || null,
                      }),
                    )
                  }
                >
                  <FormField label="Full name">
                    <TextInput
                      name="fullName"
                      required
                      autoComplete="name"
                      maxLength={160}
                    />
                  </FormField>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Email">
                      <TextInput name="email" type="email" maxLength={254} />
                    </FormField>
                    <FormField label="Phone">
                      <TextInput name="phone" type="tel" maxLength={40} />
                    </FormField>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Rider license number">
                      <TextInput name="licenseNumber" maxLength={120} />
                    </FormField>
                    <FormField label="Years of experience">
                      <TextInput
                        name="yearsExperience"
                        type="number"
                        min={0}
                        max={60}
                      />
                    </FormField>
                  </div>
                  <FormField label="Availability">
                    <TextInput name="availability" maxLength={500} />
                  </FormField>
                  <FormField label="About your experience">
                    <TextArea name="applicationNote" maxLength={2000} />
                  </FormField>
                  <Button type="submit">Submit application</Button>
                </form>
              </PublicForm>
            </div>
            <p className="text-muted-foreground text-xs">
              Information submitted here is stored in DongaFleet’s private
              Supabase workspace for follow-up. These forms do not create an
              online customer account, accept documents, or connect to
              third-party messaging or payment services.
            </p>
          </>
        )}
      </div>
    </section>
  );
}

function PublicForm({
  title,
  message,
  children,
}: {
  title: string;
  message?: FormMessage;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border bg-white p-5 sm:p-6">
      <h3 className="mb-4 text-lg font-semibold">{title}</h3>
      {children}
      {message?.text && (
        <p
          className={`mt-3 rounded-lg p-3 text-sm ${message.state === "error" ? "bg-destructive/10 text-destructive" : "bg-primary/10"}`}
          role={message.state === "error" ? "alert" : "status"}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
