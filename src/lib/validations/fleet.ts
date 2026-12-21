import { z } from "zod";

const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess(
    (value) => (value === "" || value === null ? undefined : Number(value)),
    schema.optional(),
  );

export const motorcycleSchema = z.object({
  registrationNumber: z.string().trim().min(2).max(40),
  make: z.string().trim().max(80),
  model: z.string().trim().max(80),
  year: optionalNumber(z.number().int().min(1980).max(2100)),
  status: z.enum([
    "active",
    "maintenance",
    "idle",
    "retired",
    "lost",
    "archived",
  ]),
  acquisitionCost: optionalNumber(z.number().min(0).max(999999999999)),
  acquisitionCurrency: z
    .string()
    .trim()
    .regex(/^[a-zA-Z]{3}$/)
    .transform((value) => value.toUpperCase()),
  acquiredOn: z.string(),
});

export const riderSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().max(40),
  licenseNumber: z.string().trim().max(80),
  status: z.enum(["active", "suspended", "inactive", "archived"]),
  availability: z.enum(["available", "assigned", "unavailable", "on_leave"]),
});

export const ownershipSchema = z.object({
  motorcycleId: z.string().uuid(),
  stakeholderId: z.string().uuid(),
  percentage: z.coerce.number().gt(0).lte(100),
  effectiveFrom: z.string().date(),
});

export const complianceSchema = z.object({
  motorcycleId: z.string().uuid(),
  recordType: z.enum(["insurance", "license"]),
  status: z.enum(["active", "expired", "cancelled"]),
  provider: z.string().trim().max(160),
  referenceNumber: z.string().trim().max(120),
  issuedOn: z.string().date().or(z.literal("")),
  expiresOn: z.string().date(),
});

export const maintenanceSchema = z.object({
  motorcycleId: z.string().uuid(),
  serviceType: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2000),
  servicedAt: z.string().date(),
  odometerKm: optionalNumber(z.number().int().min(0)),
  cost: optionalNumber(z.number().min(0).max(999999999999)),
  costCurrency: z
    .string()
    .trim()
    .regex(/^[a-zA-Z]{3}$/)
    .transform((value) => value.toUpperCase()),
  provider: z.string().trim().max(160),
  nextServiceDueOdometer: optionalNumber(z.number().int().min(0)),
  status: z.enum(["scheduled", "completed", "cancelled"]),
});

export const attendanceSchema = z.object({
  riderId: z.string().uuid(),
  attendanceDate: z.string().date(),
  status: z.enum(["present", "absent", "late", "excused"]),
  notes: z.string().trim().max(1000),
});

export const incidentSchema = z.object({
  riderId: z.string().uuid(),
  motorcycleId: z.string().uuid().optional(),
  incidentType: z.string().trim().min(2).max(100),
  description: z.string().trim().min(2).max(4000),
  severity: z.enum(["low", "medium", "high", "critical"]),
  occurredAt: z
    .string()
    .min(10)
    .refine((value) => !Number.isNaN(Date.parse(value))),
});

export const agreementSchema = z
  .object({
    riderId: z.string().uuid(),
    title: z.string().trim().min(2).max(180),
    terms: z.string().trim().max(4000),
    effectiveDate: z.string().date(),
    expiryDate: z.string().date().or(z.literal("")),
    status: z.enum(["draft", "active", "suspended", "terminated"]),
    signedAt: z
      .string()
      .refine((value) => !value || !Number.isNaN(Date.parse(value))),
    signedDocumentPath: z.string(),
  })
  .superRefine((agreement, context) => {
    if (agreement.status === "active") {
      if (!agreement.signedAt) {
        context.addIssue({
          code: "custom",
          message: "Add the date the agreement was signed.",
          path: ["signedAt"],
        });
      }
      if (!agreement.signedDocumentPath) {
        context.addIssue({
          code: "custom",
          message: "Upload and select the signed agreement document.",
          path: ["signedDocumentPath"],
        });
      }
    }
  });

const operationAmount = z.preprocess(
  (value) => Number(value),
  z.number().finite().min(0).max(999999999999),
);
const requiredAmount = z.preprocess(
  (value) => (value === "" || value === null ? Number.NaN : Number(value)),
  z.number().finite().min(0).max(999999999999),
);
const optionalAmount = z.preprocess(
  (value) => (value === "" || value === null ? undefined : Number(value)),
  z.number().finite().min(0).max(999999999999).optional(),
);

