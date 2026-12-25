"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AssignCustomRoleRequest,
  AssignOfficeMemberRequest,
  CreateOfficeCustomRoleRequest,
  CreateOfficeInvitationRequest,
  UpdateCustomRoleRequest,
  UpdateOfficeAssignmentRequest,
} from "@/contracts";
import { officeSetupApi } from "../endpoints/office-setup";
import { setupQueryKey, useSetupScope } from "../setup-scope";
import { api } from "../endpoints";
import { officeKeys, queryKeys } from "../query-keys";

export function useOfficeRoles(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  return useQuery({
    queryKey: setupQueryKey(scope, officeKeys.roles.list(officeId)),
    queryFn: ({ signal }) => officeSetupApi[scope].roles.list(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

export function useOfficeMembers(tenantId: string, officeId: string) {
  return useQuery({
    queryKey: officeKeys.roles.members(officeId),
    queryFn: ({ signal }) => api.office.roles.listMembers(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

export function useCreateOfficeRole(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateOfficeCustomRoleRequest) =>
      officeSetupApi[scope].roles.create(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupQueryKey(scope, officeKeys.roles.all(officeId)) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
      void qc.invalidateQueries({
        queryKey: queryKeys.tenant.offices.assignableRoles(tenantId, officeId),
      });
    },
  });
}

export function useUpdateOfficeRole(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, body }: { roleId: string; body: UpdateCustomRoleRequest }) =>
      officeSetupApi[scope].roles.update(tenantId, officeId, roleId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupQueryKey(scope, officeKeys.roles.all(officeId)) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
      void qc.invalidateQueries({
        queryKey: queryKeys.tenant.offices.assignableRoles(tenantId, officeId),
      });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useDeleteOfficeRole(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => officeSetupApi[scope].roles.delete(tenantId, officeId, roleId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupQueryKey(scope, officeKeys.roles.all(officeId)) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
      void qc.invalidateQueries({
        queryKey: queryKeys.tenant.offices.assignableRoles(tenantId, officeId),
      });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useAssignOfficeMember(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AssignOfficeMemberRequest) =>
      api.office.roles.assignMember(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useUpdateOfficeAssignment(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      assignmentId,
      body,
    }: {
      assignmentId: string;
      body: UpdateOfficeAssignmentRequest;
    }) => api.office.roles.updateAssignment(tenantId, officeId, assignmentId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useAttachOfficeCustomRole(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      assignmentId,
      body,
    }: {
      assignmentId: string;
      body: AssignCustomRoleRequest;
    }) => api.office.roles.attachCustomRole(tenantId, officeId, assignmentId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useDetachOfficeCustomRole(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ assignmentId, roleId }: { assignmentId: string; roleId: string }) =>
      api.office.roles.detachCustomRole(tenantId, officeId, assignmentId, roleId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useOfficeInvitations(
  tenantId: string,
  officeId: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: officeKeys.roles.invitations(officeId),
    queryFn: ({ signal }) => api.office.roles.listInvitations(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useCreateOfficeInvitation(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateOfficeInvitationRequest) =>
      api.office.roles.createInvitation(tenantId, officeId, body),
    // Also after a failure: after a `502` the invitation can still be pending and needs revoking.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.invitations.all(tenantId) });
    },
  });
}

export function useRevokeOfficeInvitation(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) =>
      api.office.roles.revokeInvitation(tenantId, officeId, invitationId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.invitations.all(tenantId) });
    },
  });
}
