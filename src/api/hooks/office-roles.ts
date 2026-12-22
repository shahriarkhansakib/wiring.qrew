"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AssignCustomRoleRequest,
  AssignOfficeMemberRequest,
  CreateOfficeCustomRoleRequest,
  UpdateCustomRoleRequest,
  UpdateOfficeAssignmentRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys, queryKeys } from "../query-keys";

export function useOfficeRoles(tenantId: string, officeId: string) {
  return useQuery({
    queryKey: officeKeys.roles.list(officeId),
    queryFn: ({ signal }) => api.office.roles.list(tenantId, officeId, signal),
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
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateOfficeCustomRoleRequest) =>
      api.office.roles.create(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
      void qc.invalidateQueries({
        queryKey: queryKeys.tenant.offices.assignableRoles(tenantId, officeId),
      });
    },
  });
}

export function useUpdateOfficeRole(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, body }: { roleId: string; body: UpdateCustomRoleRequest }) =>
      api.office.roles.update(tenantId, officeId, roleId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.roles.all(tenantId) });
      void qc.invalidateQueries({
        queryKey: queryKeys.tenant.offices.assignableRoles(tenantId, officeId),
      });
      void qc.invalidateQueries({ queryKey: queryKeys.account.access() });
    },
  });
}

export function useDeleteOfficeRole(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => api.office.roles.delete(tenantId, officeId, roleId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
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
