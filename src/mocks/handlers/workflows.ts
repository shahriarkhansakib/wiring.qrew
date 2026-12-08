import { HttpResponse, http } from "msw";
import {
  CreateWorkflowFolderRequestSchema,
  CreateWorkflowRequestSchema,
  RenameWorkflowFolderRequestSchema,
  SaveWorkflowGraphRequestSchema,
  UpdateWorkflowRequestSchema,
  WORKFLOW_ERROR_CODES as CODES,
  WorkflowFolderRouteParamsSchema,
  WorkflowRouteParamsSchema,
  type WorkflowWorkspaceResponse,
} from "@/contracts";
import {
  createWorkflow,
  createWorkflowFolder,
  deleteWorkflow,
  deleteWorkflowFolder,
  getWorkflow,
  getWorkflowWorkspace,
  publishWorkflow,
  renameWorkflowFolder,
  saveWorkflowGraph,
  updateWorkflow,
} from "@/lib/store/workflows";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { parseJsonBody, resolveOffice, syncPublishedWorkflowVersion } from "../office-state";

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

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsed = CreateWorkflowFolderRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid folder payload");

    const result = createWorkflowFolder(db, resolved.state.officeId, parsed.data);
    if (!result.ok) {
      return errorResponse(404, CODES.folderNotFound, "Parent workflow folder not found");
    }

    notifyMockDbChanged();
    return HttpResponse.json(result.folder, { status: 201 });
  }),

  http.patch("*/api/v1/offices/:officeId/workflow-folders/:folderId", async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = WorkflowFolderRouteParamsSchema.safeParse({
      officeId: params.officeId,
      folderId: params.folderId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsed = RenameWorkflowFolderRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid folder name");

    const updated = renameWorkflowFolder(
      db,
      resolved.state.officeId,
      parsedParams.data.folderId,
      parsed.data.name,
    );
    if (!updated) return errorResponse(404, CODES.folderNotFound, "Workflow folder not found");

    notifyMockDbChanged();
    return HttpResponse.json(updated);
  }),

  http.delete("*/api/v1/offices/:officeId/workflow-folders/:folderId", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = WorkflowFolderRouteParamsSchema.safeParse({
      officeId: params.officeId,
      folderId: params.folderId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const result = deleteWorkflowFolder(db, resolved.state.officeId, parsedParams.data.folderId);
    if (!result.ok) {
      if (result.code === "FOLDER_NOT_EMPTY") {
        return errorResponse(
          409,
          CODES.folderNotEmpty,
          "Workflow folder cannot be deleted while it contains workflows or subfolders",
        );
      }
      return errorResponse(404, CODES.folderNotFound, "Workflow folder not found");
    }

    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),

  http.post("*/api/v1/offices/:officeId/workflows", async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsed = CreateWorkflowRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid workflow payload");

    const result = createWorkflow(db, resolved.state.officeId, parsed.data);
    if (!result.ok) {
      return errorResponse(404, CODES.folderNotFound, "Workflow folder not found");
    }

    notifyMockDbChanged();
    return HttpResponse.json(result.workflow, { status: 201 });
  }),

  http.get("*/api/v1/offices/:officeId/workflows/:workflowId", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = WorkflowRouteParamsSchema.safeParse({
      officeId: params.officeId,
      workflowId: params.workflowId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const workflow = getWorkflow(db, resolved.state.officeId, parsedParams.data.workflowId);
    if (!workflow) return errorResponse(404, CODES.workflowNotFound, "Workflow not found");
    return HttpResponse.json(workflow);
  }),

  http.patch("*/api/v1/offices/:officeId/workflows/:workflowId", async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = WorkflowRouteParamsSchema.safeParse({
      officeId: params.officeId,
      workflowId: params.workflowId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsed = UpdateWorkflowRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid workflow update");

    const result = updateWorkflow(
      db,
      resolved.state.officeId,
      parsedParams.data.workflowId,
      parsed.data,
    );
    if (!result.ok) {
      if (result.code === "FOLDER_NOT_FOUND") {
        return errorResponse(404, CODES.folderNotFound, "Workflow folder not found");
      }
      return errorResponse(404, CODES.workflowNotFound, "Workflow not found");
    }

    notifyMockDbChanged();
    return HttpResponse.json(result.workflow);
  }),

  http.delete("*/api/v1/offices/:officeId/workflows/:workflowId", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = WorkflowRouteParamsSchema.safeParse({
      officeId: params.officeId,
      workflowId: params.workflowId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const deleted = deleteWorkflow(db, resolved.state.officeId, parsedParams.data.workflowId);
    if (!deleted) return errorResponse(404, CODES.workflowNotFound, "Workflow not found");

    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),

  http.put("*/api/v1/offices/:officeId/workflows/:workflowId/graph", async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = WorkflowRouteParamsSchema.safeParse({
      officeId: params.officeId,
      workflowId: params.workflowId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsed = SaveWorkflowGraphRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid graph payload");

    const updated = saveWorkflowGraph(
      db,
      resolved.state.officeId,
      parsedParams.data.workflowId,
      parsed.data,
    );
    if (!updated) return errorResponse(404, CODES.workflowNotFound, "Workflow not found");

    notifyMockDbChanged();
    return HttpResponse.json(updated);
  }),

  http.post("*/api/v1/offices/:officeId/workflows/:workflowId/publish", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = WorkflowRouteParamsSchema.safeParse({
      officeId: params.officeId,
      workflowId: params.workflowId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const result = publishWorkflow(db, resolved.state.officeId, parsedParams.data.workflowId);
    if (!result.ok) {
      if (result.notFound) {
        return errorResponse(404, CODES.workflowNotFound, "Workflow not found");
      }
      return errorResponse(
        422,
        CODES.validationError,
        "Workflow failed publish validation",
        result.details,
      );
    }

    syncPublishedWorkflowVersion(db, resolved.state.officeId, result.publishedVersion);
    notifyMockDbChanged();
    return HttpResponse.json(result.workflow);
  }),
];
