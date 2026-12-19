import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  UpdatePlatformOfficeModulesRequest,
  UpdatePlatformTenantModulesRequest,
} from "@/contracts";
import { platformModulesApi } from "../endpoints/platform-modules";
import { officeKeys, queryKeys } from "../query-keys";

export function usePlatformTenantModules(
  tenantId: string,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: queryKeys.platform.tenants.modules(tenantId),
    queryFn: ({ signal }) => platformModulesApi.getTenantModules(tenantId, signal),
    enabled: Boolean(tenantId) && (options.enabled ?? true),
  });
}

export function useUpdatePlatformTenantModules(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdatePlatformTenantModulesRequest) =>
      platformModulesApi.updateTenantModules(tenantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.modules(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.all });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function usePlatformOfficeModules(
  tenantId: string,
  officeId: string,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: queryKeys.platform.tenants.officeModules(tenantId, officeId),
    queryFn: ({ signal }) => platformModulesApi.getOfficeModules(tenantId, officeId, signal),
    enabled: Boolean(tenantId) && Boolean(officeId) && (options.enabled ?? true),
  });
}

export function useUpdatePlatformOfficeModules(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdatePlatformOfficeModulesRequest) =>
      platformModulesApi.updateOfficeModules(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: queryKeys.platform.tenants.officeModules(tenantId, officeId),
      });
      void qc.invalidateQueries({ queryKey: officeKeys.modules.all(tenantId, officeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}
