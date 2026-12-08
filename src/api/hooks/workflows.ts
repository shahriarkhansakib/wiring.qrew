"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateWorkflowFolderRequest,
  CreateWorkflowRequest,
  SaveWorkflowGraphRequest,
  UpdateWorkflowRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useOfficeWorkflows(officeId: string) {
  return useQuery({
    queryKey: queryKeys.offices.workflows(officeId),
    queryFn: ({ signal }) => api.offices.workflows.getWorkspace(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateWorkflowFolder(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateWorkflowFolderRequest) => api.offices.workflows.createFolder(officeId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.offices.workflows(officeId) }),
  });
}

export function useRenameWorkflowFolder(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ folderId, name }: { folderId: string; name: string }) =>
      api.offices.workflows.renameFolder(officeId, folderId, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.offices.workflows(officeId) }),
  });
}

export function useDeleteWorkflowFolder(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (folderId: string) => api.offices.workflows.deleteFolder(officeId, folderId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.offices.workflows(officeId) }),
  });
}

export function useCreateWorkflow(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateWorkflowRequest) => api.offices.workflows.createWorkflow(officeId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.offices.workflows(officeId) }),
  });
}

export function useUpdateWorkflow(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ workflowId, body }: { workflowId: string; body: UpdateWorkflowRequest }) =>
      api.offices.workflows.updateWorkflow(officeId, workflowId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.offices.workflows(officeId) }),
  });
}

export function useDeleteWorkflow(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (workflowId: string) => api.offices.workflows.deleteWorkflow(officeId, workflowId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.offices.workflows(officeId) }),
  });
}

export function useSaveWorkflowGraph(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ workflowId, body }: { workflowId: string; body: SaveWorkflowGraphRequest }) =>
      api.offices.workflows.saveGraph(officeId, workflowId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.offices.workflows(officeId) }),
  });
}

export function usePublishWorkflow(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (workflowId: string) => api.offices.workflows.publishWorkflow(officeId, workflowId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.offices.workflows(officeId) }),
  });
}
