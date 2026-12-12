// @upstream shahriarkhansakib/Qrew#9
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

/** One row of `GET /api/v1/platform/tenants`. Proposed: qrew1's summary plus four optional fields (hidden in http mode until Qrew#9 lands). */
export const PlatformTenantListItemDtoSchema = PlatformTenantSummaryDtoSchema.extend({
  ownerName: z.string().optional(),
  ownerEmail: z.string().optional(),
  planKey: z.string().optional(),
  lifecycleStatus: TenantLifecycleStatusSchema.optional(),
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

export const TenantSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase alphanumeric with hyphens");

/** `POST /api/v1/platform/tenants` */
export const CreatePlatformTenantRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    slug: TenantSlugSchema.optional(),
    ownerName: z.string().trim().min(1).max(160).optional(),
    ownerEmail: z.string().trim().email().optional(),
    planKey: z.string().trim().min(1).max(64).optional(),
    lifecycleStatus: TenantLifecycleStatusSchema.optional(),
  })
  .strict();

export type CreatePlatformTenantRequest = z.infer<typeof CreatePlatformTenantRequestSchema>;

/** `PATCH /api/v1/platform/tenants/{tenantId}` */
export const UpdatePlatformTenantRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    slug: TenantSlugSchema.optional(),
    ownerName: z.string().trim().min(1).max(160).optional(),
    ownerEmail: z.string().trim().email().optional(),
    planKey: z.string().trim().min(1).max(64).optional(),
    lifecycleStatus: TenantLifecycleStatusSchema.optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (
      body.name === undefined &&
      body.slug === undefined &&
      body.ownerName === undefined &&
      body.ownerEmail === undefined &&
      body.planKey === undefined &&
      body.lifecycleStatus === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one field to update",
      });
    }
  });

export type UpdatePlatformTenantRequest = z.infer<typeof UpdatePlatformTenantRequestSchema>;

/** `POST /api/v1/platform/tenants/{tenantId}/archive` */
export const ArchivePlatformTenantRequestSchema = z
  .object({
    archived: z.boolean(),
  })
  .strict();

export type ArchivePlatformTenantRequest = z.infer<typeof ArchivePlatformTenantRequestSchema>;

/** `DELETE /api/v1/platform/tenants/{tenantId}` */
export const DeletePlatformTenantResponseSchema = z.object({
  deleted: z.literal(true),
  id: UuidV7Schema,
});

export type DeletePlatformTenantResponse = z.infer<typeof DeletePlatformTenantResponseSchema>;

/** `POST /api/v1/platform/tenants/{tenantId}/offices` */
export const CreatePlatformTenantOfficeRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    slug: TenantSlugSchema.optional(),
    location: z.string().trim().max(200).optional(),
  })
  .strict();

export type CreatePlatformTenantOfficeRequest = z.infer<
  typeof CreatePlatformTenantOfficeRequestSchema
>;
