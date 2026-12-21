// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — dynamic Office configured-fields contract & validator
// (driven by src/lib/office-sections-config.ts), followed by shared error codes,
// permission keys, route params, and monetary primitives. Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { MAX_MINOR_AMOUNT } from "./currency";

// ---------------------------------------------------------------------------
// 1. Dynamic Configured Fields (driven by OfficePageConfig.fields)
// ---------------------------------------------------------------------------

/** Field types supported by `OfficeFieldConfig` in `src/lib/office-sections-config.ts`. */
export const OfficeConfiguredFieldTypeSchema = z.enum([
  "text",
  "number",
  "email",
  "tel",
  "url",
  "date",
  "textarea",
  "select",
  "checkbox",
]);

export type OfficeConfiguredFieldType = z.infer<typeof OfficeConfiguredFieldTypeSchema>;

export interface OfficeConfiguredFieldRule {
  key: string;
  label: string;
  type: OfficeConfiguredFieldType;
  required: boolean;
  options?: readonly string[];
}

/** Allowed scalar values for dynamic fields configured in `office-sections-config.ts`. */
export const OfficeConfiguredFieldValueSchema = z.union([
  z.string(),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);

export type OfficeConfiguredFieldValue = z.infer<typeof OfficeConfiguredFieldValueSchema>;

export const OfficeConfiguredFieldKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "Expected alphanumeric/underscore field key");

/**
 * Dynamic key-value map driven by `OfficePageConfig.fields` in `src/lib/office-sections-config.ts`.
 * Records for Clients, Staffs, Files, and Financials carry a fixed core plus this `fields` map;
 * no hard-coded office-specific columns (such as `category` or `contactPerson`) live here.
 */
export const OfficeConfiguredFieldsSchema = z.record(
  OfficeConfiguredFieldKeySchema,
  OfficeConfiguredFieldValueSchema
);

export type OfficeConfiguredFields = z.infer<typeof OfficeConfiguredFieldsSchema>;

function isEmptyConfiguredValue(value: OfficeConfiguredFieldValue | undefined): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim().length === 0;
  return false;
}

function buildSingleFieldSchema(rule: OfficeConfiguredFieldRule): z.ZodType<OfficeConfiguredFieldValue> {
  let base: z.ZodType<OfficeConfiguredFieldValue>;

  switch (rule.type) {
    case "number":
      base = z.number().finite({ message: `${rule.label} must be a finite number` });
      break;
    case "checkbox":
      base = z.boolean({ message: `${rule.label} must be a boolean` });
      break;
    case "email":
      base = z
        .string({ message: `${rule.label} must be a string` })
        .trim()
        .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
          message: `${rule.label} must be a valid email address`,
        });
      break;
    case "url":
      base = z
        .string({ message: `${rule.label} must be a string` })
        .trim()
        .refine((v) => v === "" || /^https?:\/\/.+/.test(v), {
          message: `${rule.label} must be a valid http(s) URL`,
        });
      break;
    case "select": {
      const allowed = rule.options ?? [];
      base = z
        .string({ message: `${rule.label} must be a string` })
        .trim()
        .refine((v) => v === "" || allowed.length === 0 || allowed.includes(v), {
          message: `${rule.label} must be one of the configured options`,
        });
      break;
    }
    case "text":
    case "textarea":
    case "tel":
    case "date":
    default:
      base = z.string({ message: `${rule.label} must be a string` });
      break;
  }

  return rule.required ? base : base.nullable();
}

/**
 * Builds a strict Zod object schema from an office page's configured `OfficeFieldConfig[]`.
 * Unknown field keys are rejected, and non-partial parses enforce `required` fields.
 */
export function buildConfiguredFieldsSchema(
  fieldConfigs: readonly OfficeConfiguredFieldRule[],
  options: { partial?: boolean } = {}
) {
  const partial = options.partial ?? false;
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const rule of fieldConfigs) {
    const fieldSchema = buildSingleFieldSchema(rule);
    if (partial || !rule.required) {
      shape[rule.key] = fieldSchema.optional();
    } else if (rule.type === "number" || rule.type === "checkbox") {
      shape[rule.key] = fieldSchema;
    } else {
      shape[rule.key] = fieldSchema.refine((v) => !isEmptyConfiguredValue(v), {
        message: `${rule.label} is required`,
      });
    }
  }

  return z.object(shape).strict();
}

export interface ConfiguredFieldsValidationResult {
  valid: boolean;
  data?: OfficeConfiguredFields;
  details: Array<{ field: string; message: string }>;
}

/**
 * Validates submitted `fields` against the office page's configured `OfficeFieldConfig[]`,
 * returning structured `422 VALIDATION_ERROR` details (`field: "fields.<key>"`).
 */
