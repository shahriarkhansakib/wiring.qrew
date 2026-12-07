import {
  WorkflowDetailDtoSchema,
  WorkflowFolderDtoSchema,
  WorkflowWorkspaceResponseSchema,
  type CreateWorkflowFolderRequest,
  type CreateWorkflowRequest,
  type SaveWorkflowGraphRequest,
  type UpdateWorkflowRequest,
  type WorkflowDetailDto,
  type WorkflowFolderDto,
  type WorkflowWorkspaceResponse,
} from "@/contracts";
import { z } from "zod";
import { apiFetch } from "../client";

export const workflowsApi = {
  getWorkspace(officeId: string, signal?: AbortSignal): Promise<WorkflowWorkspaceResponse> {
    return apiFetch(`/offices/${encodeURIComponent(officeId)}/workflows`, {
      schema: WorkflowWorkspaceResponseSchema,
      signal,
    });
  },

  createFolder(officeId: string, body: CreateWorkflowFolderRequest): Promise<WorkflowFolderDto> {
    return apiFetch(`/offices/${encodeURIComponent(officeId)}/workflow-folders`, {
      method: "POST",
      body,
      schema: WorkflowFolderDtoSchema,
    });
  },

  renameFolder(officeId: string, folderId: string, name: string): Promise<WorkflowFolderDto> {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/workflow-folders/${encodeURIComponent(folderId)}`,
      {
        method: "PATCH",
        body: { name },
        schema: WorkflowFolderDtoSchema,
      },
    );
  },

  deleteFolder(officeId: string, folderId: string): Promise<void> {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/workflow-folders/${encodeURIComponent(folderId)}`,
      {
        method: "DELETE",
        schema: z.void(),
      },
    );
  },

  createWorkflow(officeId: string, body: CreateWorkflowRequest): Promise<WorkflowDetailDto> {
    return apiFetch(`/offices/${encodeURIComponent(officeId)}/workflows`, {
      method: "POST",
      body,
      schema: WorkflowDetailDtoSchema,
    });
  },

  updateWorkflow(
    officeId: string,
    workflowId: string,
    body: UpdateWorkflowRequest,
  ): Promise<WorkflowDetailDto> {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/workflows/${encodeURIComponent(workflowId)}`,
      {
        method: "PATCH",
        body,
        schema: WorkflowDetailDtoSchema,
      },
    );
  },

  deleteWorkflow(officeId: string, workflowId: string): Promise<void> {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/workflows/${encodeURIComponent(workflowId)}`,
      {
        method: "DELETE",
        schema: z.void(),
      },
    );
  },

  saveGraph(
    officeId: string,
    workflowId: string,
    body: SaveWorkflowGraphRequest,
  ): Promise<WorkflowDetailDto> {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/workflows/${encodeURIComponent(workflowId)}/graph`,
      {
        method: "PUT",
        body,
        schema: WorkflowDetailDtoSchema,
      },
    );
  },

  publishWorkflow(officeId: string, workflowId: string): Promise<WorkflowDetailDto> {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/workflows/${encodeURIComponent(workflowId)}/publish`,
      {
        method: "POST",
        schema: WorkflowDetailDtoSchema,
      },
    );
  },
};
