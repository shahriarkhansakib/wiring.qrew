// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Path param and audit-log list helpers for Account Hub (`GET /api/v1/tenants/{tenantId}/audit-logs`).
// `GET/POST /api/v1/tenants` uses `TenantWithRoleDtoSchema` from `qrew1/tenancy.ts` directly.
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { AuditLogDtoSchema } from "../qrew1/authz";
import { UuidV7Schema } from "../qrew1/common";
import { SlugSchema } from "../qrew1/tenancy";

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
