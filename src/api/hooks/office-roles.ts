"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AssignOfficeRoleMemberRequest,
  CreateOfficeRoleRequest,
  UpdateOfficeRoleMemberRequest,
  UpdateOfficeRoleRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeRoles(officeId: string) {
  return useQuery({
    queryKey: officeKeys.roles.list(officeId),
    queryFn: ({ signal }) => api.office.roles.list(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateOfficeRole(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateOfficeRoleRequest) => api.office.roles.create(officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
    },
  });
}

export function useUpdateOfficeRole(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ roleId, body }: { roleId: string; body: UpdateOfficeRoleRequest }) =>
      api.office.roles.update(officeId, roleId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
    },
  });
}

export function useDuplicateOfficeRole(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => api.office.roles.duplicate(officeId, roleId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
    },
  });
}

export function useResetOfficeRole(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => api.office.roles.reset(officeId, roleId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
    },
  });
}

export function useDeleteOfficeRole(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => api.office.roles.delete(officeId, roleId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
    },
  });
}

export function useAssignOfficeRoleMember(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AssignOfficeRoleMemberRequest) =>
      api.office.roles.assignMember(officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) });
    },
  });
}

export function useUpdateOfficeRoleMember(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, body }: { userId: string; body: UpdateOfficeRoleMemberRequest }) =>
      api.office.roles.updateMemberRole(officeId, userId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) });
    },
  });
}

export function useRemoveOfficeRoleMember(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.office.roles.removeMember(officeId, userId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.roles.all(officeId) });
      void qc.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) });
    },
  });
}