export function validateOfficeConfiguredFields(
  fields: unknown,
  fieldConfigs: readonly OfficeConfiguredFieldRule[],
  options: { partial?: boolean } = {}
): ConfiguredFieldsValidationResult {
  if (typeof fields !== "object" || fields === null || Array.isArray(fields)) {
    return {
      valid: false,
      details: [{ field: "fields", message: "Expected an object of configured fields" }],
    };
  }

  const schema = buildConfiguredFieldsSchema(fieldConfigs, options);
  const parsed = schema.safeParse(fields);
  if (parsed.success) {
    return { valid: true, data: parsed.data as OfficeConfiguredFields, details: [] };
  }

  const details = parsed.error.issues.map((issue) => {
    if (issue.code === "unrecognized_keys" && issue.keys.length > 0) {
      return {
        field: `fields.${issue.keys[0]}`,
        message: `Unknown configured field "${issue.keys[0]}"`,
      };
    }
    const key = issue.path[0] ? String(issue.path[0]) : "";
    return {
      field: key ? `fields.${key}` : "fields",
      message: issue.message,
    };
  });

  return { valid: false, details };
}

// ---------------------------------------------------------------------------
// 2. Shared Error Codes, Permission Keys, Route Params & Monetary Primitives
// ---------------------------------------------------------------------------

/** Error codes returned by Office workspace endpoints (alongside qrew1's VALIDATION_ERROR, FORBIDDEN, ...). */
export const OFFICE_ERROR_CODES = {
  /** 404: office does not exist in caller scope. */
  officeNotFound: "OFFICE_NOT_FOUND",
  /** 404: file does not exist in this office. */
  fileNotFound: "OFFICE_FILE_NOT_FOUND",
  /** 404: client does not exist in this office. */
  clientNotFound: "OFFICE_CLIENT_NOT_FOUND",
  /** 404: staff assignment does not exist in this office. */
  staffNotFound: "OFFICE_STAFF_NOT_FOUND",
  /** 404: requisition does not exist in this office. */
  requisitionNotFound: "OFFICE_REQUISITION_NOT_FOUND",
  /** 404: expense does not exist in this office. */
  expenseNotFound: "OFFICE_EXPENSE_NOT_FOUND",
  /** 404: wallet does not exist for this staff member in this office. */
  walletNotFound: "OFFICE_WALLET_NOT_FOUND",
  /** 404: e-commerce product does not exist in this office. */
  productNotFound: "OFFICE_PRODUCT_NOT_FOUND",
  /** 404: e-commerce order does not exist in this office. */
  orderNotFound: "OFFICE_ORDER_NOT_FOUND",
  /** 404: e-commerce customer does not exist in this office. */
  customerNotFound: "OFFICE_CUSTOMER_NOT_FOUND",
  /** 404: e-commerce supplier does not exist in this office. */
  supplierNotFound: "OFFICE_SUPPLIER_NOT_FOUND",
  /** 404: e-commerce review does not exist in this office. */
  reviewNotFound: "OFFICE_REVIEW_NOT_FOUND",
  /** 404: presigned media object does not exist in this office. */
  mediaNotFound: "OFFICE_MEDIA_NOT_FOUND",
  /** 404: invoice template does not exist in this office. */
  invoiceTemplateNotFound: "OFFICE_INVOICE_TEMPLATE_NOT_FOUND",
  /** 409: invoice template is referenced by an issued invoice and cannot be deleted. */
  invoiceTemplateInUse: "OFFICE_INVOICE_TEMPLATE_IN_USE",
  /** 409: an office must keep a default template when active templates exist. */
  invoiceTemplateDefaultRequired: "OFFICE_INVOICE_TEMPLATE_DEFAULT_REQUIRED",
  /** 409: archived records are read-only until unarchived. */
  recordArchived: "OFFICE_RECORD_ARCHIVED",
  /** 409: duplicate SKU inside the office. */
  productSkuConflict: "OFFICE_PRODUCT_SKU_CONFLICT",
  /** 409: duplicate active customer email inside the office. */
  customerEmailConflict: "OFFICE_CUSTOMER_EMAIL_CONFLICT",
  /** 409: duplicate active supplier name or email inside the office. */
  supplierConflict: "OFFICE_SUPPLIER_CONFLICT",
  /** 409: stock operation exceeds available units. */
  insufficientStock: "OFFICE_INSUFFICIENT_STOCK",
  /** 409: invalid e-commerce order status transition. */
  orderInvalidTransition: "OFFICE_ORDER_INVALID_TRANSITION",
  /** 409: invalid requisition lifecycle transition (e.g. disbursed -> approve). */
  requisitionInvalidTransition: "REQUISITION_INVALID_TRANSITION",
  /** 409/422: file workflow stage transition is invalid for the current workflow. */
  fileStageInvalid: "OFFICE_FILE_STAGE_INVALID",
  /** 409: office currency is locked once money records exist (wallets, requisitions, expenses, or ledger transactions). */
  currencyLocked: "OFFICE_CURRENCY_LOCKED",
  /** 409: office configuration version mismatch (optimistic concurrency). */
  configConflict: "OFFICE_CONFIG_CONFLICT",
  /** 409: publishing renamed fields requires explicit confirmation to clear stored record values. */
  configRenameConfirmationRequired: "OFFICE_CONFIG_RENAME_CONFIRMATION_REQUIRED",
  /** 409: built-in system fields cannot be removed from an office page configuration. */
  configSystemFieldLocked: "OFFICE_CONFIG_SYSTEM_FIELD_LOCKED",
  /** 422: request validation failed (one details[] entry per field). */
  validationError: "VALIDATION_ERROR",
} as const;

