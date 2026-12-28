"use client";

import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from "@/components/workspace/form-fields";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type Service = {
  id: string;
  name: string;
  category: string;
  summary: string;
};

type Booking = {
  booking_reference: string;
  service_name: string;
  category: string;
  status: string;
  pickup_location: string;
  destination: string;
  request_details: string;
  created_at: string;
  completed_at: string | null;
};

const bookingSchema = z
  .object({
    serviceId: z.string().uuid(),
    fullName: z.string().trim().min(2).max(160),
    email: z.union([z.literal(""), z.email().max(254)]),
    phone: z.string().trim().max(40),
    pickupLocation: z.string().trim().min(2).max(300),
    destination: z.string().trim().min(2).max(300),
    requestDetails: z.string().trim().min(10).max(2000),
  })
  .refine((value) => value.email.length > 0 || value.phone.length >= 7, {
    message:
      "Enter an email address or a phone number of at least 7 characters.",
  });

const lookupSchema = z.object({
  bookingReference: z.string().trim().min(8).max(40),
  accessCode: z.string().regex(/^[0-9a-fA-F]{64}$/),
});

function createAccessCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function PublicMobilityPortal() {
  const [client] = useState(() => createBrowserSupabaseClient());
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [issuedCredentials, setIssuedCredentials] = useState<{
    reference: string;
    accessCode: string;
  } | null>(null);
  const [lookupReference, setLookupReference] = useState("");
  const [lookupCode, setLookupCode] = useState("");

  useEffect(() => {
    let active = true;
    async function loadServices() {
      if (!client) {
        setLoading(false);
        return;
      }
      const { data, error: serviceError } = await client
        .from("service_catalog")
        .select("id,name,category,summary")
        .eq("status", "active")
        .eq("is_published", true)
        .in("category", ["motorcycle_transport", "delivery"])
        .order("name");
      if (!active) return;
      if (serviceError) setError(serviceError.message);
      else setServices((data ?? []) as Service[]);
      setLoading(false);
    }
    void loadServices();
    return () => {
      active = false;
    };
  }, [client]);

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setIssuedCredentials(null);
    if (!client) {
      setError("Supabase is not configured. Your request was not sent.");
      return;
    }
    const form = event.currentTarget;
    const parsed = bookingSchema.safeParse(
      Object.fromEntries(new FormData(form).entries()),
    );
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the booking details.");
      return;
    }
    const accessCode = createAccessCode();
    setBusy(true);
    try {
      const { data, error: submitError } = await client.rpc(
        "create_public_mobility_booking",
        {
          p_service_id: parsed.data.serviceId,
          p_full_name: parsed.data.fullName,
          p_email: parsed.data.email || null,
          p_phone: parsed.data.phone || null,
          p_pickup_location: parsed.data.pickupLocation,
          p_destination: parsed.data.destination,
          p_request_details: parsed.data.requestDetails,
          p_access_code: accessCode,
        },
      );
      if (submitError) {
        setError(submitError.message);
        return;
      }
      const reference = data as string;
      setIssuedCredentials({ reference, accessCode });
      setLookupReference(reference);
      setLookupCode(accessCode);
      setBooking(null);
      setNotice(
        "Booking request received. Save both credentials below to view its status.",
      );
      form.reset();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "The booking could not be submitted.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function lookupBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBooking(null);
    if (!client) {
      setError("Supabase is not configured.");
      return;
    }
    const parsed = lookupSchema.safeParse({
      bookingReference: lookupReference,
      accessCode: lookupCode,
    });
    if (!parsed.success) {
      setError("Enter the booking reference and its 64-character access code.");
      return;
    }
    setBusy(true);
    try {
      const { data, error: lookupError } = await client.rpc(
        "lookup_public_mobility_booking",
        {
          p_booking_reference: parsed.data.bookingReference,
          p_access_code: parsed.data.accessCode,
        },
      );
      if (lookupError) {
        setError(lookupError.message);
        return;
      }
      if (!data) {
        setError("No booking matches those credentials.");
        return;
      }
      setBooking(data as Booking);
    } catch (lookupError) {
      setError(
        lookupError instanceof Error
          ? lookupError.message
          : "Booking status could not be loaded.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function cancelBooking() {
    if (!client || !booking) return;
    if (!window.confirm("Cancel this booking request?")) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { data, error: cancelError } = await client.rpc(
        "cancel_public_mobility_booking",
        {
          p_booking_reference: booking.booking_reference,
          p_access_code: lookupCode,
        },
      );
      if (cancelError) {
        setError(cancelError.message);
      } else if (!data) {
        setError("This booking can no longer be cancelled.");
      } else {
        setNotice("Booking cancelled.");
        setBooking({ ...booking, status: "cancelled" });
      }
    } catch (cancelError) {
      setError(
        cancelError instanceof Error
          ? cancelError.message
          : "The booking could not be cancelled.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !booking) return;
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form).entries());
    const rating = Number(raw.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setError("Choose a rating from 1 to 5.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { error: feedbackError } = await client.rpc(
        "submit_public_mobility_feedback",
        {
          p_booking_reference: booking.booking_reference,
          p_access_code: lookupCode,
          p_rating: rating,
          p_comment: String(raw.comment ?? ""),
        },
      );
      if (feedbackError) setError(feedbackError.message);
      else {
        setNotice("Thank you. Your feedback has been recorded.");
        form.reset();
      }
    } catch (feedbackError) {
      setError(
        feedbackError instanceof Error
          ? feedbackError.message
          : "Feedback could not be submitted.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-5 py-10 sm:px-8 sm:py-16">
      <header className="space-y-3">
        <p className="text-primary text-sm font-semibold tracking-[0.18em] uppercase">
          DongaFleet services
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Book a listed mobility service
        </h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">
          Choose a currently published motorcycle transport or delivery service.
          Pricing is not configured here; the team will confirm service details
          and any charge with you.
        </p>
      </header>

      <section className="rounded-2xl border bg-white p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Available services</h2>
        {loading ? (
          <p className="text-muted-foreground mt-3 text-sm" role="status">
            Loading current listings…
          </p>
        ) : services.length === 0 ? (
          <p className="text-muted-foreground mt-3 rounded-xl border border-dashed p-4 text-sm">
            No motorcycle transport or delivery services are currently
            published. We are not accepting bookings for unlisted services.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {services.map((service) => (
              <article key={service.id} className="rounded-xl border p-4">
                <p className="text-primary text-xs font-semibold uppercase">
                  {service.category.replaceAll("_", " ")}
                </p>
                <h3 className="mt-1 font-semibold">{service.name}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-6">
                  {service.summary}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border bg-white p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Request a service</h2>
        <form
          className="mt-4 grid gap-4 sm:grid-cols-2"
          onSubmit={submitBooking}
        >
          <FormField label="Service">
            <SelectInput
              name="serviceId"
              required
              defaultValue=""
              disabled={!services.length}
            >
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
              autoComplete="name"
              required
              maxLength={160}
            />
          </FormField>
          <FormField label="Email (or enter a phone number)">
            <TextInput
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
            />
          </FormField>
          <FormField label="Phone (or enter an email address)">
            <TextInput
              name="phone"
              type="tel"
              autoComplete="tel"
              maxLength={40}
            />
          </FormField>
          <FormField label="Pickup location">
            <TextInput
              name="pickupLocation"
              required
              minLength={2}
              maxLength={300}
            />
          </FormField>
          <FormField label="Destination">
            <TextInput
              name="destination"
              required
              minLength={2}
              maxLength={300}
            />
          </FormField>
          <FormField label="Request details" className="sm:col-span-2">
            <TextArea
              name="requestDetails"
              required
              minLength={10}
              maxLength={2000}
            />
          </FormField>
          <div className="sm:col-span-2">
            <Button
              type="submit"
              disabled={busy || loading || !services.length}
            >
              {busy ? "Submitting…" : "Submit booking request"}
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border bg-white p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Check booking status</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Use the reference and private access code issued when you submitted.
          Anyone with both can view or cancel an eligible request; keep the code
          private.
        </p>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={lookupBooking}
        >
          <FormField label="Booking reference">
            <TextInput
              value={lookupReference}
              onChange={(event) => setLookupReference(event.target.value)}
              autoComplete="off"
              required
            />
          </FormField>
          <FormField label="64-character access code">
            <TextInput
              value={lookupCode}
              onChange={(event) => setLookupCode(event.target.value)}
              autoComplete="off"
              required
              minLength={64}
              maxLength={64}
            />
          </FormField>
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline" disabled={busy}>
              {busy ? "Checking…" : "View status"}
            </Button>
          </div>
        </form>
        {issuedCredentials && (
          <div className="border-primary/30 bg-primary/5 mt-4 rounded-xl border p-4">
            <p className="font-semibold">Save these private booking details</p>
            <p className="mt-2 text-sm">
              Reference: <strong>{issuedCredentials.reference}</strong>
            </p>
            <p className="mt-1 font-mono text-xs break-all">
              Access code: {issuedCredentials.accessCode}
            </p>
            <p className="text-muted-foreground mt-2 text-xs">
              The access code is not recoverable. Save it before leaving this
              page.
            </p>
          </div>
        )}
        {booking && (
          <article className="mt-4 rounded-xl border p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{booking.service_name}</p>
                <p className="text-muted-foreground text-xs">
                  {booking.booking_reference}
                </p>
              </div>
              <span className="rounded-full border px-3 py-1 text-xs font-medium">
                {booking.status.replaceAll("_", " ")}
              </span>
            </div>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Pickup</dt>
                <dd>{booking.pickup_location}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Destination</dt>
                <dd>{booking.destination}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-muted-foreground">Request details</dt>
                <dd className="whitespace-pre-wrap">
                  {booking.request_details}
                </dd>
              </div>
            </dl>
            {["new", "triaged", "assigned", "assignment_declined"].includes(
              booking.status,
            ) && (
              <Button
                className="mt-4"
                variant="destructive"
                disabled={busy}
                onClick={() => void cancelBooking()}
              >
                Cancel request
              </Button>
            )}
            {booking.status === "completed" && (
              <form
                className="mt-5 grid gap-3 sm:grid-cols-2"
                onSubmit={submitFeedback}
              >
                <FormField label="Rate your service">
                  <SelectInput name="rating" required defaultValue="">
                    <option value="" disabled>
                      Select a rating
                    </option>
                    <option value="5">5 — Excellent</option>
                    <option value="4">4 — Good</option>
                    <option value="3">3 — Okay</option>
                    <option value="2">2 — Poor</option>
                    <option value="1">1 — Very poor</option>
                  </SelectInput>
                </FormField>
                <FormField label="Comment (optional)">
                  <TextInput name="comment" maxLength={1000} />
                </FormField>
                <div className="sm:col-span-2">
                  <Button type="submit" variant="outline" disabled={busy}>
                    Send feedback
                  </Button>
                </div>
              </form>
            )}
          </article>
        )}
        {error && (
          <p className="text-destructive mt-4 text-sm" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-4 text-sm" role="status">
            {notice}
          </p>
        )}
      </section>
      <p className="text-muted-foreground text-xs leading-5">
        Bookings do not include automatic fares, live maps, online payment,
        customer accounts, or multi-booking history. Those require configured
        pricing, verified identity, and approved integrations.
      </p>
    </main>
  );
}
