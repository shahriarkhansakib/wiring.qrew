// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office Financials contracts: Requisitions (with strict
// state machine & atomic disbursement), Expenses, Wallets, and Wallet Ledger Transactions.
// Currency: office currency comes from GET /api/v1/offices/{officeId}/settings and is stamped
// by the server on every new requisition, expense, wallet, and ledger transaction (never sent
// by clients). Currency is locked once money records exist (409 OFFICE_CURRENCY_LOCKED); the
// backend still asserts currency equality on disbursement and expense creation (422).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import {
  PaginationQuerySchema,
  UuidV7Schema,
  createPaginatedResponseSchema,
} from "../qrew1/common";
import { CurrencyCodeSchema } from "./currency";
import {
  IsoDateTimeSchema,
  OfficeConfiguredFieldsSchema,
  OfficeRecordLifecycleStatusSchema,
  OfficeRouteParamsSchema,
  PositiveMinorAmountSchema,
  SignedMinorAmountSchema,
  WalletStaffStatusSchema,
} from "./office-common";

// ---------------------------------------------------------------------------
// Requisitions
// ---------------------------------------------------------------------------

export const RequisitionStatusSchema = z.enum(["pending", "approved", "disbursed", "rejected"]);

export type RequisitionStatus = z.infer<typeof RequisitionStatusSchema>;

export const RequisitionActionSchema = z.enum(["approve", "reject", "disburse"]);

export type RequisitionAction = z.infer<typeof RequisitionActionSchema>;

/**
 * Allowed requisition state transitions:
 * - `pending`  -> `approved` | `rejected`
 * - `approved` -> `disbursed` | `rejected`
 * - `disbursed` & `rejected` are terminal (any further transition -> 409 REQUISITION_INVALID_TRANSITION)
 */
export const ALLOWED_REQUISITION_TRANSITIONS: Readonly<
  Record<RequisitionStatus, readonly RequisitionStatus[]>
> = Object.freeze({
  pending: ["approved", "rejected"],
  approved: ["disbursed", "rejected"],
  disbursed: [],
  rejected: [],
});

export function resolveRequisitionActionTarget(action: RequisitionAction): RequisitionStatus {
  switch (action) {
    case "approve":
      return "approved";
    case "reject":
      return "rejected";
    case "disburse":
      return "disbursed";
  }
}

export function isValidRequisitionTransition(
  from: RequisitionStatus,
  to: RequisitionStatus
): boolean {
  return ALLOWED_REQUISITION_TRANSITIONS[from].includes(to);
}

export const OfficeRequisitionDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  requisitionNo: z.string().trim().min(1).max(64),
  requestedByUserId: UuidV7Schema,
  requestedByName: z.string().trim().min(1).max(160),
  fileId: UuidV7Schema.nullable(),
  fileLabel: z.string().trim().min(1).max(200).nullable(),
  purpose: z.string().trim().min(1).max(400),
  currency: CurrencyCodeSchema,
  amountMinor: PositiveMinorAmountSchema,
  status: RequisitionStatusSchema,
  decidedBy: UuidV7Schema.nullable(),
  decidedByName: z.string().trim().min(1).max(160).nullable(),
  decidedAt: IsoDateTimeSchema.nullable(),
  rejectionReason: z.string().trim().min(1).max(240).nullable(),
  fields: OfficeConfiguredFieldsSchema,
  requestedAt: IsoDateTimeSchema,
  disbursedAt: IsoDateTimeSchema.nullable(),
  updatedAt: IsoDateTimeSchema,
});

export type OfficeRequisitionDto = z.infer<typeof OfficeRequisitionDtoSchema>;

export const OfficeRequisitionRouteParamsSchema = OfficeRouteParamsSchema.extend({
  requisitionId: UuidV7Schema,
}).strict();

export type OfficeRequisitionRouteParams = z.infer<typeof OfficeRequisitionRouteParamsSchema>;

