// @upstream shahriarkhansakib/qrew1#10
// PROPOSED ADDITIONS TO qrew1 — qrew1 has no subscription plans API yet, so this whole
// contract is written here first. Listed in the "Proposed changes to qrew1" table in
// src/contracts/AGENTS.md, with the rules of every endpoint under "Subscription plans".
import { z } from "zod";
import {
  PaginationQuerySchema,
  UuidV7Schema,
  createPaginatedResponseSchema,
} from "../qrew1/common";
import { CurrencyCodeSchema, MinorAmountSchema } from "./currency";
import { PlatformTenantListItemDtoSchema } from "./platform-tenants";

/** Error codes the plans endpoints answer with (besides qrew1's VALIDATION_ERROR, FORBIDDEN, ...). */
export const SUBSCRIPTION_PLAN_ERROR_CODES = {
  /** 404: no plan has this id. */
  notFound: "PLAN_NOT_FOUND",
  /** 409: another plan already uses this name or key (case-insensitive). */
  nameTaken: "PLAN_NAME_TAKEN",
  /** 400: a built-in plan's name or key cannot change. */
  builtInImmutable: "PLAN_BUILT_IN_IMMUTABLE",
  /** 409: a built-in plan cannot be deleted. */
  builtIn: "PLAN_BUILT_IN",
  /** 409: tenants use this plan and no `reassignTo` was given. */
  inUse: "PLAN_IN_USE",
} as const;

export const PLAN_TEXT_LIMITS = {
  name: 80,
  key: 80,
  tagline: 160,
  badge: 40,
  auditRetention: 40,
  supportSla: 40,
  entitlementName: 80,
  entitlements: 50,
} as const;

export const PLAN_QUOTA_MAX = 1_000_000;

const QuotaSchema = z.int().min(1).max(PLAN_QUOTA_MAX);

export const PlanQuotasSchema = z.object({
  offices: QuotaSchema,
  staff: QuotaSchema,
  clients: QuotaSchema,
  storageGB: QuotaSchema,
  invoicesPerMonth: QuotaSchema,
});

export type PlanQuotas = z.infer<typeof PlanQuotasSchema>;

export const PlanEntitlementSchema = z.object({
  name: z.string().trim().min(1).max(PLAN_TEXT_LIMITS.entitlementName),
  included: z.boolean(),
});

export type PlanEntitlementDto = z.infer<typeof PlanEntitlementSchema>;

/** `#RRGGBB`. The response always upper-cases it. */
export const PlanAccentColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Expected a #RRGGBB colour");

/** One subscription plan as every plans endpoint returns it. */
export const SubscriptionPlanDtoSchema = z.object({
  id: UuidV7Schema,
  key: z.string(),
  name: z.string(),
  tagline: z.string(),
  badge: z.string(),
  /** Null: the card uses the theme's default colour. */
  accentColor: PlanAccentColorSchema.nullable(),
  /** ISO 4217 code; both prices are in its minor units. */
  currency: CurrencyCodeSchema,
  /** Price per month when billed monthly, in minor units. */
  monthlyPriceMinor: MinorAmountSchema,
  /** Price per month when billed annually (the customer pays 12× this once a year), in minor units. */
  annualPriceMinor: MinorAmountSchema,
  /** At most one plan is popular ("Best Choice" spotlight). */
  isPopular: z.boolean(),
  /** False for the built-in set (Starter, Standard, Professional, Enterprise). */
  isCustom: z.boolean(),
  auditRetention: z.string(),
  supportSla: z.string(),
  quotas: PlanQuotasSchema,
  entitlements: z.array(PlanEntitlementSchema),
  /** How many tenants are on this plan now. */
  tenantCount: z.int().min(0),
});

export type SubscriptionPlanDto = z.infer<typeof SubscriptionPlanDtoSchema>;

function noDuplicateEntitlements(
  entitlements: PlanEntitlementDto[] | undefined,
  ctx: z.RefinementCtx
): void {
  if (!entitlements) return;
  const seen = new Set<string>();
  entitlements.forEach((entitlement, index) => {
    const name = entitlement.name.toLowerCase();
    if (seen.has(name)) {
      ctx.addIssue({
        code: "custom",
        path: ["entitlements", index, "name"],
        message: "This feature is already in the list",
      });
    }
    seen.add(name);
  });
}

