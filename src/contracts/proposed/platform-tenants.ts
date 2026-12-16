// @upstream shahriarkhansakib/Qrew#9
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Read endpoints (GET /platform/tenants, GET /platform/tenants/{tenantId}/offices) were
// adopted in Qrew#71 and now live in src/contracts/qrew1/platform.ts; write endpoints below
// remain proposed for mock mode.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { TenantLifecycleStatusSchema } from "../qrew1/platform";

/** Path params of `/api/v1/platform/tenants/{tenantId}/...`. */
export const PlatformTenantParamsSchema = z.object({
  tenantId: UuidV7Schema,
});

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
