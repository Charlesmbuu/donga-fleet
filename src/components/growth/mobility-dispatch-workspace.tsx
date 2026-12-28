"use client";

import { useCallback, useEffect, useState } from "react";
import type { WorkspaceAccess } from "@/lib/supabase/use-workspace";
import { Button } from "@/components/ui/button";
import {
  FormField,
  SelectInput,
  TextInput,
} from "@/components/workspace/form-fields";

type Request = {
  id: string;
  booking_reference: string;
  mobility_booking: boolean;
  status: string;
  pickup_location: string;
  destination: string;
  request_details: string;
  assigned_rider_id: string | null;
  motorcycle_id: string | null;
  created_at: string;
  service:
    | { name: string; category: string }
    | { name: string; category: string }[]
    | null;
};

type Rider = { id: string; full_name: string };
type Assignment = {
  rider_id: string;
  motorcycle_id: string;
  motorcycle: { registration_number: string; status: string } | null;
};

export function MobilityDispatchWorkspace({
  access,
}: {
  access: WorkspaceAccess;
}) {
  const { client, organization } = access;
  const canDispatch =
    organization.isFounder ||
    organization.permissions.includes("manage_growth");
  const canRecordRevenue =
    organization.isFounder ||
    organization.permissions.includes("create_transactions");
  const [requests, setRequests] = useState<Request[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedRiders, setSelectedRiders] = useState<Record<string, string>>(
    {},
  );
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [methods, setMethods] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [linkedTransactions, setLinkedTransactions] = useState<
    Record<string, { id: string; status: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [requestResult, riderResult, assignmentResult] = await Promise.all([
      client
        .from("service_requests")
        .select(
          "id,booking_reference,mobility_booking,status,pickup_location,destination,request_details,assigned_rider_id,motorcycle_id,created_at,service:service_catalog(name,category)",
        )
        .eq("organization_id", organization.id)
        .order("created_at", { ascending: false })
        .limit(100),
      client
        .from("riders")
        .select("id,full_name")
        .eq("organization_id", organization.id)
        .eq("status", "active")
        .eq("availability", "available")
        .not("profile_id", "is", null)
        .order("full_name"),
      client
        .from("rider_assignments")
        .select(
          "rider_id,motorcycle_id,motorcycle:motorcycles(registration_number,status)",
        )
        .eq("organization_id", organization.id)
        .eq("status", "active"),
    ]);
    setLoading(false);
    const queryError =
      requestResult.error ?? riderResult.error ?? assignmentResult.error;
    if (queryError) {
      setError(queryError.message);
      return;
    }

    const activeMotorcycles: Assignment[] = (
      assignmentResult.data ?? []
    ).flatMap((row) => {
      const motorcycle = Array.isArray(row.motorcycle)
        ? row.motorcycle[0]
        : row.motorcycle;
      if (!motorcycle || motorcycle.status !== "active") return [];
      return [
        {
          rider_id: row.rider_id,
          motorcycle_id: row.motorcycle_id,
          motorcycle: {
            registration_number: motorcycle.registration_number,
            status: motorcycle.status,
          },
        } satisfies Assignment,
      ];
    });
    setRequests((requestResult.data ?? []) as Request[]);
    setRiders((riderResult.data ?? []) as Rider[]);
    setAssignments(activeMotorcycles);

    if (canRecordRevenue && requestResult.data?.length) {
      const ids = requestResult.data.map((request) => request.id);
      const { data: transactions, error: transactionError } = await client
        .from("financial_transactions")
        .select("id,status,source_service_request_id")
        .in("source_service_request_id", ids);
      if (transactionError) {
        setError(transactionError.message);
        return;
      }
      setLinkedTransactions(
        Object.fromEntries(
          (transactions ?? [])
            .filter((transaction) => transaction.source_service_request_id)
            .map((transaction) => [
              transaction.source_service_request_id as string,
              { id: transaction.id, status: transaction.status },
            ]),
        ),
      );
    }
  }, [canRecordRevenue, client, organization.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function assign(request: Request) {
    const riderId = selectedRiders[request.id];
    if (!riderId) {
      setError("Choose a rider before assigning this booking.");
      return;
    }
    setBusy(request.id);
    setError(null);
    setNotice(null);
    const { error: assignError } = await client.rpc(
      "assign_mobility_booking_to_rider",
      { p_service_request_id: request.id, p_rider_id: riderId },
    );
    setBusy(null);
    if (assignError) setError(assignError.message);
    else {
      setNotice("Booking assigned to the selected eligible rider.");
      await load();
    }
  }

  async function recordRevenue(request: Request) {
    if (!confirmed[request.id]) {
      setError(
        "Confirm that the amount and payment method were actually received.",
      );
      return;
    }
    const amount = Number(amounts[request.id]);
    if (!Number.isFinite(amount) || amount <= 0 || !methods[request.id]) {
      setError(
        "Enter a positive received amount and its actual payment method.",
      );
      return;
    }
    setBusy(request.id);
    setError(null);
    setNotice(null);
    const { data, error: revenueError } = await client.rpc(
      "record_completed_booking_revenue",
      {
        p_service_request_id: request.id,
        p_amount: amount,
        p_currency: "KES",
        p_payment_method: methods[request.id],
      },
    );
    setBusy(null);
    if (revenueError) setError(revenueError.message);
    else {
      setLinkedTransactions((current) => ({
        ...current,
        [request.id]: { id: data as string, status: "pending" },
      }));
      setNotice(
        "A pending revenue transaction is linked. A founder must review and approve it before it enters posted reports.",
      );
      await load();
    }
  }

  const mobilityRequests = requests.filter((request) => {
    return request.mobility_booking;
  });

  return (
    <section className="space-y-5 rounded-2xl border bg-white p-4 sm:p-6">
      <div>
        <h2 className="text-xl font-semibold">Mobility dispatch</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Review live transport and delivery requests, assign an eligible rider
          with an active motorcycle, and link only confirmed receipts.
        </p>
      </div>
      {!canDispatch ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">
          Dispatch requires customer-growth management permission.
        </p>
      ) : loading ? (
        <p className="text-muted-foreground text-sm" role="status">
          Loading mobility bookings…
        </p>
      ) : mobilityRequests.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">
          No mobility bookings have been submitted yet.
        </p>
      ) : (
        <div className="space-y-4">
          {mobilityRequests.map((request) => {
            const service = Array.isArray(request.service)
              ? request.service[0]
              : request.service;
            const candidates = riders.filter((rider) =>
              assignments.some(
                (assignment) => assignment.rider_id === rider.id,
              ),
            );
            const assignedMotorcycle = assignments.find(
              (assignment) => assignment.rider_id === request.assigned_rider_id,
            )?.motorcycle?.registration_number;
            return (
              <article key={request.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="text-muted-foreground text-xs">
                      {request.booking_reference}
                    </p>
                    <h3 className="mt-1 font-semibold">
                      {service?.name ?? "Mobility service"}
                    </h3>
                  </div>
                  <span className="rounded-full border px-3 py-1 text-xs">
                    {request.status.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="mt-3 text-sm">
                  {request.pickup_location} → {request.destination}
                </p>
                <p className="text-muted-foreground mt-1 text-sm whitespace-pre-wrap">
                  {request.request_details}
                </p>
                {request.assigned_rider_id && (
                  <p className="mt-2 text-xs">
                    Assigned motorcycle: {assignedMotorcycle ?? "Not available"}
                  </p>
                )}
                {canDispatch &&
                  ["new", "triaged", "assignment_declined"].includes(
                    request.status,
                  ) && (
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <FormField label="Eligible rider">
                        <SelectInput
                          value={selectedRiders[request.id] ?? ""}
                          onChange={(event) =>
                            setSelectedRiders((current) => ({
                              ...current,
                              [request.id]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Select a rider</option>
                          {candidates.map((rider) => (
                            <option key={rider.id} value={rider.id}>
                              {rider.full_name}
                            </option>
                          ))}
                        </SelectInput>
                      </FormField>
                      <Button
                        className="self-end"
                        disabled={busy === request.id || !candidates.length}
                        onClick={() => void assign(request)}
                      >
                        Assign
                      </Button>
                    </div>
                  )}
                {canRecordRevenue &&
                  ["completed", "closed"].includes(request.status) && (
                    <div className="bg-muted/50 mt-4 rounded-lg p-3">
                      {linkedTransactions[request.id] ? (
                        <p className="text-sm">
                          Linked {linkedTransactions[request.id].status}{" "}
                          transaction:{" "}
                          <span className="font-mono text-xs">
                            {linkedTransactions[request.id].id}
                          </span>
                        </p>
                      ) : (
                        <div className="grid gap-3 sm:grid-cols-3">
                          <FormField label="Amount received (KES)">
                            <TextInput
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={amounts[request.id] ?? ""}
                              onChange={(event) =>
                                setAmounts((current) => ({
                                  ...current,
                                  [request.id]: event.target.value,
                                }))
                              }
                            />
                          </FormField>
                          <FormField label="Actual payment method">
                            <SelectInput
                              value={methods[request.id] ?? ""}
                              onChange={(event) =>
                                setMethods((current) => ({
                                  ...current,
                                  [request.id]: event.target.value,
                                }))
                              }
                            >
                              <option value="">Select method</option>
                              <option value="cash">Cash received</option>
                              <option value="mpesa">M-Pesa received</option>
                              <option value="bank">Bank received</option>
                            </SelectInput>
                          </FormField>
                          <label className="flex items-center gap-2 self-end text-xs">
                            <input
                              type="checkbox"
                              checked={confirmed[request.id] ?? false}
                              onChange={(event) =>
                                setConfirmed((current) => ({
                                  ...current,
                                  [request.id]: event.target.checked,
                                }))
                              }
                            />
                            I confirm this receipt is actual
                          </label>
                          <Button
                            className="sm:col-span-3 sm:justify-self-start"
                            disabled={busy === request.id}
                            onClick={() => void recordRevenue(request)}
                          >
                            Link pending revenue
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
              </article>
            );
          })}
        </div>
      )}
      {error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-sm" role="status">
          {notice}
        </p>
      )}
      <Button variant="outline" size="sm" onClick={() => void load()}>
        Refresh bookings
      </Button>
    </section>
  );
}
