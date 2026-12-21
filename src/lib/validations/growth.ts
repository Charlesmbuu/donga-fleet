import { z } from "zod";

const contactFields = {
  email: z.string().trim().email().max(254).or(z.literal("")),
  phone: z.string().trim().max(40),
};

function hasContact(value: { email: string; phone: string }) {
  return Boolean(value.email || value.phone);
}

export const customerRegistrationSchema = z
  .object({
    fullName: z.string().trim().min(2).max(160),
    ...contactFields,
  })
  .refine(hasContact, {
    message: "Enter an email address or phone number.",
    path: ["email"],
  });

export const serviceRequestSchema = z
  .object({
    serviceId: z.string().uuid(),
    fullName: z.string().trim().min(2).max(160),
    ...contactFields,
    requestDetails: z.string().trim().min(10).max(2000),
  })
  .refine(hasContact, {
    message: "Enter an email address or phone number.",
    path: ["email"],
  });

export const partnershipEnquirySchema = z
  .object({
    organizationName: z.string().trim().min(2).max(180),
    contactName: z.string().trim().min(2).max(160),
    ...contactFields,
    enquiry: z.string().trim().min(10).max(2000),
  })
  .refine(hasContact, {
    message: "Enter an email address or phone number.",
    path: ["email"],
  });

export const riderApplicationSchema = z
  .object({
    fullName: z.string().trim().min(2).max(160),
    ...contactFields,
    licenseNumber: z.string().trim().max(120),
    yearsExperience: z.string().regex(/^(?:|[0-9]|[1-5][0-9]|60)$/),
    availability: z.string().trim().max(500),
    applicationNote: z.string().trim().max(2000),
  })
  .refine(hasContact, {
    message: "Enter an email address or phone number.",
    path: ["email"],
  });

export const serviceListingSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.enum([
    "motorcycle_transport",
    "delivery",
    "fleet_services",
    "maintenance",
    "corporate_partnership",
    "other",
  ]),
  summary: z.string().trim().min(10).max(600),
  serviceDetails: z.string().trim().max(2000),
});
