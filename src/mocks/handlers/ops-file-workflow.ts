import { HttpResponse, http } from "msw";
import {
  CreateFileStageRequestSchema,
  ReorderFileStagesRequestSchema,
  ReplaceFileStageTransitionsRequestSchema,
  SetStageRequiredFieldsRequestSchema,
  UpdateFileStageRequestSchema,
  UuidV7Schema,
  type FileStageDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";
import { getOpsFilesOfficeState, type OpsFilesOfficeState } from "../ops-files-state";

const OFFICE_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";
const WORKFLOW_PATH = `${OFFICE_BASE}/modules/ops_files/workflow`;
const STAGES_PATH = `${OFFICE_BASE}/modules/ops_files/stages`;
const STAGE_PATH = `${STAGES_PATH}/:stageId`;

function parseUuidParam(raw: unknown, field: string, label: string) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", `Invalid ${label}`, [
        { field, message: `Expected a UUIDv7 ${label}` },
      ]),
    };
  }
  return { id: parsed.data };
}

function activeStagesSorted(state: OpsFilesOfficeState): FileStageDto[] {
  return state.stages
    .filter((s) => s.retiredAt === null)
    .slice()
    .sort((a, b) => a.position - b.position);
}

function findActiveStage(state: OpsFilesOfficeState, stageId: string): FileStageDto | null {
  return state.stages.find((s) => s.id === stageId && s.retiredAt === null) ?? null;
}

export const opsFileWorkflowHandlers = [
  http.get(WORKFLOW_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    return HttpResponse.json({
      stages: activeStagesSorted(state),
      transitions: state.transitions,
      requiredFields: state.requiredFields,
    });
  }),

  http.post(STAGES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = CreateFileStageRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const duplicate = state.stages.some(
      (s) => s.retiredAt === null && s.key === parsed.data.key
    );
    if (duplicate) {
      return errorResponse(
        409,
        "DUPLICATE_STAGE_KEY",
        `Stage key "${parsed.data.key}" already exists in this office`,
        [{ field: "key", message: `Stage key "${parsed.data.key}" is already in use` }]
      );
    }

    const active = activeStagesSorted(state);
    const nextPos =
      parsed.data.position ?? (active.length > 0 ? active[active.length - 1]!.position + 1 : 0);
    const now = new Date().toISOString();
    const created: FileStageDto = {
      id: uuidV7(),
      tenantId: resolved.tenantId,
      officeId: resolved.officeRecord.id,
      key: parsed.data.key,
      name: parsed.data.name,
      color: parsed.data.color ?? null,
      position: nextPos,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    };
    state.stages.push(created);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.put(`${STAGES_PATH}/reorder`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = ReorderFileStagesRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const active = activeStagesSorted(state);
    const activeIds = new Set(active.map((s) => s.id));
    if (
      parsed.data.stageIds.length !== activeIds.size ||
      parsed.data.stageIds.some((id) => !activeIds.has(id))
    ) {
      return errorResponse(
        422,
        "VALIDATION_ERROR",
        "stageIds must include every active stage exactly once",
        [{ field: "stageIds", message: "Include every active stage exactly once" }]
      );
    }

    const now = new Date().toISOString();
    parsed.data.stageIds.forEach((id, index) => {
      const stage = state.stages.find((s) => s.id === id);
      if (stage) {
        stage.position = index;
        stage.updatedAt = now;
      }
    });
    notifyMockDbChanged();
    return HttpResponse.json(activeStagesSorted(state));
  }),

  http.patch(STAGE_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseUuidParam(params.stageId, "stageId", "stage id");
    if ("response" in idRes) return idRes.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = UpdateFileStageRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const stage = findActiveStage(state, idRes.id);
    if (!stage) {
      return errorResponse(404, "STAGE_NOT_FOUND", "File stage was not found in this office");
    }

    const now = new Date().toISOString();
    if (parsed.data.name !== undefined) stage.name = parsed.data.name;
    if (parsed.data.color !== undefined) stage.color = parsed.data.color;
    stage.updatedAt = now;

    for (const file of state.files) {
      if (file.stageId === stage.id) file.stageName = stage.name;
    }
    notifyMockDbChanged();
    return HttpResponse.json(stage);
  }),

  http.delete(STAGE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseUuidParam(params.stageId, "stageId", "stage id");
    if ("response" in idRes) return idRes.response;

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const stage = findActiveStage(state, idRes.id);
    if (!stage) {
      return errorResponse(404, "STAGE_NOT_FOUND", "File stage was not found in this office");
    }

    const hasOpenFiles = state.files.some(
      (f) => f.stageId === stage.id && f.lifecycle === "open" && f.archivedAt === null
    );
    if (hasOpenFiles) {
      return errorResponse(
        409,
        "STAGE_IN_USE",
        "Cannot retire a stage that still has open files"
      );
    }

    const now = new Date().toISOString();
    stage.retiredAt = now;
    stage.updatedAt = now;
    state.transitions = state.transitions.filter(
      (t) => t.fromStageId !== stage.id && t.toStageId !== stage.id
    );
    state.requiredFields = state.requiredFields.filter((rf) => rf.stageId !== stage.id);
    notifyMockDbChanged();
    return HttpResponse.json(stage);
  }),

  http.put(`${OFFICE_BASE}/modules/ops_files/transitions`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = ReplaceFileStageTransitionsRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const activeIds = new Set(activeStagesSorted(state).map((s) => s.id));
    for (const t of parsed.data.transitions) {
      if (t.fromStageId === t.toStageId) {
        return errorResponse(422, "VALIDATION_ERROR", "Self-transitions are not allowed", [
          { field: "transitions", message: "fromStageId and toStageId must differ" },
        ]);
      }
      if (!activeIds.has(t.fromStageId) || !activeIds.has(t.toStageId)) {
        return errorResponse(404, "STAGE_NOT_FOUND", "Referenced stage was not found in this office");
      }
    }

    const now = new Date().toISOString();
    const deduped = new Map<string, { fromStageId: string; toStageId: string }>();
    for (const t of parsed.data.transitions) {
      deduped.set(`${t.fromStageId}:${t.toStageId}`, t);
    }
    state.transitions = Array.from(deduped.values()).map((t) => ({
      id: uuidV7(),
      fromStageId: t.fromStageId,
      toStageId: t.toStageId,
      createdAt: now,
    }));
    notifyMockDbChanged();
    return HttpResponse.json(state.transitions);
  }),

  http.put(`${STAGE_PATH}/required-fields`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseUuidParam(params.stageId, "stageId", "stage id");
    if ("response" in idRes) return idRes.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = SetStageRequiredFieldsRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const stage = findActiveStage(state, idRes.id);
    if (!stage) {
      return errorResponse(404, "STAGE_NOT_FOUND", "File stage was not found in this office");
    }

    const now = new Date().toISOString();
    const nextForStage = parsed.data.fieldKeys.map((fieldKey) => ({
      id: uuidV7(),
      stageId: stage.id,
      fieldKey,
      createdAt: now,
    }));
    state.requiredFields = [
      ...state.requiredFields.filter((rf) => rf.stageId !== stage.id),
      ...nextForStage,
    ];
    notifyMockDbChanged();
    return HttpResponse.json(nextForStage);
  }),
];
