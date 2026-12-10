"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdateTenantSettingsRequest } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useTenantSettings(tenantId: string) {
  return useQuery({
    queryKey: queryKeys.tenant.settings.detail(tenantId),
    queryFn: ({ signal }) => api.tenant.settings.get(tenantId, signal),
    enabled: Boolean(tenantId),
  });
}

export function useUpdateTenantSettings(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateTenantSettingsRequest) => api.tenant.settings.update(tenantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.settings.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.all });
      void qc.invalidateQueries({ queryKey: queryKeys.account.tenants.all });
      void qc.invalidateQueries({ queryKey: queryKeys.landing.all });
    },
  });
}
