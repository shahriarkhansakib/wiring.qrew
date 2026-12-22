"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AddTenantMemberToOfficeRequest,
  AssignOfficeOwnerRequest,
  CreateInvitationRequest,
  CreateOfficeRequest,
  TransferOfficeOwnershipRequest,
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

/** Ownership and office membership change what the signed-in person can open. */
function invalidateOfficeAccess(
  qc: ReturnType<typeof useQueryClient>,
  tenantId: string
): Promise<void> {
  invalidateTenantCrossQueries(qc, tenantId);
  return qc.invalidateQueries({ queryKey: queryKeys.account.access() });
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

export function useAssignOfficeOwner(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AssignOfficeOwnerRequest) =>
      api.tenant.workspace.assignOfficeOwner(tenantId, officeId, body),
    onSuccess: () => invalidateOfficeAccess(qc, tenantId),
  });
}

export function useTransferOfficeOwnership(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TransferOfficeOwnershipRequest) =>
      api.tenant.workspace.transferOfficeOwnership(tenantId, officeId, body),
    onSuccess: () => invalidateOfficeAccess(qc, tenantId),
  });
}

export function useAssignableOfficeRoles(tenantId: string, officeId: string) {
  return useQuery({
    queryKey: queryKeys.tenant.offices.assignableRoles(tenantId, officeId),
    queryFn: ({ signal }) =>
      api.tenant.workspace.listAssignableOfficeRoles(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

export function useAddTenantMemberToOffice(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AddTenantMemberToOfficeRequest) =>
      api.tenant.workspace.addMemberToOffice(tenantId, officeId, body),
    onSuccess: () => invalidateOfficeAccess(qc, tenantId),
  });
}
