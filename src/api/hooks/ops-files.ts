"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateFileRequest,
  CreateFileStageRequest,
  ListFilesQuery,
  MoveFileStageRequest,
  ReorderFileStagesRequest,
  ReplaceFileStageTransitionsRequest,
  SetStageRequiredFieldsRequest,
  UpdateFileRequest,
  UpdateFileStageRequest,
} from "@/contracts";
import { officeSetupApi } from "../endpoints/office-setup";
import { setupQueryKey, useSetupScope } from "../setup-scope";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useOpsFiles(
  tenantId: string,
  officeId: string,
  query: Partial<ListFilesQuery> = {},
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.opsFiles.list(tenantId, officeId, query),
    queryFn: ({ signal }) => api.opsFiles.listFiles(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useOpsFile(
  tenantId: string,
  officeId: string,
  fileId: string | null,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.opsFiles.detail(tenantId, officeId, fileId ?? ""),
    queryFn: ({ signal }) => api.opsFiles.getFile(tenantId, officeId, fileId!, signal),
    enabled: Boolean(tenantId && officeId && fileId) && (options?.enabled ?? true),
  });
}

export function useOpsFileHistory(
  tenantId: string,
  officeId: string,
  fileId: string | null,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.opsFiles.history(tenantId, officeId, fileId ?? ""),
    queryFn: ({ signal }) => api.opsFiles.listFileHistory(tenantId, officeId, fileId!, signal),
    enabled: Boolean(tenantId && officeId && fileId) && (options?.enabled ?? true),
  });
}

export function useOpsFileWorkflow(
  tenantId: string,
  officeId: string,
  options?: { enabled?: boolean }
) {
  const scope = useSetupScope();
  return useQuery({
    queryKey: setupQueryKey(scope, queryKeys.opsFiles.workflow(tenantId, officeId)),
    queryFn: ({ signal }) => officeSetupApi[scope].fileWorkflow.getWorkflow(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useCreateOpsFile(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateFileRequest) => api.opsFiles.createFile(tenantId, officeId, body),
    onSuccess: (created) => {
      qc.setQueryData(queryKeys.opsFiles.detail(tenantId, officeId, created.id), created);
      void qc.invalidateQueries({ queryKey: queryKeys.opsFiles.all(tenantId, officeId) });
    },
  });
}

export function useUpdateOpsFile(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ fileId, body }: { fileId: string; body: UpdateFileRequest }) =>
      api.opsFiles.updateFile(tenantId, officeId, fileId, body),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.opsFiles.detail(tenantId, officeId, updated.id), updated);
      void qc.invalidateQueries({ queryKey: queryKeys.opsFiles.all(tenantId, officeId) });
    },
  });
}

export function useMoveOpsFileStage(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ fileId, body }: { fileId: string; body: MoveFileStageRequest }) =>
      api.opsFiles.moveFileStage(tenantId, officeId, fileId, body),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.opsFiles.detail(tenantId, officeId, updated.id), updated);
      void qc.invalidateQueries({ queryKey: queryKeys.opsFiles.all(tenantId, officeId) });
    },
  });
}

export function useCompleteOpsFile(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string) => api.opsFiles.completeFile(tenantId, officeId, fileId),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.opsFiles.detail(tenantId, officeId, updated.id), updated);
      void qc.invalidateQueries({ queryKey: queryKeys.opsFiles.all(tenantId, officeId) });
    },
  });
}

export function useCancelOpsFile(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string) => api.opsFiles.cancelFile(tenantId, officeId, fileId),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.opsFiles.detail(tenantId, officeId, updated.id), updated);
      void qc.invalidateQueries({ queryKey: queryKeys.opsFiles.all(tenantId, officeId) });
    },
  });
}

export function useArchiveOpsFile(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string) => api.opsFiles.archiveFile(tenantId, officeId, fileId),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.opsFiles.detail(tenantId, officeId, updated.id), updated);
      void qc.invalidateQueries({ queryKey: queryKeys.opsFiles.all(tenantId, officeId) });
    },
  });
}

export function useCreateOpsFileStage(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateFileStageRequest) => officeSetupApi[scope].fileWorkflow.createStage(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupQueryKey(scope, queryKeys.opsFiles.workflow(tenantId, officeId)) });
    },
  });
}

export function useUpdateOpsFileStage(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ stageId, body }: { stageId: string; body: UpdateFileStageRequest }) =>
      officeSetupApi[scope].fileWorkflow.updateStage(tenantId, officeId, stageId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupQueryKey(scope, queryKeys.opsFiles.all(tenantId, officeId)) });
    },
  });
}

export function useReorderOpsFileStages(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ReorderFileStagesRequest) =>
      officeSetupApi[scope].fileWorkflow.reorderStages(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupQueryKey(scope, queryKeys.opsFiles.workflow(tenantId, officeId)) });
    },
  });
}

export function useRetireOpsFileStage(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (stageId: string) => officeSetupApi[scope].fileWorkflow.retireStage(tenantId, officeId, stageId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupQueryKey(scope, queryKeys.opsFiles.workflow(tenantId, officeId)) });
    },
  });
}

export function useReplaceOpsFileTransitions(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ReplaceFileStageTransitionsRequest) =>
      officeSetupApi[scope].fileWorkflow.replaceTransitions(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupQueryKey(scope, queryKeys.opsFiles.workflow(tenantId, officeId)) });
    },
  });
}

export function useSetOpsFileStageRequiredFields(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ stageId, body }: { stageId: string; body: SetStageRequiredFieldsRequest }) =>
      officeSetupApi[scope].fileWorkflow.setStageRequiredFields(tenantId, officeId, stageId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupQueryKey(scope, queryKeys.opsFiles.workflow(tenantId, officeId)) });
    },
  });
}
