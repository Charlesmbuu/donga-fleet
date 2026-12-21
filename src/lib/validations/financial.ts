import { z } from "zod";

const moneyAmount = z
  .string()
  .trim()
  .regex(
    /^\d{1,12}(?:\.\d{1,2})?$/,
    "Use a positive amount with up to 2 decimals.",
  )
  .refine((value) => /[1-9]/.test(value), "Amount must be greater than zero.");

const optionalMoneyAmount = z
  .string()
  .trim()
  .regex(/^(?:\d{1,12}(?:\.\d{1,2})?)?$/, "Use up to 2 decimal places.");

export const financialTransactionSchema = z
  .object({
    financialKind: z.enum([
      "rider_remittance",
      "other_revenue",
      "fuel",
      "maintenance",
      "operating_expense",
      "asset_acquisition",
      "receivable_invoice",
      "receivable_collection",
      "payable_bill",
      "payable_payment",
      "loan_received",
      "loan_repayment",
      "capital_contribution",
      "stakeholder_obligation",
      "stakeholder_payment",
      "distribution",
      "refund",
      "cash_transfer",
    ]),
    amount: moneyAmount,
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/, "Enter a three-letter uppercase currency code."),
    paymentMethod: z.enum([
      "cash",
      "mpesa",
      "bank",
      "accounts_receivable",
      "accounts_payable",
      "stakeholder_obligation",
    ]),
    transferToMethod: z.enum(["", "cash", "mpesa", "bank"]),
    description: z.string().trim().min(2).max(500),
    occurredAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
    stakeholderId: z.string(),
    riderId: z.string(),
    motorcycleId: z.string(),
    dueDate: z.string().date().or(z.literal("")),
    referenceNumber: z.string().trim().max(120),
    principalAmount: optionalMoneyAmount,
    interestAmount: optionalMoneyAmount,
  })
  .superRefine((entry, context) => {
    const needsStakeholder = [
      "receivable_invoice",
      "receivable_collection",
      "payable_bill",
      "payable_payment",
      "loan_received",
      "loan_repayment",
      "capital_contribution",
      "stakeholder_obligation",
      "stakeholder_payment",
      "distribution",
    ].includes(entry.financialKind);
    if (needsStakeholder && !entry.stakeholderId) {
      context.addIssue({
        code: "custom",
        message: "Select a stakeholder or counterparty.",
        path: ["stakeholderId"],
      });
    }

    if (
      ["receivable_invoice", "payable_bill", "stakeholder_obligation"].includes(
        entry.financialKind,
      ) &&
      !entry.dueDate
    ) {
      context.addIssue({
        code: "custom",
        message: "Choose a due date for this obligation.",
        path: ["dueDate"],
      });
    }

    if (entry.financialKind === "rider_remittance" && !entry.riderId) {
      context.addIssue({
        code: "custom",
        message: "Select the rider who remitted the funds.",
        path: ["riderId"],
      });
    }
    if (entry.financialKind === "asset_acquisition" && !entry.motorcycleId) {
      context.addIssue({
        code: "custom",
        message: "Select the motorcycle acquired.",
        path: ["motorcycleId"],
      });
    }
    if (entry.financialKind === "cash_transfer") {
      if (
        !["cash", "mpesa", "bank"].includes(entry.paymentMethod) ||
        !entry.transferToMethod ||
        entry.transferToMethod === entry.paymentMethod
      ) {
        context.addIssue({
          code: "custom",
          message: "Select different source and destination cash accounts.",
          path: ["transferToMethod"],
        });
      }
    } else if (entry.transferToMethod) {
      context.addIssue({
        code: "custom",
        message: "A destination account is only used for cash transfers.",
        path: ["transferToMethod"],
      });
    }

    if (entry.financialKind === "loan_repayment") {
      const principal = entry.principalAmount || "0";
      const interest = entry.interestAmount || "0";
      const cents = (value: string) => {
        const [units, fraction = ""] = value.split(".");
        return BigInt(units) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
      };
      if (
        !entry.principalAmount ||
        !entry.interestAmount ||
        cents(principal) + cents(interest) !== cents(entry.amount)
      ) {
        context.addIssue({
          code: "custom",
          message: "Principal and interest must add up exactly to the payment.",
          path: ["principalAmount"],
        });
      }
    } else if (entry.principalAmount || entry.interestAmount) {
      context.addIssue({
        code: "custom",
        message: "Principal and interest are only used for loan repayments.",
        path: ["principalAmount"],
      });
    }

    if (
      entry.paymentMethod === "accounts_receivable" &&
      (!["other_revenue", "receivable_invoice"].includes(entry.financialKind) ||
        !entry.stakeholderId ||
        !entry.dueDate)
    ) {
      context.addIssue({
        code: "custom",
        message: "Receivables require revenue, a stakeholder, and a due date.",
        path: ["paymentMethod"],
      });
    }
    if (
      entry.paymentMethod === "accounts_payable" &&
      (![
        "fuel",
        "maintenance",
        "operating_expense",
        "asset_acquisition",
        "payable_bill",
      ].includes(entry.financialKind) ||
        !entry.stakeholderId ||
        !entry.dueDate)
    ) {
      context.addIssue({
        code: "custom",
        message:
          "Payables require an eligible expense or asset, stakeholder, and due date.",
        path: ["paymentMethod"],
      });
    }
    if (
      entry.paymentMethod === "stakeholder_obligation" &&
      (!["stakeholder_obligation", "distribution"].includes(
        entry.financialKind,
      ) ||
        !entry.stakeholderId ||
        !entry.dueDate)
    ) {
      context.addIssue({
        code: "custom",
        message: "Stakeholder obligations require a stakeholder and due date.",
        path: ["paymentMethod"],
      });
    }
  });

export const financialReconciliationSchema = z.object({
  accountCode: z.enum(["1000", "1010", "1020"]),
  asOfDate: z.string().date(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/),
  statementBalance: z
    .string()
    .trim()
    .regex(/^-?\d{1,12}(?:\.\d{1,2})?$/),
  referenceNumber: z.string().trim().max(120),
  notes: z.string().trim().max(1000),
});

export const financialTargetSchema = z.object({
  name: z.string().trim().min(2).max(160),
  metric: z.enum([
    "recognized_revenue",
    "net_profit",
    "cash_inflow",
    "capital_contributions",
  ]),
  targetAmount: z
    .string()
    .trim()
    .regex(/^\d{1,12}(?:\.\d{1,2})?$/),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/),
  periodStart: z.string().date(),
  periodEnd: z.string().date(),
});

export const financialMilestoneSchema = z.object({
  targetId: z.string().uuid(),
  name: z.string().trim().min(2).max(160),
  amount: z
    .string()
    .trim()
    .regex(/^\d{1,12}(?:\.\d{1,2})?$/),
  dueDate: z.string().date().or(z.literal("")),
});
