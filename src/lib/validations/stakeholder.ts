import { z } from "zod";

const moneyAmount = z
  .string()
  .trim()
  .regex(/^\d{1,12}(?:\.\d{1,2})?$/, "Enter an amount with up to 2 decimals.")
  .refine((value) => /[1-9]/.test(value), "Amount must be greater than zero.");
const optionalMoney = z
  .string()
  .regex(/^(?:|[0-9]{1,12}(?:\.[0-9]{1,2})?)$/, "Use up to 2 decimal places.");
const optionalPercentage = z
  .string()
  .regex(
    /^(?:|100(?:\.0{1,2})?|[0-9]{1,2}(?:\.[0-9]{1,2})?)$/,
    "Enter a percentage from 0 to 100 with up to 2 decimals.",
  );
const optionalInterestRate = z
  .string()
  .regex(
    /^(?:|100(?:\.0{1,4})?|[0-9]{1,2}(?:\.[0-9]{1,4})?)$/,
    "Enter an interest rate from 0 to 100 with up to 4 decimals.",
  );

export const stakeholderSchema = z.object({
  name: z.string().trim().min(2).max(160),
  stakeholderType: z.enum(["individual", "company", "trust", "partner"]),
  email: z.email().or(z.literal("")),
  phone: z.string().trim().max(40),
  role: z.enum([
    "founder",
    "shareholder",
    "motorcycle_asset_owner",
    "capital_contributor",
    "lender",
    "operational_partner",
    "other_contractual_stakeholder",
  ]),
});

export const stakeholderGovernanceSchema = z.object({
  requestType: z.enum([
    "new_arrangement",
    "agreement_change",
    "ownership_change",
    "capital_withdrawal",
    "profit_distribution",
    "major_expenditure",
  ]),
  stakeholderId: z.string(),
  agreementId: z.string(),
  motorcycleId: z.string(),
  supersedeOwnershipId: z.string(),
  title: z.string().trim().max(180),
  arrangementType: z.enum([
    "",
    "ownership",
    "loan",
    "capital_commitment",
    "revenue_share",
    "fixed_payment",
    "operational_partnership",
    "other",
  ]),
  terms: z.string().trim().max(6000),
  effectiveDate: z.string().date().or(z.literal("")),
  amount: z.string(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  paymentFrequency: z.enum([
    "",
    "daily",
    "weekly",
    "monthly",
    "once",
    "custom",
  ]),
  paymentAmount: optionalMoney,
  sharePercentage: optionalPercentage,
  shareBasis: z.enum(["", "gross_revenue", "net_profit", "other"]),
  capitalCommitment: optionalMoney,
  loanPrincipal: optionalMoney,
  interestRate: optionalInterestRate,
  ownershipPercentage: optionalPercentage,
});

export const positiveMoneyAmountSchema = moneyAmount;
