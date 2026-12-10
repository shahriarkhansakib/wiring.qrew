// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Tenant Settings contract (Issue #74).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { TenantDtoSchema } from "../qrew1/tenancy";
import { CurrencyCodeSchema, MinorAmountSchema } from "./currency";
import { TenantLifecycleStatusSchema } from "./platform-tenants";

export const TENANT_SETTINGS_ERROR_CODES = {
  validationError: "VALIDATION_ERROR",
  tenantNotFound: "TENANT_NOT_FOUND",
  planNotFound: "PLAN_NOT_FOUND",
  domainTaken: "TENANT_DOMAIN_TAKEN",
  invalidJson: "INVALID_JSON",
} as const;

export const TenantSettingsPlanSummaryDtoSchema = z.object({
  name: z.string(),
  currency: CurrencyCodeSchema,
  monthlyPriceMinor: MinorAmountSchema,
  annualPriceMinor: MinorAmountSchema,
  officesLimit: z.number().int().min(1),
  entitlements: z.array(z.string()),
});

export type TenantSettingsPlanSummaryDto = z.infer<typeof TenantSettingsPlanSummaryDtoSchema>;

export const TenantSettingsDtoSchema = TenantDtoSchema.extend({
  lifecycleStatus: TenantLifecycleStatusSchema,
  domain: z.string(),
  ownerName: z.string(),
  ownerEmail: z.string(),
  plan: TenantSettingsPlanSummaryDtoSchema,
});

export type TenantSettingsDto = z.infer<typeof TenantSettingsDtoSchema>;

export const UpdateTenantSettingsRequestSchema = z
  .object({
    name: z.string().trim().min(2, "Company name must be at least 2 characters").max(120).optional(),
    domain: z
      .string()
      .trim()
      .min(3, "Domain must be at least 3 characters")
      .max(253)
      .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, "Enter a valid domain name (e.g. acme.qrew.app)")
      .optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.domain !== undefined, {
    message: "At least one field must be provided",
  });

export type UpdateTenantSettingsRequest = z.infer<typeof UpdateTenantSettingsRequestSchema>;
