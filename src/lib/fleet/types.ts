export type Motorcycle = {
  id: string;
  organization_id: string;
  registration_number: string;
  make: string | null;
  model: string | null;
  year: number | null;
  status: string;
  acquisition_cost: number | null;
  acquisition_currency: string;
  acquired_on: string | null;
  current_odometer_km: number;
};

export type Rider = {
  id: string;
  profile_id?: string | null;
  full_name: string;
  phone: string | null;
  license_number: string | null;
  status: string;
  availability: string;
};

export type Stakeholder = {
  id: string;
  name: string;
  stakeholder_type: string;
};

export type Assignment = {
  id: string;
  rider_id: string;
  motorcycle_id: string;
  assigned_from: string;
  assigned_to: string | null;
  status: string;
};

export type OwnershipRecord = {
  id: string;
  motorcycle_id: string;
  stakeholder_id: string;
  ownership_percentage: number;
  effective_from: string;
  effective_to: string | null;
  status: string;
};

export type OdometerReading = {
  id: string;
  motorcycle_id: string;
  recorded_at: string;
  odometer_km: number;
  notes: string | null;
};

export type MaintenanceRecord = {
  id: string;
  motorcycle_id: string;
  service_type: string;
  description: string | null;
  serviced_at: string;
  odometer_km: number | null;
  cost: number | null;
  cost_currency: string;
  provider: string | null;
  next_service_due_odometer: number | null;
  status: string;
};

export type ComplianceRecord = {
  id: string;
  motorcycle_id: string;
  record_type: string;
  provider: string | null;
  reference_number: string | null;
  issued_on: string | null;
  expires_on: string;
  status: string;
};

export function readRows<T>(result: {
  data: unknown;
  error: { message: string } | null;
}): T[] {
  if (result.error) {
    throw new Error(result.error.message);
  }
  if (!Array.isArray(result.data)) {
    throw new Error("The database returned an unexpected list response.");
  }
  return result.data as T[];
}

export function messageFromError(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}

export function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(`${value.slice(0, 10)}T00:00:00`),
  );
}

export function formatMoney(
  amount: number | null,
  currency: string | null = "KES",
) {
  if (amount === null) return "—";
  const currencyCode = currency?.trim().toUpperCase();
  if (!currencyCode || !/^[A-Z]{3}$/.test(currencyCode)) {
    return `${currency?.trim() || "Invalid currency"} ${amount.toLocaleString(
      undefined,
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
    )}`;
  }
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 2,
  }).format(amount);
}
