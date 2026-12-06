"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import type { PlatformTenantOfficeDto } from "@/contracts";
import { api } from "../endpoints";
import type { ApiError } from "../errors";
import { queryKeys } from "../query-keys";

/** All tenants for Platform → All Tenants. */
export function useTenants() {
  return useQuery({
    queryKey: queryKeys.platform.tenants.list(),
    queryFn: ({ signal }) => api.platform.tenants.list(signal),
  });
}

export interface TenantOfficesResult {
  /** Offices per tenant id; a tenant is missing until its request succeeds. */
  byTenant: Record<string, PlatformTenantOfficeDto[]>;
  isPending: boolean;
  /** The first failed request, if any. */
  error: ApiError | null;
  refetch: () => void;
}

/** Offices of several tenants, one request per tenant (the endpoint is per tenant). */
export function useTenantOffices(tenantIds: readonly string[]): TenantOfficesResult {
  return useQueries({
    queries: tenantIds.map((tenantId) => ({
      queryKey: queryKeys.platform.tenants.offices(tenantId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.platform.tenants.listOffices(tenantId, signal),
    })),
    combine: (results) => {
      const byTenant: Record<string, PlatformTenantOfficeDto[]> = {};
      results.forEach((result, index) => {
        if (result.data) byTenant[tenantIds[index]] = result.data;
      });
      return {
        byTenant,
        isPending: results.some((result) => result.isPending),
        error: (results.find((result) => result.error)?.error as ApiError | undefined) ?? null,
        refetch: () => {
          results.forEach((result) => {
            if (result.error) void result.refetch();
          });
        },
      };
    },
  });
}
