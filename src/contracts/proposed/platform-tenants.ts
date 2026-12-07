// @upstream shahriarkhansakib/qrew1#9
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Every schema here extends a copied qrew1 schema additively (new fields only), so a
// qrew1 client that ignores the new fields keeps working. Each one is listed in the
// "Proposed changes to qrew1" table in src/contracts/AGENTS.md with why the UI needs it.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { PlatformTenantSummaryDtoSchema } from "../qrew1/platform";
import { OfficeDtoSchema } from "../qrew1/tenancy";

/**
 * The commercial lifecycle the tenant list shows and filters on. qrew1's `status` only
 * says whether the tenant may sign in (`active` / `suspended`); this says where the
 * customer is in their contract. `status` is `suspended` exactly when this is `suspended`.
 */
export const TenantLifecycleStatusSchema = z.enum([
  "active",
  "trial",
  "expired",
  "pending",
  "suspended",
  "cancelled",
]);

export type TenantLifecycleStatus = z.infer<typeof TenantLifecycleStatusSchema>;

/** One row of `GET /api/v1/platform/tenants`. Proposed: qrew1's summary plus three fields. */
export const PlatformTenantListItemDtoSchema = PlatformTenantSummaryDtoSchema.extend({
  ownerName: z.string(),
  planKey: z.string(),
  lifecycleStatus: TenantLifecycleStatusSchema,
});

export type PlatformTenantListItemDto = z.infer<typeof PlatformTenantListItemDtoSchema>;

/** `GET /api/v1/platform/tenants` — a bare array, like qrew1 (no pagination yet). */
export const PlatformTenantListResponseSchema = z.array(PlatformTenantListItemDtoSchema);

export type PlatformTenantListResponse = z.infer<typeof PlatformTenantListResponseSchema>;

/** Path params of `/api/v1/platform/tenants/{tenantId}/...`. */
export const PlatformTenantParamsSchema = z.object({
  tenantId: UuidV7Schema,
});

/**
 * Operational state of an office as the UI shows it. qrew1's office `status` only has
 * `active` / `archived`; a tenant can also suspend an office. `status` is `archived` exactly
 * when this is `archived`, otherwise `active`.
 */
export const OfficeLifecycleStatusSchema = z.enum(["active", "suspended", "archived"]);

export type OfficeLifecycleStatus = z.infer<typeof OfficeLifecycleStatusSchema>;

/** One row of the proposed `GET /api/v1/platform/tenants/{tenantId}/offices`. */
export const PlatformTenantOfficeDtoSchema = OfficeDtoSchema.extend({
  location: z.string(),
  staffCount: z.number().int().nonnegative(),
  lifecycleStatus: OfficeLifecycleStatusSchema,
});

export type PlatformTenantOfficeDto = z.infer<typeof PlatformTenantOfficeDtoSchema>;

/** Proposed `GET /api/v1/platform/tenants/{tenantId}/offices` — a bare array. */
export const PlatformTenantOfficeListResponseSchema = z.array(PlatformTenantOfficeDtoSchema);

export type PlatformTenantOfficeListResponse = z.infer<
  typeof PlatformTenantOfficeListResponseSchema
>;