export const openingReportSchema = z.object({
  reportDate: z.string().date(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/),
  openingOdometer: z.preprocess(
    (value) => Number(value),
    z.number().int().min(0).max(2147483647),
  ),
  openingFuelLevel: z.preprocess(
    (value) => Number(value),
    z.number().finite().min(0).max(100),
  ),
  openingCondition: z.enum(["good", "minor_faults", "unsafe"]),
  openingFaults: z.string().trim().max(2000),
});

export const operationEntrySchema = z
  .object({
    entryType: z.enum(["trip", "service", "collection", "expense"]),
    description: z.string().trim().min(2).max(1000),
    quantity: z.preprocess(
      (value) => Number(value),
      z.number().int().min(1).max(10000),
    ),
    amount: operationAmount,
    paymentMethod: z.enum(["cash", "mpesa", "other"]).or(z.literal("")),
    expenseCategory: z.enum(["fuel", "repair", "other"]).or(z.literal("")),
  })
  .superRefine((entry, context) => {
    if (
      entry.entryType === "collection" &&
      (!entry.paymentMethod || entry.amount <= 0)
    ) {
      context.addIssue({
        code: "custom",
        message: "Collections need an amount and payment method.",
        path: ["amount"],
      });
    }
    if (
      entry.entryType === "expense" &&
      (!entry.expenseCategory || entry.amount <= 0)
    ) {
      context.addIssue({
        code: "custom",
        message: "Expenses need an amount and category.",
        path: ["amount"],
      });
    }
    if (["trip", "service"].includes(entry.entryType) && entry.amount !== 0) {
      context.addIssue({
        code: "custom",
        message: "Enter collections separately from trip and service activity.",
        path: ["amount"],
      });
    }
  });

export const closingReportSchema = z
  .object({
    openingOdometer: z.preprocess(
      (value) => Number(value),
      z.number().int().min(0).max(2147483647),
    ),
    openingFuelLevel: z.preprocess(
      (value) => Number(value),
      z.number().finite().min(0).max(100),
    ),
    openingCondition: z.enum(["good", "minor_faults", "unsafe"]),
    openingFaults: z.string().trim().max(2000),
    closingOdometer: z.preprocess(
      (value) => Number(value),
      z.number().int().min(0).max(2147483647),
    ),
    declaredCollections: requiredAmount,
    declaredExpenses: requiredAmount,
    actualRemittance: requiredAmount,
    closingNotes: z.string().trim().max(2000),
  })
  .refine((report) => report.closingOdometer >= report.openingOdometer, {
    message: "Closing odometer must not be less than the opening reading.",
    path: ["closingOdometer"],
  });

export const paymentArrangementSchema = z
  .object({
    agreementId: z.string().uuid(),
    frequency: z.enum(["daily", "weekly"]),
    method: z.enum(["fixed", "percentage"]),
    fixedAmount: optionalAmount,
    percentageRate: optionalAmount,
    percentageBasis: z
      .enum(["collections", "collections_less_expenses"])
      .or(z.literal("")),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/),
    weeklyDueWeekday: z.preprocess(
      (value) => (value === "" || value === null ? undefined : Number(value)),
      z.number().int().min(1).max(7).optional(),
    ),
    effectiveFrom: z.string().date(),
  })
  .superRefine((arrangement, context) => {
    if (
      arrangement.method === "fixed" &&
      arrangement.fixedAmount === undefined
    ) {
      context.addIssue({
        code: "custom",
        message: "Enter the fixed amount from the signed agreement.",
        path: ["fixedAmount"],
      });
    }
    if (
      arrangement.method === "percentage" &&
      (arrangement.percentageRate === undefined ||
        arrangement.percentageRate <= 0 ||
        arrangement.percentageRate > 100 ||
        !arrangement.percentageBasis)
    ) {
      context.addIssue({
        code: "custom",
        message:
          "Percentage terms need a rate above 0 and no more than 100, and a calculation basis.",
        path: ["percentageRate"],
      });
    }
    if (
      arrangement.frequency === "weekly" &&
      arrangement.weeklyDueWeekday === undefined
    ) {
      context.addIssue({
        code: "custom",
        message: "Choose the weekly remittance due day.",
        path: ["weeklyDueWeekday"],
      });
    }
  });
