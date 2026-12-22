import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AddPlatformEmailSenderRequest,
  AddPlatformTenantDomainRequest,
  TenantBrandUpdate,
} from "@/contracts";
import {
  addPlatformTenantDomain,
  checkPlatformEmailSender,
  checkPlatformTenantDomain,
  configurePlatformEmailSender,
  getPlatformTenantDomains,
  removePlatformTenantDomain,
  setPrimaryPlatformTenantDomain,
  updatePlatformTenantBrand,
} from "../endpoints/platform-domains";
import { queryKeys } from "../query-keys";

export function usePlatformTenantDomains(
  tenantId: string,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: queryKeys.platform.tenants.domains(tenantId),
    queryFn: () => getPlatformTenantDomains(tenantId),
    enabled: Boolean(tenantId) && (options.enabled ?? true),
  });
}

export function useAddPlatformTenantDomain(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AddPlatformTenantDomainRequest) =>
      addPlatformTenantDomain(tenantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.domains(tenantId) });
    },
  });
}

export function useCheckPlatformTenantDomain(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (domainId: string) => checkPlatformTenantDomain(tenantId, domainId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.domains(tenantId) });
    },
  });
}

export function useSetPrimaryPlatformTenantDomain(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (domainId: string) => setPrimaryPlatformTenantDomain(tenantId, domainId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.domains(tenantId) });
    },
  });
}

export function useRemovePlatformTenantDomain(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (domainId: string) => removePlatformTenantDomain(tenantId, domainId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.domains(tenantId) });
    },
  });
}

export function useUpdatePlatformTenantBrand(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TenantBrandUpdate) => updatePlatformTenantBrand(tenantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.domains(tenantId) });
    },
  });
}

export function useConfigurePlatformEmailSender(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AddPlatformEmailSenderRequest) =>
      configurePlatformEmailSender(tenantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.domains(tenantId) });
    },
  });
}

export function useCheckPlatformEmailSender(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => checkPlatformEmailSender(tenantId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.domains(tenantId) });
    },
  });
}