const planWriteFields = {
  name: z.string().trim().min(1).max(PLAN_TEXT_LIMITS.name),
  /** Defaults to the name on create. Unique like the name. */
  key: z.string().trim().min(1).max(PLAN_TEXT_LIMITS.key),
  tagline: z.string().trim().max(PLAN_TEXT_LIMITS.tagline),
  badge: z.string().trim().max(PLAN_TEXT_LIMITS.badge),
  /** Null (or omitted on create) means the theme default. */
  accentColor: PlanAccentColorSchema.nullable(),
  currency: CurrencyCodeSchema,
  monthlyPriceMinor: MinorAmountSchema,
  annualPriceMinor: MinorAmountSchema,
  isPopular: z.boolean(),
  auditRetention: z.string().trim().max(PLAN_TEXT_LIMITS.auditRetention),
  supportSla: z.string().trim().max(PLAN_TEXT_LIMITS.supportSla),
  /** Missing quotas take the defaults on create and keep their value on update. */
  quotas: PlanQuotasSchema.partial().strict(),
  /** Replaces the whole list. */
  entitlements: z.array(PlanEntitlementSchema).max(PLAN_TEXT_LIMITS.entitlements),
};

/**
 * `POST /api/v1/platform/subscription-plans`. `name`, `currency` and both prices are
 * required; unknown fields are rejected. Created plans are always custom (`isCustom: true`).
 */
export const CreateSubscriptionPlanRequestSchema = z
  .object({
    name: planWriteFields.name,
    key: planWriteFields.key.optional(),
    tagline: planWriteFields.tagline.optional(),
    badge: planWriteFields.badge.optional(),
    accentColor: planWriteFields.accentColor.optional(),
    currency: planWriteFields.currency,
    monthlyPriceMinor: planWriteFields.monthlyPriceMinor,
    annualPriceMinor: planWriteFields.annualPriceMinor,
    isPopular: planWriteFields.isPopular.optional(),
    auditRetention: planWriteFields.auditRetention.optional(),
    supportSla: planWriteFields.supportSla.optional(),
    quotas: planWriteFields.quotas.optional(),
    entitlements: planWriteFields.entitlements.optional(),
  })
  .strict()
  .superRefine((body, ctx) => noDuplicateEntitlements(body.entitlements, ctx));

export type CreateSubscriptionPlanRequest = z.infer<typeof CreateSubscriptionPlanRequestSchema>;

/**
 * `PATCH /api/v1/platform/subscription-plans/{planId}`. Every field optional, at least one
 * required. A built-in plan answers 400 PLAN_BUILT_IN_IMMUTABLE when `name` or `key` is sent.
 */
export const UpdateSubscriptionPlanRequestSchema = z
  .object(planWriteFields)
  .partial()
  .strict()
  .superRefine((body, ctx) => {
    if (Object.keys(body).length === 0) {
      ctx.addIssue({ code: "custom", path: [], message: "Send at least one field to change" });
    }
    noDuplicateEntitlements(body.entitlements, ctx);
  });

export type UpdateSubscriptionPlanRequest = z.infer<typeof UpdateSubscriptionPlanRequestSchema>;

/** Path params of `/api/v1/platform/subscription-plans/{planId}...`. */
export const SubscriptionPlanParamsSchema = z.object({
  planId: UuidV7Schema,
});

/** `GET /api/v1/platform/subscription-plans` query: qrew1 pagination. */
export const SubscriptionPlanListQuerySchema = PaginationQuerySchema;

/** What a caller sends (both optional; defaults page 1, pageSize 25). */
export interface SubscriptionPlanListQuery {
  page?: number;
  pageSize?: number;
}

/** `GET /api/v1/platform/subscription-plans` and `POST .../reset`: `{ items, meta }`. */
export const SubscriptionPlanListResponseSchema =
  createPaginatedResponseSchema(SubscriptionPlanDtoSchema);

export type SubscriptionPlanListResponse = z.infer<typeof SubscriptionPlanListResponseSchema>;

/** `DELETE /api/v1/platform/subscription-plans/{planId}` query. */
export const DeleteSubscriptionPlanQuerySchema = z.object({
  /** Where this plan's tenants move. Required when tenants use the plan. */
  reassignTo: UuidV7Schema.optional(),
});

/** `GET /api/v1/platform/subscription-plans/{planId}/tenants`: the tenants on one plan. */
export const SubscriptionPlanTenantListResponseSchema = createPaginatedResponseSchema(
  PlatformTenantListItemDtoSchema
);

export type SubscriptionPlanTenantListResponse = z.infer<
  typeof SubscriptionPlanTenantListResponseSchema
>;
