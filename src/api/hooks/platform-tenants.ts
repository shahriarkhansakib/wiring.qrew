"use client";

import { useCallback } from "react";
import { useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { PlatformTenantOfficeListResponse } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

/** All tenants for Platform → All Tenants. */
export function useTenants() {
  return useQuery({
    queryKey: queryKeys.platform.tenants.list(),
    queryFn: ({ signal }) => api.platform.tenants.list(signal),
  });
}

/** The offices request of one tenant. */
export interface TenantOfficesState {
  /** Undefined until the first successful response. */
  data: PlatformTenantOfficeListResponse | undefined;
  /** The last failure of this tenant's request (an ApiError from apiFetch), or null. */
  error: Error | null;
  isPending: boolean;
  isFetching: boolean;
  refetch: () => void;
}

export type TenantOfficesResult = Record<string, TenantOfficesState>;

/**
 * Offices of several tenants, one request per tenant (the endpoint is per tenant). Each
 * tenant has its own data, error and Retry, so one failed tenant never marks the others.
 */
export function useTenantOffices(tenantIds: readonly string[]): TenantOfficesResult {
  // A stable `combine` lets TanStack Query reuse the result while the queries are unchanged.
  const combine = useCallback(
    (results: UseQueryResult<PlatformTenantOfficeListResponse>[]) => {
      const byTenant: TenantOfficesResult = {};
      results.forEach((result, index) => {
        byTenant[tenantIds[index]] = {
          data: result.data,
          error: result.error ?? null,
          isPending: result.isPending,
          isFetching: result.isFetching,
          refetch: () => void result.refetch(),
        };
      });
      return byTenant;
    },
    [tenantIds]
  );

  return useQueries({
    queries: tenantIds.map((tenantId) => ({
      queryKey: queryKeys.platform.tenants.offices(tenantId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.platform.tenants.listOffices(tenantId, signal),
    })),
    combine,
  });
}
