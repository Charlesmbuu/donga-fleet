"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { BatteryCharging, Leaf, Wrench } from "lucide-react";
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
import { formatDate, messageFromError, readRows } from "@/lib/fleet/types";

type Motorcycle = {
  id: string;
  registration_number: string;
  status: string;
  current_odometer_km: number;
  powertrain_type: string;
  battery_capacity_kwh: string | number | null;
  battery_health_percent: string | number | null;
  battery_notes: string | null;
};

type MonthlyRecord = {
  month_start: string;
  motorcycle_id: string;
  registration_number: string;
  powertrain_type: string;
  energy_source: string;
  unit: string;
  energy_used: string | number;
  distance_km: number;
  energy_per_100_km: string | number | null;
  estimated_emissions_kg_co2e: string | number | null;
};

type EmissionFactor = {
  id: string;
  energy_source: string;
  unit: string;
  kg_co2e_per_unit: string | number;
  effective_from: string;
  source_description: string;
  source_url: string | null;
};

type DowntimeRecord = {
  id: string;
  motorcycle_id: string;
  started_at: string;
  ended_at: string | null;
  reason: string;
};

type Initiative = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  started_on: string | null;
  target_date: string | null;
};

type SustainabilityData = {
  motorcycles: Motorcycle[];
  monthly: MonthlyRecord[];
  factors: EmissionFactor[];
  downtime: DowntimeRecord[];
  initiatives: Initiative[];
};

const emptyData: SustainabilityData = {
  motorcycles: [],
  monthly: [],
  factors: [],
  downtime: [],
  initiatives: [],
};

const energyUnits: Record<string, string> = {
  petrol: "litre",
  diesel: "litre",
  electric: "kwh",
  other: "other",
};