export type OfficeErrorCode = (typeof OFFICE_ERROR_CODES)[keyof typeof OFFICE_ERROR_CODES];

/** Permission keys enforced by Office workspace endpoints. */
export const OFFICE_PERMISSION_KEYS = {
  filesRead: "office.ops.file.read",
  filesCreate: "office.ops.file.create",
  filesManage: "office.ops.file.update",
  filesArchive: "office.ops.file.archive",
  filesStageAdvance: "office.ops.file.advance_stage",
  expensesRead: "office.expense.read",
  expensesCreate: "office.expense.create",
  expensesVoid: "office.expense.void",
  expenseCategoriesRead: "office.expense_category.read",
  expenseCategoriesManage: "office.expense_category.manage",
  requisitionsRead: "office.requisition.read",
  requisitionsCreate: "office.requisition.create",
  requisitionsApprove: "office.requisition.approve",
  requisitionsReject: "office.requisition.reject",
  requisitionsDisburse: "office.requisition.disburse",
  walletsRead: "office.wallet.read",
  walletsCreate: "office.wallet.create",
  walletsSettle: "office.wallet.settle",
  walletsAdjust: "office.wallet.adjust",
  clientsRead: "office.client.read",
  clientsCreate: "office.client.create",
  clientsManage: "office.client.update",
  clientsArchive: "office.client.archive",
  staffsRead: "office.member.read",
  staffsManage: "office.member.update",
  settingsRead: "office.settings.read",
  settingsManage: "office.settings.update",
  invoiceTemplatesRead: "office.finance.invoice_template.read",
  invoiceTemplatesCreate: "office.finance.invoice_template.create",
  invoiceTemplatesManage: "office.finance.invoice_template.update",
  invoiceTemplatesDelete: "office.finance.invoice_template.delete",
  ecommerceProductsRead: "office.commerce.product.read",
  ecommerceProductsCreate: "office.commerce.product.create",
  ecommerceProductsManage: "office.commerce.product.update",
  ecommerceProductsArchive: "office.commerce.product.archive",
  ecommerceInventoryRead: "office.commerce.stock.read",
  ecommerceInventoryMovementsRead: "office.commerce.stock.read_movements",
  ecommerceInventoryAdjust: "office.commerce.stock.adjust",
  ecommerceOrdersRead: "office.commerce.order.read",
  ecommerceOrdersCreate: "office.commerce.order.create",
  ecommerceOrdersManage: "office.commerce.order.update",
  ecommerceOrdersCancel: "office.commerce.order.cancel",
  ecommerceCustomersRead: "office.client.read",
  ecommerceCustomersCreate: "office.client.create",
  ecommerceCustomersManage: "office.client.update",
  ecommerceCustomersArchive: "office.client.archive",
  ecommerceSuppliersRead: "office.commerce.supplier.read",
  ecommerceSuppliersCreate: "office.commerce.supplier.create",
  ecommerceSuppliersManage: "office.commerce.supplier.update",
  ecommerceSuppliersArchive: "office.commerce.supplier.archive",
  ecommerceReviewsManage: "office.commerce.review.moderate",
} as const;

export type OfficePermissionKey = (typeof OFFICE_PERMISSION_KEYS)[keyof typeof OFFICE_PERMISSION_KEYS];

/** Route parameters for every `/api/v1/offices/{officeId}/...` endpoint. */
export const OfficeRouteParamsSchema = z
  .object({
    officeId: UuidV7Schema,
  })
  .strict();

export type OfficeRouteParams = z.infer<typeof OfficeRouteParamsSchema>;

/** Soft-archive lifecycle state shared across Office files, clients, and expenses. */
export const OfficeRecordLifecycleStatusSchema = z.enum(["active", "archived"]);

export type OfficeRecordLifecycleStatus = z.infer<typeof OfficeRecordLifecycleStatusSchema>;

/** Staff availability status shared across Office Staffs and Staff Wallets. */
export const WalletStaffStatusSchema = z.enum(["active", "on_leave"]);

export type WalletStaffStatus = z.infer<typeof WalletStaffStatusSchema>;

/** Strictly positive monetary amount in integer minor units (e.g. cents, poisha); rejects 0, negatives, floats. */
export const PositiveMinorAmountSchema = z.int().min(1).max(MAX_MINOR_AMOUNT);

/** Signed monetary balance/delta in integer minor units (wallets can go negative when expenses exceed disbursements). */
export const SignedMinorAmountSchema = z.int().min(-MAX_MINOR_AMOUNT).max(MAX_MINOR_AMOUNT);

/** Strict ISO 8601 timestamp string with UTC (`Z`) or explicit offset. */
export const IsoDateTimeSchema = z.iso.datetime({ offset: true });
