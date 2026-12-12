"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AddTenantMemberRequest,
  CreateTenantOfficeRequest,
  UpdateTenantMemberRequest,
  UpdateTenantOfficeRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

function invalidateTenantCrossQueries(
  qc: ReturnType<typeof useQueryClient>,
  tenantId: string
): void {
  void qc.invalidateQueries({ queryKey: queryKeys.tenant.all(tenantId) });
  void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.all });
  void qc.invalidateQueries({ queryKey: queryKeys.account.tenants.all });
  void qc.invalidateQueries({ queryKey: queryKeys.landing.all });
}

export function useTenantOverview(tenantId: string) {
  return useQuery({
    queryKey: queryKeys.tenant.overview.detail(tenantId),
    queryFn: ({ signal }) => api.tenant.workspace.getOverview(tenantId, signal),
    enabled: Boolean(tenantId),
  });
}

export function useTenantWorkspaceOffices(tenantId: string) {
  return useQuery({
    queryKey: queryKeys.tenant.offices.list(tenantId),
    queryFn: ({ signal }) => api.tenant.workspace.listOffices(tenantId, signal),
    enabled: Boolean(tenantId),
  });
}

export function useCreateTenantWorkspaceOffice(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTenantOfficeRequest) =>
      api.tenant.workspace.createOffice(tenantId, body),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}

export function useUpdateTenantWorkspaceOffice(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ officeId, body }: { officeId: string; body: UpdateTenantOfficeRequest }) =>
      api.tenant.workspace.updateOffice(tenantId, officeId, body),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}

export function useDeleteTenantWorkspaceOffice(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (officeId: string) => api.tenant.workspace.deleteOffice(tenantId, officeId),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}

export function useTenantMembers(tenantId: string) {
  return useQuery({
    queryKey: queryKeys.tenant.members.list(tenantId),
    queryFn: ({ signal }) => api.tenant.workspace.listMembers(tenantId, signal),
    enabled: Boolean(tenantId),
  });
}

export function useAddTenantMember(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AddTenantMemberRequest) => api.tenant.workspace.addMember(tenantId, body),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}

export function useUpdateTenantMemberRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, body }: { userId: string; body: UpdateTenantMemberRequest }) =>
      api.tenant.workspace.updateMemberRole(tenantId, userId, body),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}

export function useRemoveTenantMember(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.tenant.workspace.removeMember(tenantId, userId),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}
