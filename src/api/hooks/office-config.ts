"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ClearRenamedOfficeFieldsRequest,
  PublishOfficeConfigRequest,
  ResetOfficeConfigRequest,
  SaveOfficeConfigDraftRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeConfig(officeId: string) {
  return useQuery({
    queryKey: officeKeys.config.detail(officeId),
    queryFn: ({ signal }) => api.office.config.get(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useOfficeConfigWorkspace(officeId: string) {
  return useQuery({
    queryKey: officeKeys.config.workspace(officeId),
    queryFn: ({ signal }) => api.office.config.workspace(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useOfficeConfigPreview(officeId: string, enabled = true) {
  return useQuery({
    queryKey: officeKeys.config.preview(officeId),
    queryFn: ({ signal }) => api.office.config.preview(officeId, signal),
    enabled: Boolean(officeId) && enabled,
  });
}

export function useSaveOfficeConfigDraft(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SaveOfficeConfigDraftRequest) =>
      api.office.config.saveDraft(officeId, body),
    onSuccess: (workspace) => {
      queryClient.setQueryData(officeKeys.config.workspace(officeId), workspace);
      void queryClient.invalidateQueries({ queryKey: officeKeys.config.preview(officeId) });
    },
  });
}

export function usePublishOfficeConfig(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PublishOfficeConfigRequest) =>
      api.office.config.publish(officeId, body),
    onSuccess: ({ workspace }) => {
      queryClient.setQueryData(officeKeys.config.workspace(officeId), workspace);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.config.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.settings.all(officeId) }),
        queryClient.invalidateQueries({
          predicate: (q) =>
            Array.isArray(q.queryKey) &&
            q.queryKey[0] === "tenants" &&
            q.queryKey[2] === "offices" &&
            q.queryKey[3] === officeId,
        }),
        queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.clients.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) }),
      ]);
    },
  });
}

export function useResetOfficeConfig(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ResetOfficeConfigRequest) =>
      api.office.config.reset(officeId, body),
    onSuccess: (workspace) => {
      queryClient.setQueryData(officeKeys.config.workspace(officeId), workspace);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.config.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.settings.all(officeId) }),
        queryClient.invalidateQueries({
          predicate: (q) =>
            Array.isArray(q.queryKey) &&
            q.queryKey[0] === "tenants" &&
            q.queryKey[2] === "offices" &&
            q.queryKey[3] === officeId,
        }),
      ]);
    },
  });
}

export function useClearRenamedOfficeFields(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ClearRenamedOfficeFieldsRequest) =>
      api.office.config.clearRenamedFields(officeId, body),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.config.detail(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.clients.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) }),
      ]),
  });
}
