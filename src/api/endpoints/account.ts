import {
  AccountTenantItemDtoSchema,
  AccountTenantListResponseSchema,
  SessionResponseDtoSchema,
  TenantAuditLogListResponseSchema,
  TenantPortalSummaryDtoSchema,
  type AccountTenantItemDto,
  type AccountTenantListResponse,
  type AuditLogQuery,
  type CreateTenantRequest,
  type SessionResponseDto,
  type TenantAuditLogListResponse,
  type TenantPortalSummaryDto,
} from "@/contracts";
import { apiFetch } from "../client";

/** Account Hub & tenant portal slug resolution (`/api/v1/me`, `/tenants`, `/t/{slug}`). */
export const accountApi = {
  /** GET /api/v1/me — current authenticated universal identity. */
  getMe(signal?: AbortSignal): Promise<SessionResponseDto> {
    return apiFetch("/me", { schema: SessionResponseDtoSchema, signal });
  },

  /** GET /api/v1/tenants — organizations accessible from the caller's universal account. */
  listTenants(signal?: AbortSignal): Promise<AccountTenantListResponse> {
    return apiFetch("/tenants", { schema: AccountTenantListResponseSchema, signal });
  },

  /** POST /api/v1/tenants — create a tenant organization with a user-supplied slug. */
  createTenant(body: CreateTenantRequest): Promise<AccountTenantItemDto> {
    return apiFetch("/tenants", {
      method: "POST",
      body,
      schema: AccountTenantItemDtoSchema,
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
  ): Promise<TenantAuditLogListResponse> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/audit-logs`, {
      query: {
        limit: query.limit,
        action: query.action,
        scopeType: query.scopeType,
      },
      schema: TenantAuditLogListResponseSchema,
      signal,
    });
  },
};
