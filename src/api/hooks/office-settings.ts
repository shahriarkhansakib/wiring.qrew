"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdateOfficeCurrencyRequest, UpdateOfficeSettingsRequest } from "@/contracts";
import { api } from "../endpoints";
import { fetchCommerceOfficeSettings } from "../endpoints/office-settings";
import { officeKeys, queryKeys } from "../query-keys";

export function useOfficeSettings(officeId: string) {
  return useQuery({
    queryKey: officeKeys.settings.detail(officeId),
    queryFn: ({ signal }) => api.office.settings.get(officeId, signal),
    enabled: Boolean(officeId),
  });
}

/**
 * Reads the office currency from `/tenants/{tenantId}/offices/{officeId}/commerce/settings`
 * (open to any active office member regardless of Products module state, Qrew#143).
 */
export function useCommerceOfficeSettings(tenantId: string, officeId: string) {
  return useQuery({
    queryKey: officeKeys.settings.commerce(tenantId, officeId),
    queryFn: ({ signal }) => fetchCommerceOfficeSettings(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

export function useUpdateOfficeSettings(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateOfficeSettingsRequest) => api.office.settings.update(officeId, body),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.settings.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.wallets.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.requisitions.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.expenses.all(officeId) }),
      ]),
  });
}

export function usePlatformOfficeCurrency(
  tenantId: string,
  officeId: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.platform.tenants.officeCurrency(tenantId, officeId),
    queryFn: ({ signal }) => api.office.settings.getPlatformCurrency(tenantId, officeId, signal),
    enabled: (options?.enabled ?? true) && Boolean(tenantId && officeId),
  });
}

export function useUpdatePlatformOfficeCurrency(tenantId: string, officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateOfficeCurrencyRequest) =>
      api.office.settings.updatePlatformCurrency(tenantId, officeId, body),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.platform.tenants.officeCurrency(tenantId, officeId),
        }),
        queryClient.invalidateQueries({ queryKey: officeKeys.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) }),
      ]),
  });
}