export const ListOfficeRequisitionsQuerySchema = PaginationQuerySchema.extend({
  status: RequisitionStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();

export type ListOfficeRequisitionsQuery = z.infer<typeof ListOfficeRequisitionsQuerySchema>;

export const PaginatedOfficeRequisitionsResponseSchema = createPaginatedResponseSchema(
  OfficeRequisitionDtoSchema
);

export type PaginatedOfficeRequisitionsResponse = z.infer<
  typeof PaginatedOfficeRequisitionsResponseSchema
>;

/**
 * `POST /api/v1/offices/{officeId}/requisitions`.
 * Omits `currency`: the server stamps the office currency from office settings (`.strict()` rejects client-supplied `currency` with 422).
 */
export const CreateOfficeRequisitionRequestSchema = z
  .object({
    fileId: UuidV7Schema.nullable().optional(),
    purpose: z.string().trim().min(1).max(400),
    amountMinor: PositiveMinorAmountSchema,
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();

export type CreateOfficeRequisitionRequest = z.infer<typeof CreateOfficeRequisitionRequestSchema>;

/** Inline amount edit (`PATCH /api/v1/offices/{officeId}/requisitions/{requisitionId}/amount`). */
export const UpdateOfficeRequisitionAmountRequestSchema = z
  .object({
    amountMinor: PositiveMinorAmountSchema,
  })
  .strict();

export type UpdateOfficeRequisitionAmountRequest = z.infer<
  typeof UpdateOfficeRequisitionAmountRequestSchema
>;

/**
 * `POST /api/v1/offices/{officeId}/requisitions/{requisitionId}/transition`.
 * Invalid transitions answer 409 `REQUISITION_INVALID_TRANSITION`.
 * Self-approval (`requestedByUserId === actorUserId` on `approve`) answers 403 `FORBIDDEN`.
 * Transitioning with `action: "reject"` requires a non-empty `rejectionReason` (422 `VALIDATION_ERROR`).
 */
export const TransitionOfficeRequisitionRequestSchema = z
  .object({
    action: RequisitionActionSchema,
    rejectionReason: z.string().trim().max(240).optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.action === "reject" && (!body.rejectionReason || body.rejectionReason.trim().length === 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["rejectionReason"],
        message: "rejectionReason is required when rejecting a requisition",
      });
    }
  });

export type TransitionOfficeRequisitionRequest = z.infer<
  typeof TransitionOfficeRequisitionRequestSchema
>;

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

export const OfficeExpenseDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  recordNo: z.string().trim().min(1).max(64),
  spentByUserId: UuidV7Schema,
  spentByName: z.string().trim().min(1).max(160),
  fileId: UuidV7Schema.nullable(),
  fileLabel: z.string().trim().min(1).max(200).nullable(),
  currency: CurrencyCodeSchema,
  amountMinor: PositiveMinorAmountSchema,
  description: z.string().trim().max(500),
  lifecycleStatus: OfficeRecordLifecycleStatusSchema,
  fields: OfficeConfiguredFieldsSchema,
  spentAt: IsoDateTimeSchema,
  createdAt: IsoDateTimeSchema,
});

export type OfficeExpenseDto = z.infer<typeof OfficeExpenseDtoSchema>;

export const OfficeExpenseRouteParamsSchema = OfficeRouteParamsSchema.extend({
  expenseId: UuidV7Schema,
}).strict();

export type OfficeExpenseRouteParams = z.infer<typeof OfficeExpenseRouteParamsSchema>;

