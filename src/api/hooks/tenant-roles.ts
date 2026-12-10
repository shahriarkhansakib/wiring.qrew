"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateTenantRoleRequest, UpdateTenantRoleRequest } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useTenantRoles(tenantId: string) {
  return useQuery({
    queryKey: queryKeys.tenant.roles.list(tenantId),
    queryFn: ({ signal }) => api.tenant.roles.list(tenantId, signal),
    enabled: Boolean(tenantId),
  });
}

export function useCreateTenantRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTenantRoleRequest) => api.tenant.roles.create(tenantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
    },
  });
}

export function useUpdateTenantRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, body }: { roleId: string; body: UpdateTenantRoleRequest }) =>
      api.tenant.roles.update(tenantId, roleId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
    },
  });
}

export function useDeleteTenantRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => api.tenant.roles.delete(tenantId, roleId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
    },
  });
}
