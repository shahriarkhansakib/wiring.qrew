"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ArchiveOfficeClientRequest,
  CreateOfficeClientRequest,
  ListOfficeClientsQuery,
  ListOfficeStaffsQuery,
  UpdateOfficeClientRequest,
  UpdateOfficeStaffRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeClients(officeId: string, query: Partial<ListOfficeClientsQuery> = {}) {
  return useQuery({
    queryKey: officeKeys.clients.list(officeId, query),
    queryFn: ({ signal }) => api.office.clients.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateOfficeClient(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateOfficeClientRequest) => api.office.clients.create(officeId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: officeKeys.clients.all(officeId) }),
  });
}

export function useUpdateOfficeClient(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ clientId, body }: { clientId: string; body: UpdateOfficeClientRequest }) =>
      api.office.clients.update(officeId, clientId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: officeKeys.clients.all(officeId) }),
  });
}

export function useArchiveOfficeClient(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ clientId, body }: { clientId: string; body: ArchiveOfficeClientRequest }) =>
      api.office.clients.archive(officeId, clientId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: officeKeys.clients.all(officeId) }),
  });
}

export function useOfficeStaffs(officeId: string, query: Partial<ListOfficeStaffsQuery> = {}) {
  return useQuery({
    queryKey: officeKeys.staffs.list(officeId, query),
    queryFn: ({ signal }) => api.office.staffs.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useUpdateOfficeStaff(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ staffId, body }: { staffId: string; body: UpdateOfficeStaffRequest }) =>
      api.office.staffs.update(officeId, staffId, body),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) }),
        queryClient.invalidateQueries({
          predicate: (q) =>
            Array.isArray(q.queryKey) &&
            q.queryKey[0] === "tenants" &&
            q.queryKey[2] === "offices" &&
            q.queryKey[3] === officeId,
        }),
      ]),
  });
}