export const ListOfficeExpensesQuerySchema = PaginationQuerySchema.extend({
  lifecycleStatus: OfficeRecordLifecycleStatusSchema.optional(),
  fileId: UuidV7Schema.optional(),
  spentByUserId: UuidV7Schema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();

export type ListOfficeExpensesQuery = z.infer<typeof ListOfficeExpensesQuerySchema>;

export const PaginatedOfficeExpensesResponseSchema = createPaginatedResponseSchema(
  OfficeExpenseDtoSchema
);

export type PaginatedOfficeExpensesResponse = z.infer<typeof PaginatedOfficeExpensesResponseSchema>;

/**
 * `POST /api/v1/offices/{officeId}/expenses`.
 * Omits `currency`: the server stamps the office currency from office settings (`.strict()` rejects client-supplied `currency` with 422).
 */
export const CreateOfficeExpenseRequestSchema = z
  .object({
    fileId: UuidV7Schema.nullable().optional(),
    amountMinor: PositiveMinorAmountSchema,
    description: z.string().trim().min(1).max(500),
    spentAt: IsoDateTimeSchema.optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();

export type CreateOfficeExpenseRequest = z.infer<typeof CreateOfficeExpenseRequestSchema>;

export const ArchiveOfficeExpenseRequestSchema = z
  .object({
    archived: z.boolean(),
  })
  .strict();

export type ArchiveOfficeExpenseRequest = z.infer<typeof ArchiveOfficeExpenseRequestSchema>;

// ---------------------------------------------------------------------------
// Wallets & Ledger Transactions
// ---------------------------------------------------------------------------

export const WalletTransactionTypeSchema = z.enum(["credit", "debit"]);

export type WalletTransactionType = z.infer<typeof WalletTransactionTypeSchema>;

export const OfficeWalletDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  userId: UuidV7Schema,
  staffName: z.string().trim().min(1).max(160),
  staffEmail: z.string().trim().email(),
  officeRole: z.string().trim().min(1).max(120),
  staffStatus: WalletStaffStatusSchema,
  currency: CurrencyCodeSchema,
  balanceMinor: SignedMinorAmountSchema,
  updatedAt: IsoDateTimeSchema,
});

export type OfficeWalletDto = z.infer<typeof OfficeWalletDtoSchema>;

export const OfficeWalletTransactionDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  walletId: UuidV7Schema,
  userId: UuidV7Schema,
  type: WalletTransactionTypeSchema,
  currency: CurrencyCodeSchema,
  /** Always a positive magnitude (> 0); the sign comes from `type` (`credit` adds, `debit` subtracts). */
  amountMinor: PositiveMinorAmountSchema,
  balanceAfterMinor: SignedMinorAmountSchema,
  description: z.string().trim().min(1).max(500),
  referenceType: z.enum(["requisition", "expense", "expense_reversal", "manual_adjustment"]),
  referenceId: UuidV7Schema,
  occurredAt: IsoDateTimeSchema,
});

export type OfficeWalletTransactionDto = z.infer<typeof OfficeWalletTransactionDtoSchema>;

export const ListOfficeWalletsQuerySchema = PaginationQuerySchema.extend({
  staffStatus: WalletStaffStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();

export type ListOfficeWalletsQuery = z.infer<typeof ListOfficeWalletsQuerySchema>;

export const PaginatedOfficeWalletsResponseSchema = createPaginatedResponseSchema(
  OfficeWalletDtoSchema
);

export type PaginatedOfficeWalletsResponse = z.infer<typeof PaginatedOfficeWalletsResponseSchema>;

export const OfficeWalletRouteParamsSchema = OfficeRouteParamsSchema.extend({
  walletId: UuidV7Schema,
}).strict();

export type OfficeWalletRouteParams = z.infer<typeof OfficeWalletRouteParamsSchema>;

export const ListOfficeWalletTransactionsQuerySchema = PaginationQuerySchema.extend({
  type: WalletTransactionTypeSchema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();

export type ListOfficeWalletTransactionsQuery = z.infer<
  typeof ListOfficeWalletTransactionsQuerySchema
>;

export const PaginatedOfficeWalletTransactionsResponseSchema = createPaginatedResponseSchema(
  OfficeWalletTransactionDtoSchema
);

export type PaginatedOfficeWalletTransactionsResponse = z.infer<
  typeof PaginatedOfficeWalletTransactionsResponseSchema
>;

/**
 * Single deterministic response for `POST /api/v1/offices/{officeId}/requisitions/{requisitionId}/transition`.
 * `ledgerTransaction` is non-null iff `requisition.status === "disbursed"`, and `null` for `approved` / `rejected`.
 */
export const TransitionRequisitionResponseSchema = z
  .object({
    requisition: OfficeRequisitionDtoSchema,
    ledgerTransaction: OfficeWalletTransactionDtoSchema.nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.requisition.status === "disbursed" && val.ledgerTransaction === null) {
      ctx.addIssue({
        code: "custom",
        path: ["ledgerTransaction"],
        message: "ledgerTransaction must be non-null when requisition status is disbursed.",
      });
    }
    if (val.requisition.status !== "disbursed" && val.ledgerTransaction !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["ledgerTransaction"],
        message: "ledgerTransaction must be null unless requisition status is disbursed.",
      });
    }
  });

export type TransitionRequisitionResponse = z.infer<typeof TransitionRequisitionResponseSchema>;
