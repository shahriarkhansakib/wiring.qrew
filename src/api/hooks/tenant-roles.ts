"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AssignCustomRoleRequest,
  CreateCustomRoleRequest,
  UpdateCustomRoleRequest,
  UpdateMemberRoleRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useTenantRoles(tenantId: string, officeId?: string) {
  return useQuery({
    queryKey: officeId
      ? ([...queryKeys.tenant.roles.list(tenantId), officeId] as const)
      : queryKeys.tenant.roles.list(tenantId),
    queryFn: ({ signal }) => api.tenant.roles.list(tenantId, officeId, signal),
    enabled: Boolean(tenantId),
  });
}

export function useCreateTenantRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateCustomRoleRequest) => api.tenant.roles.create(tenantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.members.all(tenantId) });
    },
  });
}

export function useUpdateTenantRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, body }: { roleId: string; body: UpdateCustomRoleRequest }) =>
      api.tenant.roles.update(tenantId, roleId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.members.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useDeleteTenantRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => api.tenant.roles.delete(tenantId, roleId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.members.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useUpdateTenantMembershipRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      membershipId,
      body,
    }: {
      membershipId: string;
      body: UpdateMemberRoleRequest;
    }) => api.tenant.roles.updateMemberRole(tenantId, membershipId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.members.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useAttachTenantMemberCustomRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      membershipId,
      body,
    }: {
      membershipId: string;
      body: AssignCustomRoleRequest;
    }) => api.tenant.roles.attachMemberCustomRole(tenantId, membershipId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.members.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useDetachTenantMemberCustomRole(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ membershipId, roleId }: { membershipId: string; roleId: string }) =>
      api.tenant.roles.detachMemberCustomRole(tenantId, membershipId, roleId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.members.all(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}
