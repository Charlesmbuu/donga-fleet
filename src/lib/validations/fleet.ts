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

export const agreementSchema = z.object({
  riderId: z.string().uuid(),
  title: z.string().trim().min(2).max(180),
  terms: z.string().trim().max(4000),
  effectiveDate: z.string().date(),
  expiryDate: z.string().date().or(z.literal("")),
  status: z.enum(["draft", "active", "suspended", "terminated"]),
});
