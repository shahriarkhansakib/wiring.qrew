import { HttpResponse, http } from "msw";
import {
  AdvanceOfficeFileStageRequestSchema,
  ArchiveOfficeFileRequestSchema,
  OFFICE_ERROR_CODES as CODES,
  CreateOfficeFileRequestSchema,
  ListOfficeFilesQuerySchema,
  OfficeFileRouteParamsSchema,
  UpdateOfficeFileRequestSchema,
  validateOfficeConfiguredFields,
  type OfficeFileDto,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  getOfficePageFields,
  newUuidV7,
  nowIso,
  paginate,
  parseJsonBody,
  resolveOffice,
  searchParams,
} from "../office-state";

const BASE = "*/api/v1/offices/:officeId/files";

function findFile(files: OfficeFileDto[], fileId: string): OfficeFileDto | null {
  const id = fileId.toLowerCase();
  return files.find((f) => f.id.toLowerCase() === id) ?? null;
}

export const officeFileHandlers = [
  http.get(BASE, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListOfficeFilesQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { lifecycleStatus, stageKey, clientId, search, page, pageSize } = parsedQuery.data;
    let items = currentMockControls().empty ? [] : [...resolved.state.files];

    if (lifecycleStatus) items = items.filter((f) => f.lifecycleStatus === lifecycleStatus);
    if (stageKey) items = items.filter((f) => f.stageKey === stageKey);
    if (clientId) items = items.filter((f) => f.clientId?.toLowerCase() === clientId.toLowerCase());
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (f) =>
          f.title.toLowerCase().includes(q) ||
          f.fileCode.toLowerCase().includes(q) ||
          (f.clientName?.toLowerCase().includes(q) ?? false)
      );
    }

    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),

  http.get(`${BASE}/:fileId`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeFileRouteParamsSchema.safeParse({
      officeId: params.officeId,
      fileId: params.fileId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const file = findFile(resolved.state.files, parsedParams.data.fileId);
    if (!file) return errorResponse(404, CODES.fileNotFound, "Office file not found");

    return HttpResponse.json(file);
  }),

  http.post(BASE, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateOfficeFileRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { state } = resolved;
    const fieldRules = getOfficePageFields(db, state.officeId, "files");
    const fieldCheck = validateOfficeConfiguredFields(parsedBody.data.fields ?? {}, fieldRules);
    if (!fieldCheck.valid) {
      return errorResponse(422, CODES.validationError, "Request validation failed", fieldCheck.details);
    }

    let clientName: string | null = null;
    if (parsedBody.data.clientId) {
      const client = state.clients.find(
        (c) => c.id.toLowerCase() === parsedBody.data.clientId!.toLowerCase()
      );
      if (!client) return errorResponse(404, CODES.clientNotFound, "Office client not found");
      clientName = client.name;
    }

    const versionId = parsedBody.data.workflowVersionId ?? state.defaultWorkflowVersionId;
    const wfVersion = state.workflowVersions.get(versionId);
    if (!wfVersion) {
      return errorResponse(422, CODES.validationError, "Request validation failed", [
        { field: "workflowVersionId", message: "Unknown workflow version for this office" },
      ]);
    }
    const initialStage = wfVersion.stages[0];
    const now = nowIso();
    const created: OfficeFileDto = {
      id: newUuidV7(),
      officeId: state.officeId,
      fileCode: parsedBody.data.fileCode,
      title: parsedBody.data.title,
      clientId: parsedBody.data.clientId ?? null,
      clientName,
      workflowId: parsedBody.data.workflowId ?? wfVersion.workflowId,
      workflowVersionId: wfVersion.workflowVersionId,
      stageKey: initialStage.key,
      stageLabel: initialStage.label,
      isTerminalStage: initialStage.isTerminal,
      stageEnteredAt: now,
      lifecycleStatus: "active",
      currency: state.currency,
      totalExpensesMinor: 0,
      fields: fieldCheck.data ?? {},
      attachments: [],
      invoices: [],
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };

    state.files.unshift(created);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.patch(`${BASE}/:fileId`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeFileRouteParamsSchema.safeParse({
      officeId: params.officeId,
      fileId: params.fileId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const file = findFile(resolved.state.files, parsedParams.data.fileId);
    if (!file) return errorResponse(404, CODES.fileNotFound, "Office file not found");
    if (file.lifecycleStatus === "archived") {
      return errorResponse(409, CODES.recordArchived, "Archived files are read-only");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeFileRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.fields !== undefined) {
      const fieldRules = getOfficePageFields(db, resolved.state.officeId, "files");
      const fieldCheck = validateOfficeConfiguredFields(parsedBody.data.fields, fieldRules, {
        partial: true,
      });
      if (!fieldCheck.valid) {
        return errorResponse(422, CODES.validationError, "Request validation failed", fieldCheck.details);
      }
      file.fields = { ...file.fields, ...(fieldCheck.data ?? {}) };
    }

    if (parsedBody.data.title !== undefined) file.title = parsedBody.data.title;
    if (parsedBody.data.clientId !== undefined) {
      if (parsedBody.data.clientId === null) {
        file.clientId = null;
        file.clientName = null;
      } else {
        const client = resolved.state.clients.find(
          (c) => c.id.toLowerCase() === parsedBody.data.clientId!.toLowerCase()
        );
        if (!client) return errorResponse(404, CODES.clientNotFound, "Office client not found");
        file.clientId = client.id;
        file.clientName = client.name;
      }
    }

    file.updatedAt = nowIso();
    notifyMockDbChanged();
    return HttpResponse.json(file);
  }),

  http.post(`${BASE}/:fileId/stage`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeFileRouteParamsSchema.safeParse({
      officeId: params.officeId,
      fileId: params.fileId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const file = findFile(resolved.state.files, parsedParams.data.fileId);
    if (!file) return errorResponse(404, CODES.fileNotFound, "Office file not found");
    if (file.lifecycleStatus === "archived") {
      return errorResponse(409, CODES.recordArchived, "Archived files are read-only");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = AdvanceOfficeFileStageRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const wfVersion = file.workflowVersionId
      ? resolved.state.workflowVersions.get(file.workflowVersionId)
      : undefined;
    if (!wfVersion) {
      return errorResponse(409, CODES.fileStageInvalid, "File has no pinned workflow version");
    }

    const targetStage = wfVersion.stages.find((s) => s.key === parsedBody.data.targetStageKey);
    if (!targetStage) {
      return errorResponse(422, CODES.validationError, "Request validation failed", [
        {
          field: "targetStageKey",
          message: `Stage "${parsedBody.data.targetStageKey}" does not exist in workflow version`,
        },
      ]);
    }

    const currentStage = wfVersion.stages.find((s) => s.key === file.stageKey);
    if (!currentStage || !currentStage.next.includes(targetStage.key)) {
      return errorResponse(
        409,
        CODES.fileStageInvalid,
        `Stage "${targetStage.key}" is not reachable from "${file.stageKey}"`
      );
    }

    const now = nowIso();
    file.stageKey = targetStage.key;
    file.stageLabel = targetStage.label;
    file.isTerminalStage = targetStage.isTerminal;
    file.stageEnteredAt = now;
    file.updatedAt = now;

    notifyMockDbChanged();
    return HttpResponse.json(file);
  }),

  http.post(`${BASE}/:fileId/archive`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeFileRouteParamsSchema.safeParse({
      officeId: params.officeId,
      fileId: params.fileId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const file = findFile(resolved.state.files, parsedParams.data.fileId);
    if (!file) return errorResponse(404, CODES.fileNotFound, "Office file not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ArchiveOfficeFileRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const now = nowIso();
    file.lifecycleStatus = parsedBody.data.archived ? "archived" : "active";
    file.archivedAt = parsedBody.data.archived ? now : null;
    file.updatedAt = now;

    notifyMockDbChanged();
    return HttpResponse.json(file);
  }),
];
