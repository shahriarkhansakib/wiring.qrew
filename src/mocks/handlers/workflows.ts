import { HttpResponse, http } from "msw";
import {
  CreateWorkflowFolderRequestSchema,
  CreateWorkflowRequestSchema,
  RenameWorkflowFolderRequestSchema,
  SaveWorkflowGraphRequestSchema,
  UpdateWorkflowRequestSchema,
  WorkflowFolderParamsSchema,
  WorkflowParamsSchema,
  type WorkflowWorkspaceResponse,
} from "@/contracts";
import {
  createWorkflowFolder,
  createWorkflowRecord,
  deleteWorkflowFolder,
  deleteWorkflowRecord,
  getWorkflowDetail,
  getWorkflowWorkspace,
  publishWorkflowRecord,
  renameWorkflowFolder,
  saveWorkflowGraphRecord,
  updateWorkflowRecord,
} from "@/lib/store/workflows";
import { getMockDb } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveOffice, syncPublishedWorkflowVersion } from "../office-state";

export const workflowHandlers = [
  http.get("*/api/v1/offices/:officeId/workflows", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    if (currentMockControls().empty) {
      const empty: WorkflowWorkspaceResponse = { folders: [], workflows: [] };
      return HttpResponse.json(empty);
    }

    return HttpResponse.json(getWorkflowWorkspace(db, resolved.state.officeId));
  }),

  http.post("*/api/v1/offices/:officeId/workflow-folders", async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await request.json().catch(() => null);
    const parsed = CreateWorkflowFolderRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid folder payload");

    const created = createWorkflowFolder(db, resolved.state.officeId, parsed.data);
    if (!created) return errorResponse(404, "FOLDER_NOT_FOUND", "Parent folder not found");
    return HttpResponse.json(created, { status: 201 });
  }),

  http.patch("*/api/v1/offices/:officeId/workflow-folders/:folderId", async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const routeParsed = WorkflowFolderParamsSchema.safeParse(params);
    if (!routeParsed.success) return validationErrorResponse(routeParsed.error, "Invalid folder id");

    const json = await request.json().catch(() => null);
    const parsed = RenameWorkflowFolderRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid folder name");

    const updated = renameWorkflowFolder(
      db,
      resolved.state.officeId,
      routeParsed.data.folderId,
      parsed.data.name,
    );
    if (!updated) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");
    return HttpResponse.json(updated);
  }),

  http.delete("*/api/v1/offices/:officeId/workflow-folders/:folderId", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const routeParsed = WorkflowFolderParamsSchema.safeParse(params);
    if (!routeParsed.success) return validationErrorResponse(routeParsed.error, "Invalid folder id");

    const result = deleteWorkflowFolder(db, resolved.state.officeId, routeParsed.data.folderId);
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
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await request.json().catch(() => null);
    const parsed = CreateWorkflowRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid workflow payload");

    const created = createWorkflowRecord(db, resolved.state.officeId, parsed.data);
    if (!created) return errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found");
    return HttpResponse.json(created, { status: 201 });
  }),

  http.get("*/api/v1/offices/:officeId/workflows/:workflowId", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const routeParsed = WorkflowParamsSchema.safeParse(params);
    if (!routeParsed.success) {
      return validationErrorResponse(routeParsed.error, "Invalid workflow id");
    }

    const workflow = getWorkflowDetail(
      db,
      resolved.state.officeId,
      routeParsed.data.workflowId,
    );
    if (!workflow) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return HttpResponse.json(workflow);
  }),

  http.patch("*/api/v1/offices/:officeId/workflows/:workflowId", async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const routeParsed = WorkflowParamsSchema.safeParse(params);
    if (!routeParsed.success) {
      return validationErrorResponse(routeParsed.error, "Invalid workflow id");
    }

    const json = await request.json().catch(() => null);
    const parsed = UpdateWorkflowRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid workflow update");

    const result = updateWorkflowRecord(
      db,
      resolved.state.officeId,
      routeParsed.data.workflowId,
      parsed.data,
    );
    if (!result.ok) {
      return result.reason === "FOLDER_NOT_FOUND"
        ? errorResponse(404, "FOLDER_NOT_FOUND", "Folder not found")
        : errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    }
    return HttpResponse.json(result.workflow);
  }),

  http.delete("*/api/v1/offices/:officeId/workflows/:workflowId", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const routeParsed = WorkflowParamsSchema.safeParse(params);
    if (!routeParsed.success) {
      return validationErrorResponse(routeParsed.error, "Invalid workflow id");
    }

    const deleted = deleteWorkflowRecord(
      db,
      resolved.state.officeId,
      routeParsed.data.workflowId,
    );
    if (!deleted) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return new HttpResponse(null, { status: 204 });
  }),

  http.put("*/api/v1/offices/:officeId/workflows/:workflowId/graph", async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const routeParsed = WorkflowParamsSchema.safeParse(params);
    if (!routeParsed.success) {
      return validationErrorResponse(routeParsed.error, "Invalid workflow id");
    }

    const json = await request.json().catch(() => null);
    const parsed = SaveWorkflowGraphRequestSchema.safeParse(json);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid graph payload");

    const updated = saveWorkflowGraphRecord(
      db,
      resolved.state.officeId,
      routeParsed.data.workflowId,
      parsed.data,
    );
    if (!updated) return errorResponse(404, "WORKFLOW_NOT_FOUND", "Workflow not found");
    return HttpResponse.json(updated);
  }),

  http.post("*/api/v1/offices/:officeId/workflows/:workflowId/publish", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const routeParsed = WorkflowParamsSchema.safeParse(params);
    if (!routeParsed.success) {
      return validationErrorResponse(routeParsed.error, "Invalid workflow id");
    }

    const result = publishWorkflowRecord(
      db,
      resolved.state.officeId,
      routeParsed.data.workflowId,
    );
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

    syncPublishedWorkflowVersion(db, resolved.state.officeId, result.version);
    return HttpResponse.json(result.workflow);
  }),
];