function numberValue(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function localDateTime() {
  return new Date().toISOString();
}

function durationDays(startedAt: string, endedAt: string | null) {
  const milliseconds =
    new Date(endedAt ?? localDateTime()).getTime() -
    new Date(startedAt).getTime();
  return Math.max(0, milliseconds / 86_400_000);
}

export function SustainableMobilityWorkspace({
  access,
}: {
  access: WorkspaceAccess;
}) {
  const { client, organization, userId } = access;
  const canManageFleet =
    organization.isFounder || organization.permissions.includes("manage_fleet");
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [energySource, setEnergySource] = useState("petrol");
  const [factorSource, setFactorSource] = useState("petrol");
  const [profileMotorcycleId, setProfileMotorcycleId] = useState("");
  const profileMotorcycle = data.motorcycles.find(
    (motorcycle) => motorcycle.id === profileMotorcycleId,
  );

  const load = useCallback(async () => {
    if (!canManageFleet) {
      setData(emptyData);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [
        motorcycleResult,
        monthlyResult,
        factorResult,
        downtimeResult,
        initiativeResult,
      ] = await Promise.all([
        client
          .from("motorcycles")
          .select(
            "id,registration_number,status,current_odometer_km,powertrain_type,battery_capacity_kwh,battery_health_percent,battery_notes",
          )
          .eq("organization_id", organization.id)
          .order("registration_number"),
        client
          .from("motorcycle_sustainability_monthly")
          .select(
            "month_start,motorcycle_id,registration_number,powertrain_type,energy_source,unit,energy_used,distance_km,energy_per_100_km,estimated_emissions_kg_co2e",
          )
          .eq("organization_id", organization.id)
          .order("month_start", { ascending: false })
          .limit(240),
        client
          .from("motorcycle_emission_factors")
          .select(
            "id,energy_source,unit,kg_co2e_per_unit,effective_from,source_description,source_url",
          )
          .eq("organization_id", organization.id)
          .order("effective_from", { ascending: false }),
        client
          .from("motorcycle_downtime_records")
          .select("id,motorcycle_id,started_at,ended_at,reason")
          .eq("organization_id", organization.id)
          .order("started_at", { ascending: false })
          .limit(100),
        client
          .from("sustainability_initiatives")
          .select("id,title,description,status,started_on,target_date")
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false }),
      ]);

      const nextData = {
        motorcycles: readRows<Motorcycle>(motorcycleResult),
        monthly: readRows<MonthlyRecord>(monthlyResult),
        factors: readRows<EmissionFactor>(factorResult),
        downtime: readRows<DowntimeRecord>(downtimeResult),
        initiatives: readRows<Initiative>(initiativeResult),
      };
      setData(nextData);
    } catch (loadError) {
      setError(messageFromError(loadError));
    } finally {
      setLoading(false);
    }
  }, [canManageFleet, client, organization.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function mutate(
    work: () => Promise<void>,
    successMessage: string,
    form?: HTMLFormElement,
  ) {
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      await load();
      form?.reset();
      setNotice(successMessage);
    } catch (mutationError) {
      setError(messageFromError(mutationError));
    } finally {
      setPending(false);
    }
  }

  async function updateMotorcycle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const motorcycleId = String(values.get("motorcycleId") ?? "");
    const powertrainType = String(values.get("powertrainType") ?? "");
    const capacity = numberValue(values.get("batteryCapacity"));
    const health = numberValue(values.get("batteryHealth"));
    if (
      !motorcycleId ||
      !["combustion", "electric", "hybrid", "other"].includes(powertrainType) ||
      (capacity !== null && capacity <= 0) ||
      (health !== null && (health < 0 || health > 100))
    ) {
      setError(
        "Enter a valid motorcycle type, battery capacity, and battery health.",
      );
      return;
    }
    await mutate(async () => {
      const { error: updateError } = await client
        .from("motorcycles")
        .update({
          powertrain_type: powertrainType,
          battery_capacity_kwh: capacity,
          battery_health_percent: health,
          battery_notes:
            String(values.get("batteryNotes") ?? "").trim() || null,
        })
        .eq("id", motorcycleId)
        .eq("organization_id", organization.id);
      if (updateError) throw new Error(updateError.message);
    }, "Motorcycle sustainability profile updated.");
  }

  async function recordEnergyUse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const quantity = numberValue(values.get("quantityUsed"));
    const odometer = numberValue(values.get("odometerKm"));
    const source = String(values.get("source") ?? "");
    const unit = String(values.get("unit") ?? "");
    if (
      !String(values.get("motorcycleId") ?? "") ||
      quantity === null ||
      quantity <= 0 ||
      odometer === null ||
      !Number.isInteger(odometer) ||
      odometer <= 0 ||
      energyUnits[source] !== unit
    ) {
      setError(
        "Check the energy source, unit, quantity, motorcycle, and odometer.",
      );
      return;
    }
    await mutate(
      async () => {
        const { error: insertError } = await client
          .from("motorcycle_energy_records")
          .insert({
            organization_id: organization.id,
            motorcycle_id: String(values.get("motorcycleId")),
            energy_source: source,
            unit,
            quantity_used: quantity,
            odometer_km: odometer,
            charge_location:
              String(values.get("chargeLocation") ?? "").trim() || null,
            notes: String(values.get("notes") ?? "").trim() || null,
            recorded_by: userId,
          });
        if (insertError) throw new Error(insertError.message);
      },
      "Energy-use record saved and odometer advanced.",
      form,
    );
  }

  async function saveFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const source = String(values.get("factorSource") ?? "");
    const factor = numberValue(values.get("factor"));
    const effectiveFrom = String(values.get("effectiveFrom") ?? "");
    const description = String(values.get("sourceDescription") ?? "").trim();
    if (
      !energyUnits[source] ||
      factor === null ||
      factor < 0 ||
      !effectiveFrom ||
      description.length < 3
    ) {
      setError("Enter a valid factor, effective date, and documented source.");
      return;
    }
    await mutate(
      async () => {
        const { error: insertError } = await client
          .from("motorcycle_emission_factors")
          .insert({
            organization_id: organization.id,
            energy_source: source,
            unit: energyUnits[source],
            kg_co2e_per_unit: factor,
            effective_from: effectiveFrom,
            source_description: description,
            source_url: String(values.get("sourceUrl") ?? "").trim() || null,
            recorded_by: userId,
          });
        if (insertError) throw new Error(insertError.message);
      },
      "Emission factor version saved.",
      form,
    );
  }

  async function startDowntime(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const motorcycleId = String(values.get("motorcycleId") ?? "");
    const reason = String(values.get("reason") ?? "").trim();
    if (!motorcycleId || reason.length < 3) {
      setError("Select a motorcycle and enter a downtime reason.");
      return;
    }
    await mutate(
      async () => {
        const { error: insertError } = await client
          .from("motorcycle_downtime_records")
          .insert({
            organization_id: organization.id,
            motorcycle_id: motorcycleId,
            started_at: new Date().toISOString(),
            reason,
            recorded_by: userId,
          });
        if (insertError) throw new Error(insertError.message);
      },
      "Downtime period started.",
      form,
    );
  }

  async function closeDowntime(record: DowntimeRecord) {
    await mutate(async () => {
      const { error: updateError } = await client
        .from("motorcycle_downtime_records")
        .update({ ended_at: new Date().toISOString() })
        .eq("id", record.id)
        .eq("organization_id", organization.id)
        .is("ended_at", null);
      if (updateError) throw new Error(updateError.message);
    }, "Downtime period closed.");
  }

  async function addInitiative(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const title = String(values.get("title") ?? "").trim();
    if (title.length < 3) {
      setError("Enter an initiative name of at least three characters.");
      return;
    }
    await mutate(
      async () => {
        const { error: insertError } = await client
          .from("sustainability_initiatives")
          .insert({
            organization_id: organization.id,
            title,
            description:
              String(values.get("initiativeDescription") ?? "").trim() || null,
            started_on: String(values.get("startedOn") ?? "") || null,
            target_date: String(values.get("targetDate") ?? "") || null,
            status: "planned",
            recorded_by: userId,
          });
        if (insertError) throw new Error(insertError.message);
      },
      "Sustainability initiative recorded.",
      form,
    );
  }

  async function advanceInitiative(initiative: Initiative) {
    const now = new Date();
    const completing = initiative.status === "in_progress";
    await mutate(
      async () => {
        const { error: updateError } = await client
          .from("sustainability_initiatives")
          .update(
            completing
              ? { status: "completed", completed_at: now.toISOString() }
              : {
                  status: "in_progress",
                  started_on:
                    initiative.started_on ?? now.toISOString().slice(0, 10),
                },
          )
          .eq("id", initiative.id)
          .eq("organization_id", organization.id);
        if (updateError) throw new Error(updateError.message);
      },
      completing ? "Initiative marked complete." : "Initiative started.",
    );
  }

  const vehicleCount = data.motorcycles.length;
  const electricCount = data.motorcycles.filter(
    (motorcycle) =>
      motorcycle.powertrain_type === "electric" ||
      motorcycle.powertrain_type === "hybrid",
  ).length;
  const latestMonth = useMemo(
    () =>
      data.monthly.reduce<string | null>(
        (latest, record) =>
          latest === null || record.month_start > latest
            ? record.month_start
            : latest,
        null,
      ),
    [data.monthly],
  );
  const latestMonthRecords = data.monthly.filter(
    (record) => record.month_start === latestMonth,
  );
  const comparableGroups = new Map<string, MonthlyRecord[]>();
  for (const record of latestMonthRecords) {
    const key = `${record.energy_source}:${record.unit}`;
    const group = comparableGroups.get(key) ?? [];
    group.push(record);
    comparableGroups.set(key, group);
  }

  if (!canManageFleet) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Fleet permission required</CardTitle>
          <CardDescription>
            Sustainability records are limited to organization members with
            fleet management permission.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <p
          role="alert"
          className="border-destructive/30 text-destructive rounded-lg border p-3 text-sm"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="border-primary/30 rounded-lg border p-3 text-sm"
        >
          {notice}
        </p>
      )}
      {loading && (
        <p role="status" className="text-muted-foreground text-sm">
          Loading sustainability records…
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>Registered motorcycles</CardDescription>
            <CardTitle className="text-2xl">{vehicleCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Electric or hybrid powertrains</CardDescription>
            <CardTitle className="text-2xl">
              {electricCount} / {vehicleCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Motorcycle powertrain and battery details</CardTitle>
          <CardDescription>
            Battery fields are optional and only apply where a battery is
            present.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.motorcycles.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Register a motorcycle before adding sustainability details.
            </p>
          ) : (
            <form
              onSubmit={updateMotorcycle}
              className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
            >
              <label className="text-sm">
                Motorcycle
                <select
                  required
                  name="motorcycleId"
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                  value={profileMotorcycleId}
                  onChange={(event) =>
                    setProfileMotorcycleId(event.currentTarget.value)
                  }
                >
                  <option value="" disabled>
                    Select motorcycle
                  </option>
                  {data.motorcycles.map((motorcycle) => (
                    <option key={motorcycle.id} value={motorcycle.id}>
                      {motorcycle.registration_number}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Powertrain
                <select
                  name="powertrainType"
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                  key={profileMotorcycleId}
                  defaultValue={
                    profileMotorcycle?.powertrain_type ?? "combustion"
                  }
                >
                  <option value="combustion">Combustion</option>
                  <option value="electric">Electric</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="text-sm">
                Battery capacity (kWh, optional)
                <input
                  name="batteryCapacity"
                  type="number"
                  min="0.01"
                  step="0.01"
                  key={`${profileMotorcycleId}-capacity`}
                  defaultValue={profileMotorcycle?.battery_capacity_kwh ?? ""}
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <label className="text-sm">
                Battery health (%)
                <input
                  name="batteryHealth"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  key={`${profileMotorcycleId}-health`}
                  defaultValue={profileMotorcycle?.battery_health_percent ?? ""}
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <label className="text-sm md:col-span-2">
                Battery/charging notes
                <input
                  name="batteryNotes"
                  maxLength={1000}
                  key={`${profileMotorcycleId}-notes`}
                  defaultValue={profileMotorcycle?.battery_notes ?? ""}
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <Button
                className="md:col-span-2 xl:col-span-3"
                disabled={pending}
              >
                Save motorcycle details
              </Button>
            </form>
          )}
          {data.motorcycles.length > 0 && (
            <ul className="mt-5 grid gap-2 border-t pt-4 sm:grid-cols-2">
              {data.motorcycles.map((motorcycle) => (
                <li
                  key={motorcycle.id}
                  className="rounded-lg border p-3 text-sm"
                >
                  <p className="font-medium">
                    {motorcycle.registration_number} ·{" "}
                    {motorcycle.powertrain_type}
                  </p>
                  {motorcycle.battery_capacity_kwh !== null && (
                    <p className="text-muted-foreground mt-1 text-xs">
                      Battery {motorcycle.battery_capacity_kwh} kWh
                      {motorcycle.battery_health_percent === null
                        ? ""
                        : ` · health ${motorcycle.battery_health_percent}%`}
                    </p>
                  )}
                  {motorcycle.battery_notes && (
                    <p className="text-muted-foreground mt-1 text-xs">
                      {motorcycle.battery_notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <section className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BatteryCharging className="size-5" />
              Record energy used
            </CardTitle>
            <CardDescription>
              Enter measured energy used since the previous verified odometer
              reading. The database derives distance and advances the odometer
              atomically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={recordEnergyUse}
              className="grid gap-3 sm:grid-cols-2"
            >
              <label className="text-sm sm:col-span-2">
                Motorcycle
                <select
                  required
                  name="motorcycleId"
                  defaultValue=""
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                >
                  <option value="" disabled>
                    Select motorcycle
                  </option>
                  {data.motorcycles
                    .filter(
                      (motorcycle) =>
                        !["retired", "lost", "archived"].includes(
                          motorcycle.status,
                        ),
                    )
                    .map((motorcycle) => (
                      <option key={motorcycle.id} value={motorcycle.id}>
                        {motorcycle.registration_number} · current odometer{" "}
                        {motorcycle.current_odometer_km} km
                      </option>
                    ))}
                </select>
              </label>
              <label className="text-sm">
                Energy source
                <select
                  name="source"
                  value={energySource}
                  onChange={(event) => setEnergySource(event.target.value)}
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                >
                  <option value="petrol">Petrol</option>
                  <option value="diesel">Diesel</option>
                  <option value="electric">Electricity</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="text-sm">
                Unit
                <input
                  name="unit"
                  readOnly
                  value={energyUnits[energySource]}
                  className="border-input bg-muted mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <label className="text-sm">
                Quantity used
                <input
                  name="quantityUsed"
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <label className="text-sm">
                Current odometer (km)
                <input
                  name="odometerKm"
                  type="number"
                  min="1"
                  step="1"
                  required
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              {energySource === "electric" && (
                <label className="text-sm sm:col-span-2">
                  Charging location (optional)
                  <input
                    name="chargeLocation"
                    maxLength={200}
                    className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                  />
                </label>
              )}
              <label className="text-sm sm:col-span-2">
                Notes (optional)
                <input
                  name="notes"
                  maxLength={1000}
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <Button className="sm:col-span-2" disabled={pending}>
                Save energy-use record
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Leaf className="size-5" />
              Emission factors
            </CardTitle>
            <CardDescription>
              No default factor is assumed. Add only a factor with a traceable
              source; resulting emissions are estimates.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={saveFactor} className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                Energy source
                <select
                  name="factorSource"
                  value={factorSource}
                  onChange={(event) => setFactorSource(event.target.value)}
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                >
                  <option value="petrol">Petrol</option>
                  <option value="diesel">Diesel</option>
                  <option value="electric">Electricity</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="text-sm">
                kg CO2e per {energyUnits[factorSource]}
                <input
                  name="factor"
                  type="number"
                  min="0"
                  step="0.000001"
                  required
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <label className="text-sm">
                Effective from
                <input
                  name="effectiveFrom"
                  type="date"
                  required
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <label className="text-sm">
                Source description
                <input
                  name="sourceDescription"
                  minLength={3}
                  maxLength={500}
                  required
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <label className="text-sm sm:col-span-2">
                Source URL (optional)
                <input
                  name="sourceUrl"
                  type="url"
                  maxLength={2000}
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <Button className="sm:col-span-2" disabled={pending}>
                Save sourced factor
              </Button>
            </form>
            {data.factors.length > 0 && (
              <ul className="divide-y border-t">
                {data.factors.slice(0, 6).map((factor) => (
                  <li
                    key={factor.id}
                    className="flex flex-col gap-1 py-3 text-sm"
                  >
                    <span className="font-medium">
                      {factor.energy_source} · {factor.kg_co2e_per_unit} kg
                      CO2e/{factor.unit}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      Effective {formatDate(factor.effective_from)} ·{" "}
                      {factor.source_description}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wrench className="size-5" />
              Downtime tracking
            </CardTitle>
            <CardDescription>
              Record explicit unavailable periods; open periods continue
              accumulating until closed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form
              onSubmit={startDowntime}
              className="grid gap-3 sm:grid-cols-2"
            >
              <label className="text-sm">
                Motorcycle
                <select
                  name="motorcycleId"
                  required
                  defaultValue=""
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                >
                  <option value="" disabled>
                    Select motorcycle
                  </option>
                  {data.motorcycles.map((motorcycle) => (
                    <option key={motorcycle.id} value={motorcycle.id}>
                      {motorcycle.registration_number}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Reason
                <input
                  name="reason"
                  minLength={3}
                  maxLength={1000}
                  required
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <Button className="sm:col-span-2" disabled={pending}>
                Start downtime period
              </Button>
            </form>
            {data.downtime.length === 0 ? (
              <p className="text-muted-foreground border-t pt-4 text-sm">
                No downtime periods have been recorded.
              </p>
            ) : (
              <ul className="divide-y border-t">
                {data.downtime.map((record) => {
                  const motorcycle = data.motorcycles.find(
                    (item) => item.id === record.motorcycle_id,
                  );
                  return (
                    <li
                      key={record.id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-medium">
                          {motorcycle?.registration_number ?? "Motorcycle"} ·{" "}
                          {record.reason}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {new Date(record.started_at).toLocaleString()} ·{" "}
                          {durationDays(
                            record.started_at,
                            record.ended_at,
                          ).toFixed(1)}{" "}
                          days
                          {record.ended_at ? "" : " · ongoing"}
                        </p>
                      </div>
                      {!record.ended_at && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pending}
                          onClick={() => void closeDowntime(record)}
                        >
                          End downtime
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Waste reduction initiatives</CardTitle>
            <CardDescription>
              Keep initiatives and progress separate from financial ledger
              transactions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={addInitiative} className="grid gap-3">
              <label className="text-sm">
                Initiative
                <input
                  name="title"
                  minLength={3}
                  maxLength={160}
                  required
                  className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                />
              </label>
              <label className="text-sm">
                Description
                <textarea
                  name="initiativeDescription"
                  maxLength={2000}
                  className="border-input bg-background mt-1 min-h-20 w-full rounded-md border px-3 py-2"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">
                  Start date (optional)
                  <input
                    name="startedOn"
                    type="date"
                    className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                  />
                </label>
                <label className="text-sm">
                  Target date (optional)
                  <input
                    name="targetDate"
                    type="date"
                    className="border-input bg-background mt-1 h-9 w-full rounded-md border px-3"
                  />
                </label>
              </div>
              <Button disabled={pending}>Record initiative</Button>
            </form>
            <ul className="divide-y border-t">
              {data.initiatives.map((initiative) => (
                <li key={initiative.id} className="py-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{initiative.title}</span>
                      <Badge variant="secondary">{initiative.status}</Badge>
                    </div>
                    {["planned", "in_progress"].includes(initiative.status) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => void advanceInitiative(initiative)}
                      >
                        {initiative.status === "planned"
                          ? "Start initiative"
                          : "Mark complete"}
                      </Button>
                    )}
                  </div>
                  {initiative.description && (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {initiative.description}
                    </p>
                  )}
                  {initiative.target_date && (
                    <p className="text-muted-foreground mt-1 text-xs">
                      Target {formatDate(initiative.target_date)}
                    </p>
                  )}
                </li>
              ))}
              {data.initiatives.length === 0 && (
                <li className="text-muted-foreground py-3 text-sm">
                  No initiatives have been recorded.
                </li>
              )}
            </ul>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Environmental performance report</CardTitle>
          <CardDescription>
            Energy efficiency is reported per vehicle and energy source.
            Emissions are estimates only where an effective, sourced factor
            exists. No fleet-wide carbon-neutral claim is made.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {data.monthly.length === 0 ? (
            <p className="text-muted-foreground rounded-lg border border-dashed p-5 text-sm">
              No measured energy-use records are available. Add records to
              calculate distance-based consumption.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="text-muted-foreground border-b">
                    <th className="py-2 pr-3 font-medium">Period</th>
                    <th className="py-2 pr-3 font-medium">Motorcycle</th>
                    <th className="py-2 pr-3 font-medium">Energy used</th>
                    <th className="py-2 pr-3 font-medium">Distance</th>
                    <th className="py-2 pr-3 font-medium">Per 100 km</th>
                    <th className="py-2 font-medium">Estimated kg CO2e</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.monthly.map((record) => (
                    <tr
                      key={`${record.month_start}-${record.motorcycle_id}-${record.energy_source}`}
                    >
                      <td className="py-3 pr-3">
                        {formatDate(record.month_start)}
                      </td>
                      <td className="py-3 pr-3">
                        {record.registration_number} · {record.energy_source}
                      </td>
                      <td className="py-3 pr-3">
                        {record.energy_used} {record.unit}
                      </td>
                      <td className="py-3 pr-3">{record.distance_km} km</td>
                      <td className="py-3 pr-3">
                        {record.energy_per_100_km === null
                          ? "—"
                          : `${record.energy_per_100_km} ${record.unit}`}
                      </td>
                      <td className="py-3">
                        {record.estimated_emissions_kg_co2e === null
                          ? "Factor unavailable"
                          : `${record.estimated_emissions_kg_co2e} kg`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t pt-4">
            <h3 className="font-medium">Efficiency review opportunities</h3>
            <p className="text-muted-foreground mt-1 text-sm">
              Compare only motorcycles using the same energy source and unit.
              Higher measured energy per 100 km can be prioritized for a
              maintenance and operating review; it is not proof of a fault.
            </p>
            <ul className="mt-3 space-y-2">
              {Array.from(comparableGroups.entries())
                .filter(([, records]) => records.length > 1)
                .map(([key, records]) => {
                  const highest = records.reduce((current, record) =>
                    Number(record.energy_per_100_km ?? 0) >
                    Number(current.energy_per_100_km ?? 0)
                      ? record
                      : current,
                  );
                  return (
                    <li key={key} className="text-sm">
                      {key.replace(":", " · ")}: review{" "}
                      <span className="font-medium">
                        {highest.registration_number}
                      </span>{" "}
                      ({highest.energy_per_100_km} {highest.unit}/100 km)
                    </li>
                  );
                })}
              {Array.from(comparableGroups.values()).every(
                (records) => records.length < 2,
              ) && (
                <li className="text-muted-foreground text-sm">
                  Comparable records for at least two motorcycles are needed
                  before ranking consumption.
                </li>
              )}
            </ul>
          </div>
          <p className="text-muted-foreground border-t pt-4 text-sm">
            Route efficiency is not calculated because route/mapping records are
            not integrated. Distance and fuel/energy measures do not post to
            financial accounts. Emission factors are user-configured with source
            provenance; missing factors remain unestimated.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
