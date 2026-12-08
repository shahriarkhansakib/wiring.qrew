// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Additive extensions for Qrew Account Hub & Monitoring modal (`GET/POST /api/v1/tenants`).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { AuditLogDtoSchema } from "../qrew1/authz";
import { UuidV7Schema } from "../qrew1/common";
import { SlugSchema, TenantWithRoleDtoSchema } from "../qrew1/tenancy";

/**
 * Account Hub tenant item (`GET /api/v1/tenants`, `POST /api/v1/tenants` response).
 * Extends qrew1's `TenantWithRoleDtoSchema` additively with the monitoring summary fields
 * displayed in `AccountHubView` and `MonitoringModalContent`.
 */
export const AccountTenantItemDtoSchema = TenantWithRoleDtoSchema.extend({
  plan: z.string(),
  officeCount: z.number().int().nonnegative(),
  memberCount: z.number().int().nonnegative(),
});

export type AccountTenantItemDto = z.infer<typeof AccountTenantItemDtoSchema>;

/** `GET /api/v1/tenants` — bare array matching qrew1's `listTenantsRoute`. */
export const AccountTenantListResponseSchema = z.array(AccountTenantItemDtoSchema);

export type AccountTenantListResponse = z.infer<typeof AccountTenantListResponseSchema>;

/** `GET /api/v1/tenants/{tenantId}/audit-logs` — bare array matching qrew1's `listTenantAuditLogsRoute`. */
export const TenantAuditLogListResponseSchema = z.array(AuditLogDtoSchema);

export type TenantAuditLogListResponse = z.infer<typeof TenantAuditLogListResponseSchema>;

/** Path params for `/api/v1/tenants/{tenantId}/...`. */
export const AccountTenantParamsSchema = z.object({
  tenantId: UuidV7Schema,
});

/** Path params for `/api/v1/t/{tenantSlug}`. */
export const TenantPortalSlugParamsSchema = z.object({
  tenantSlug: SlugSchema,
});
