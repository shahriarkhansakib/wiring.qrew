import { HttpResponse, http } from "msw";
import {
  CreateWorkflowFolderRequestSchema,
  CreateWorkflowRequestSchema,
  RenameWorkflowFolderRequestSchema,
  SaveWorkflowGraphRequestSchema,
  UpdateWorkflowRequestSchema,
  type WorkflowWorkspaceResponse,
} from "@/contracts";
import { workflowsStore } from "@/lib/store/workflows";
import { getMockDb } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveOffice } from "../office-state";

export const workflowHandlers = [
  http.get("*/api/v1/offices/:officeId/workflows", ({ params }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    if (currentMockControls().empty) {
      const empty: WorkflowWorkspaceResponse = { folders: [], workflows: [] };
      return HttpResponse.json(empty);
    }

    return HttpResponse.json(workflowsStore.getWorkspace(officeId));
  }),

  http.post("*/api/v1/offices/:officeId/workflow-folders", async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const json = await request.json().catch(() => null);
    const parsed = CreateWorkflowFolderRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid folder payload");

    return HttpResponse.json(workflowsStore.createFolder(officeId, parsed.data), {
      status: 201,
    });
  }),

  http.patch("*/api/v1/offices/:officeId/workflow-folders/:folderId", async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const folderId = typeof params.folderId === "string" ? params.folderId : "";
    if (!folderId) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");

    const json = await request.json().catch(() => null);
    const parsed = RenameWorkflowFolderRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid folder name");

    const updated = workflowsStore.renameFolder(officeId, folderId, parsed.data.name);
    if (!updated) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");
    return HttpResponse.json(updated);
  }),

  http.delete("*/api/v1/offices/:officeId/workflow-folders/:folderId", ({ params }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const folderId = typeof params.folderId === "string" ? params.folderId : "";
    if (!folderId) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");

    const result = workflowsStore.deleteFolder(officeId, folderId);
    if (!result.ok) {
      if (result.notEmpty) {
        return errorResponse(
          409,
          "FOLDER_NOT_EMPTY",
          "Folder cannot be deleted while it contains workflows or subfolders",
        );
      }
      return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.post("*/api/v1/offices/:officeId/workflows", async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const json = await request.json().catch(() => null);
    const parsed = CreateWorkflowRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid workflow payload");

    const created = workflowsStore.createWorkflow(officeId, parsed.data);
    if (!created) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");
    return HttpResponse.json(created, { status: 201 });
  }),

  http.get("*/api/v1/offices/:officeId/workflows/:workflowId", ({ params }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!workflowId) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");

    const workflow = workflowsStore.getWorkflow(officeId, workflowId);
    if (!workflow) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return HttpResponse.json(workflow);
  }),

  http.patch("*/api/v1/offices/:officeId/workflows/:workflowId", async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!workflowId) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");

    const json = await request.json().catch(() => null);
    const parsed = UpdateWorkflowRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid workflow update");

    const updated = workflowsStore.updateWorkflow(officeId, workflowId, parsed.data);
    if (!updated) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return HttpResponse.json(updated);
  }),

  http.delete("*/api/v1/offices/:officeId/workflows/:workflowId", ({ params }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!workflowId) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");

    const deleted = workflowsStore.deleteWorkflow(officeId, workflowId);
    if (!deleted) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return new HttpResponse(null, { status: 204 });
  }),

  http.put("*/api/v1/offices/:officeId/workflows/:workflowId/graph", async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!workflowId) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");

    const json = await request.json().catch(() => null);
    const parsed = SaveWorkflowGraphRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid graph payload");

    const updated = workflowsStore.saveWorkflowGraph(officeId, workflowId, parsed.data);
    if (!updated) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return HttpResponse.json(updated);
  }),

  http.post("*/api/v1/offices/:officeId/workflows/:workflowId/publish", ({ params }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!workflowId) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");

    const result = workflowsStore.publishWorkflow(officeId, workflowId);
    if (!result.ok) {
      if (result.notFound) {
        return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
      }
      return errorResponse(
        422,
        "VALIDATION_ERROR",
        "Workflow failed publish validation",
        result.details,
      );
    }

    return HttpResponse.json(result.workflow);
  }),
];
