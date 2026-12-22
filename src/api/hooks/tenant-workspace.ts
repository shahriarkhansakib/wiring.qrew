"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateInvitationRequest,
  CreateOfficeRequest,
  UpdateMemberStatusRequest,
  UpdateOfficeRequest,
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
  void qc.invalidateQueries({ queryKey: ["offices"] });
}

export function useTenantSummary(tenantId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.tenant.summary(tenantId),
    queryFn: ({ signal }) => api.tenant.workspace.getSummary(tenantId, signal),
    enabled: Boolean(tenantId) && (options?.enabled ?? true),
  });
}

export function useTenantWorkspaceOffices(tenantId: string) {
  return useQuery({
    queryKey: queryKeys.tenant.offices.list(tenantId),
    queryFn: ({ signal }) => api.tenant.workspace.listOffices(tenantId, signal),
    enabled: Boolean(tenantId),
  });
}

/** The offices the signed-in session can enter. Members without `office:list` use this one. */
export function useMyOffices(tenantId: string, options?: { refetchOnMount?: "always" }) {
  return useQuery({
    queryKey: queryKeys.tenant.offices.mine(tenantId),
    queryFn: ({ signal }) => api.tenant.workspace.listMyOffices(tenantId, signal),
    enabled: Boolean(tenantId),
    ...options,
  });
}

export function useCreateTenantWorkspaceOffice(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateOfficeRequest) => api.tenant.workspace.createOffice(tenantId, body),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}

export function useUpdateTenantWorkspaceOffice(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ officeId, body }: { officeId: string; body: UpdateOfficeRequest }) =>
      api.tenant.workspace.updateOffice(tenantId, officeId, body),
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

export function useTenantInvitations(tenantId: string) {
  return useQuery({
    queryKey: queryKeys.tenant.invitations.list(tenantId),
    queryFn: ({ signal }) => api.tenant.workspace.listInvitations(tenantId, signal),
    enabled: Boolean(tenantId),
  });
}

export function useInviteTenantMember(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateInvitationRequest) =>
      api.tenant.workspace.createInvitation(tenantId, body),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}

export function useRevokeTenantInvitation(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) =>
      api.tenant.workspace.revokeInvitation(tenantId, invitationId),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}

export function useUpdateTenantMemberStatus(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      membershipId,
      body,
    }: {
      membershipId: string;
      body: UpdateMemberStatusRequest;
    }) => api.tenant.workspace.updateMemberStatus(tenantId, membershipId, body),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}

export function useRemoveTenantMember(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (membershipId: string) => api.tenant.workspace.removeMember(tenantId, membershipId),
    onSuccess: () => {
      invalidateTenantCrossQueries(qc, tenantId);
    },
  });
}
