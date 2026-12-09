"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdateTenantThemePackageRequest } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useTenantThemePackage(tenantId: string) {
  return useQuery({
    queryKey: queryKeys.superAdmin.themePackages.detail(tenantId),
    queryFn: ({ signal }) => api.superAdmin.themePackages.get(tenantId, signal),
    enabled: Boolean(tenantId),
  });
}

export function useUpdateTenantThemePackage(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateTenantThemePackageRequest) =>
      api.superAdmin.themePackages.update(tenantId, body),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.superAdmin.themePackages.detail(tenantId),
      }),
  });
}

export function useResetTenantThemePackage(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.superAdmin.themePackages.reset(tenantId),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.superAdmin.themePackages.detail(tenantId),
      }),
  });
}
