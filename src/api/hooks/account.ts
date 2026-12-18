"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuditLogQuery, CreateTenantRequest } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";
import { ACCESS_SNAPSHOT_QUERY_OPTIONS } from "./access-snapshot-options";

/** Current authenticated universal user for Account Hub (`GET /api/v1/me`). */
export function useMe(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.account.me(),
    queryFn: ({ signal }) => api.account.getMe(signal),
    enabled: options?.enabled ?? true,
  });
}

/** Flattened authorization grants and tenant entitlements for the current session (`GET /api/v1/me/access`). */
export function useAccessSnapshot(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.account.access(),
    queryFn: ({ signal }) => api.account.getAccessSnapshot(signal),
    enabled: options?.enabled ?? true,
    ...ACCESS_SNAPSHOT_QUERY_OPTIONS,
  });
}

/** Organizations accessible from the signed-in universal account (`GET /api/v1/tenants`). */
export function useAccountTenants(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.account.tenants.list(),
    queryFn: ({ signal }) => api.account.listTenants(signal),
    enabled: options?.enabled ?? true,
  });
}

/** Provisions a new tenant from Account Hub (`POST /api/v1/tenants`). */
export function useCreateAccountTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTenantRequest) => api.account.createTenant(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.tenants.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenants.all });
    },
  });
}

/** Resolves `/t/[slug]` against `GET /api/v1/t/{tenantSlug}`. */
export function useTenantPortalSummary(
  tenantSlug: string,
  options?: { enabled?: boolean },
) {
  const normalized = tenantSlug.trim().toLowerCase();
  return useQuery({
    queryKey: queryKeys.account.portal(normalized),
    queryFn: ({ signal }) => api.account.getPortalSummary(normalized, signal),
    enabled: normalized.length > 0 && (options?.enabled ?? true),
  });
}

/** Recent audit events for a tenant's Monitoring modal (`GET /api/v1/tenants/{tenantId}/audit-logs`). */
export function useTenantAuditLogs(
  tenantId: string,
  query: Partial<AuditLogQuery> = {},
) {
  return useQuery({
    queryKey: queryKeys.account.tenants.auditLogs(tenantId, query),
    queryFn: ({ signal }) => api.account.listTenantAuditLogs(tenantId, query, signal),
    enabled: Boolean(tenantId),
  });
}
