"use client";

import { useCallback } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import type {
  ArchivePlatformTenantRequest,
  CreatePlatformTenantOfficeRequest,
  CreatePlatformTenantRequest,
  PaginatedPlatformTenantOfficesResponse,
  PaginationQuery,
  UpdatePlatformTenantRequest,
  UpdatePlatformTenantStatusRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

/** Platform → overview summary (`GET /api/v1/platform/summary`). */
export function usePlatformSummary(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.platform.summary(),
    queryFn: ({ signal }) => api.platform.tenants.summary(signal),
    enabled: options?.enabled ?? true,
  });
}

/** All tenants for Platform → All Tenants. */
export function useTenants(query: Partial<PaginationQuery> = {}) {
  return useQuery({
    queryKey: queryKeys.platform.tenants.list(query),
    queryFn: ({ signal }) => api.platform.tenants.list(query, signal),
  });
}

/** The offices request of one tenant. */
export interface TenantOfficesState {
  /** Undefined until the first successful response. */
  data: PaginatedPlatformTenantOfficesResponse | undefined;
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
export function useTenantOffices(
  tenantIds: readonly string[],
  query: Partial<PaginationQuery> = {}
): TenantOfficesResult {
  // A stable `combine` lets TanStack Query reuse the result while the queries are unchanged.
  const combine = useCallback(
    (results: UseQueryResult<PaginatedPlatformTenantOfficesResponse>[]) => {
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
      queryKey: queryKeys.platform.tenants.offices(tenantId, query),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.platform.tenants.listOffices(tenantId, query, signal),
    })),
    combine,
  });
}

export function useCreateTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePlatformTenantRequest) => api.platform.tenants.create(body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenants.all }),
  });
}

export function useUpdateTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, body }: { tenantId: string; body: UpdatePlatformTenantRequest }) =>
      api.platform.tenants.update(tenantId, body),
    onSettled: (_data, _error, { tenantId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenants.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tenant.all(tenantId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.account.tenants.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.landing.all }),
      ]),
  });
}

export function useArchiveTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, body }: { tenantId: string; body: ArchivePlatformTenantRequest }) =>
      api.platform.tenants.archive(tenantId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenants.all }),
  });
}

export function useUpdatePlatformTenantStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      tenantId,
      body,
    }: {
      tenantId: string;
      body: UpdatePlatformTenantStatusRequest;
    }) => api.platform.tenants.updateStatus(tenantId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenants.all }),
  });
}

export function useDeleteTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tenantId: string) => api.platform.tenants.delete(tenantId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenants.all }),
  });
}

export function useCreateTenantOffice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      tenantId,
      body,
    }: {
      tenantId: string;
      body: CreatePlatformTenantOfficeRequest;
    }) => api.platform.tenants.createOffice(tenantId, body),
    onSettled: (_data, _error, { tenantId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenants.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenants.offices(tenantId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tenant.all(tenantId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.account.tenants.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.landing.all }),
      ]),
  });
}
