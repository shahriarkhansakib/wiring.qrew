import { z } from "zod";
import {
  AccessSnapshotDtoSchema,
  AuditLogDtoSchema,
  SessionResponseDtoSchema,
  TenantPortalSummaryDtoSchema,
  TenantWithRoleDtoSchema,
  type AccessSnapshotDto,
  type AuditLogDto,
  type AuditLogQuery,
  type CreateTenantRequest,
  type SessionResponseDto,
  type TenantPortalSummaryDto,
  type TenantWithRoleDto,
} from "@/contracts";
import { apiFetch } from "../client";

const TenantWithRoleListSchema = z.array(TenantWithRoleDtoSchema);
const TenantAuditLogListSchema = z.array(AuditLogDtoSchema);

/** Account Hub & tenant portal slug resolution (`/api/v1/me`, `/tenants`, `/t/{slug}`). */
export const accountApi = {
  /** GET /api/v1/me — current authenticated universal identity. */
  getMe(signal?: AbortSignal): Promise<SessionResponseDto> {
    return apiFetch("/me", { schema: SessionResponseDtoSchema, signal });
  },

  /** GET /api/v1/me/access — flattened authorization grants and entitlements for the session. */
  getAccessSnapshot(signal?: AbortSignal): Promise<AccessSnapshotDto> {
    return apiFetch("/me/access", { schema: AccessSnapshotDtoSchema, signal });
  },

  /** GET /api/v1/tenants — organizations accessible from the caller's universal account. */
  listTenants(signal?: AbortSignal): Promise<TenantWithRoleDto[]> {
    return apiFetch("/tenants", { schema: TenantWithRoleListSchema, signal });
  },

  /** POST /api/v1/tenants — create a tenant organization with a user-supplied slug. */
  createTenant(body: CreateTenantRequest): Promise<TenantWithRoleDto> {
    return apiFetch("/tenants", {
      method: "POST",
      body,
      schema: TenantWithRoleDtoSchema,
    });
  },

  /** GET /api/v1/t/{tenantSlug} — resolve tenant portal summary by slug. */
  getPortalSummary(tenantSlug: string, signal?: AbortSignal): Promise<TenantPortalSummaryDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}`, {
      schema: TenantPortalSummaryDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/audit-logs — recent audit events for a tenant. */
  listTenantAuditLogs(
    tenantId: string,
    query: Partial<AuditLogQuery> = {},
    signal?: AbortSignal,
  ): Promise<AuditLogDto[]> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/audit-logs`, {
      query: {
        limit: query.limit,
        action: query.action,
        scopeType: query.scopeType,
      },
      schema: TenantAuditLogListSchema,
      signal,
    });
  },
};
