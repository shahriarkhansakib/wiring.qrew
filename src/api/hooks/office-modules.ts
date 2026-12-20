"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { OfficeModuleKey, UpdateOfficeConfigSettingsRequest } from "@/contracts";
import { api } from "../endpoints";
import { officeKeys, queryKeys } from "../query-keys";

export function useOfficeModules(tenantId: string, officeId: string) {
  return useQuery({
    queryKey: officeKeys.modules.all(tenantId, officeId),
    queryFn: ({ signal }) => api.office.modules.listOfficeModules(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

export function useEnableOfficeModule(tenantId: string, officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (moduleKey: OfficeModuleKey) =>
      api.office.modules.enableOfficeModule(tenantId, officeId, moduleKey),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.modules.all(tenantId, officeId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.account.access() }),
      ]),
  });
}

export function useDisableOfficeModule(tenantId: string, officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (moduleKey: OfficeModuleKey) =>
      api.office.modules.disableOfficeModule(tenantId, officeId, moduleKey),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.modules.all(tenantId, officeId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.account.access() }),
      ]),
  });
}

export function useOfficeConfigSettings(tenantId: string, officeId: string) {
  return useQuery({
    queryKey: officeKeys.modules.configSettings(tenantId, officeId),
    queryFn: ({ signal }) => api.office.modules.getConfigSettings(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

export function useUpdateOfficeConfigSettings(tenantId: string, officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateOfficeConfigSettingsRequest) =>
      api.office.modules.updateConfigSettings(tenantId, officeId, body),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: officeKeys.modules.configSettings(tenantId, officeId),
        }),
        queryClient.invalidateQueries({ queryKey: officeKeys.modules.all(tenantId, officeId) }),
      ]),
  });
}
