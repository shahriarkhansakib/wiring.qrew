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
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";

function getOfficeId(params: Record<string, string | readonly string[] | undefined>): string | null {
  const raw = params.officeId;
  return typeof raw === "string" && raw.trim().length > 0 ? raw : null;
}

export const workflowHandlers = [
  http.get("*/api/v1/offices/:officeId/workflows", ({ params }) => {
    const officeId = getOfficeId(params);
    if (!officeId) return errorResponse(404, "OFFICE_NOT_FOUND", "Office not found");

    if (currentMockControls().empty) {
      const empty: WorkflowWorkspaceResponse = { folders: [], workflows: [] };
      return HttpResponse.json(empty);
    }

    return HttpResponse.json(workflowsStore.getWorkspace(officeId));
  }),

  http.post("*/api/v1/offices/:officeId/workflow-folders", async ({ params, request }) => {
    const officeId = getOfficeId(params);
    if (!officeId) return errorResponse(404, "OFFICE_NOT_FOUND", "Office not found");

    const json = await request.json().catch(() => null);
    const parsed = CreateWorkflowFolderRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid folder payload");

    return HttpResponse.json(workflowsStore.createFolder(officeId, parsed.data), { status: 201 });
  }),

  http.patch("*/api/v1/offices/:officeId/workflow-folders/:folderId", async ({ params, request }) => {
    const officeId = getOfficeId(params);
    const folderId = typeof params.folderId === "string" ? params.folderId : "";
    if (!officeId || !folderId) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");

    const json = await request.json().catch(() => null);
    const parsed = RenameWorkflowFolderRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid folder name");

    const updated = workflowsStore.renameFolder(officeId, folderId, parsed.data.name);
    if (!updated) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");
    return HttpResponse.json(updated);
  }),

  http.delete("*/api/v1/offices/:officeId/workflow-folders/:folderId", ({ params }) => {
    const officeId = getOfficeId(params);
    const folderId = typeof params.folderId === "string" ? params.folderId : "";
    if (!officeId || !folderId) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");

    const deleted = workflowsStore.deleteFolder(officeId, folderId);
    if (!deleted) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");
    return new HttpResponse(null, { status: 204 });
  }),

  http.post("*/api/v1/offices/:officeId/workflows", async ({ params, request }) => {
    const officeId = getOfficeId(params);
    if (!officeId) return errorResponse(404, "OFFICE_NOT_FOUND", "Office not found");

    const json = await request.json().catch(() => null);
    const parsed = CreateWorkflowRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid workflow payload");

    return HttpResponse.json(workflowsStore.createWorkflow(officeId, parsed.data), { status: 201 });
  }),

  http.get("*/api/v1/offices/:officeId/workflows/:workflowId", ({ params }) => {
    const officeId = getOfficeId(params);
    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!officeId || !workflowId) {
      return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    }

    const workflow = workflowsStore.getWorkflow(officeId, workflowId);
    if (!workflow) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return HttpResponse.json(workflow);
  }),

  http.patch("*/api/v1/offices/:officeId/workflows/:workflowId", async ({ params, request }) => {
    const officeId = getOfficeId(params);
    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!officeId || !workflowId) {
      return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    }

    const json = await request.json().catch(() => null);
    const parsed = UpdateWorkflowRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid workflow update");

    const updated = workflowsStore.updateWorkflow(officeId, workflowId, parsed.data);
    if (!updated) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return HttpResponse.json(updated);
  }),

  http.delete("*/api/v1/offices/:officeId/workflows/:workflowId", ({ params }) => {
    const officeId = getOfficeId(params);
    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!officeId || !workflowId) {
      return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    }

    const deleted = workflowsStore.deleteWorkflow(officeId, workflowId);
    if (!deleted) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return new HttpResponse(null, { status: 204 });
  }),

  http.put("*/api/v1/offices/:officeId/workflows/:workflowId/graph", async ({ params, request }) => {
    const officeId = getOfficeId(params);
    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!officeId || !workflowId) {
      return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    }

    const json = await request.json().catch(() => null);
    const parsed = SaveWorkflowGraphRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid graph payload");

    const updated = workflowsStore.saveWorkflowGraph(officeId, workflowId, parsed.data);
    if (!updated) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return HttpResponse.json(updated);
  }),

  http.post("*/api/v1/offices/:officeId/workflows/:workflowId/publish", ({ params }) => {
    const officeId = getOfficeId(params);
    const workflowId = typeof params.workflowId === "string" ? params.workflowId : "";
    if (!officeId || !workflowId) {
      return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    }

    const result = workflowsStore.publishWorkflow(officeId, workflowId);
    if (!result.ok) {
      if (result.notFound) {
        return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
      }
      return HttpResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: "Workflow failed publish validation",
          details: result.details,
        },
        { status: 422 },
      );
    }

    return HttpResponse.json(result.workflow);
  }),
];
