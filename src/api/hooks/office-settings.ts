"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdateOfficeSettingsRequest } from "@/contracts";
import { API_MODE } from "../config";
import { api } from "../endpoints";
import { fetchCommerceOfficeSettings } from "../endpoints/office-settings";
import { officeKeys } from "../query-keys";

export function useOfficeSettings(officeId: string) {
  return useQuery({
    queryKey: officeKeys.settings.detail(officeId),
    queryFn: ({ signal }) => api.office.settings.get(officeId, signal),
    enabled: Boolean(officeId),
  });
}

/**
 * Reads the office currency for commerce screens. In `http` mode it calls Qrew's
 * `/tenants/{tenantId}/offices/{officeId}/commerce/settings` endpoint; in `mock`/`hybrid`
 * it reads `/offices/{officeId}/settings`.
 */
export function useCommerceOfficeSettings(tenantId: string, officeId: string) {
  const isHttp = API_MODE === "http";
  return useQuery({
    queryKey: isHttp
      ? officeKeys.settings.commerce(tenantId, officeId)
      : officeKeys.settings.detail(officeId),
    queryFn: ({ signal }) => fetchCommerceOfficeSettings(tenantId, officeId, signal, API_MODE),
    enabled: isHttp ? Boolean(tenantId && officeId) : Boolean(officeId),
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
