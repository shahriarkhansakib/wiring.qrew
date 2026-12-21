import { HttpResponse, http } from "msw";
import {
  CreateFileRequestSchema,
  ListFilesQuerySchema,
  MoveFileStageRequestSchema,
  UpdateFileRequestSchema,
  UuidV7Schema,
  type FileDto,
  type FileStageDto,
  type FileStageHistoryEntryDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import {
  getCommerceOfficeState,
  validateCustomFieldValues,
} from "../commerce-products-state";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";
import {
  formatFileDisplayNumber,
  getOpsFilesOfficeState,
  type OpsFilesOfficeState,
} from "../ops-files-state";

const OFFICE_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";
const FILES_PATH = `${OFFICE_BASE}/files`;
const FILE_PATH = `${FILES_PATH}/:fileId`;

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

function isFieldValueFilled(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function activeStagesSorted(state: OpsFilesOfficeState): FileStageDto[] {
  return state.stages
    .filter((s) => s.retiredAt === null)
    .slice()
    .sort((a, b) => a.position - b.position);
}

function findFile(state: OpsFilesOfficeState, fileId: string): FileDto | null {
  return state.files.find((f) => f.id === fileId) ?? null;
}

function findActiveStage(state: OpsFilesOfficeState, stageId: string): FileStageDto | null {
  return state.stages.find((s) => s.id === stageId && s.retiredAt === null) ?? null;
}

export const opsFileHandlers = [
  http.get(FILES_PATH, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListFilesQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      stageId: url.searchParams.get("stageId") ?? undefined,
      lifecycle: url.searchParams.get("lifecycle") ?? undefined,
      includeArchived: url.searchParams.get("includeArchived") ?? undefined,
      clientId: url.searchParams.get("clientId") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { page, pageSize, stageId, lifecycle, includeArchived, clientId, search } =
      parsedQuery.data;
    if (currentMockControls().empty) {
      return HttpResponse.json({
        items: [],
        meta: { page, pageSize, totalItems: 0, totalPages: 0 },
      });
    }

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const q = search?.trim().toLowerCase() ?? "";
    const filtered = state.files.filter((f) => {
      if (lifecycle === "archived") {
        if (f.archivedAt === null) return false;
      } else {
        if (!includeArchived && f.archivedAt !== null) return false;
        if (lifecycle && f.lifecycle !== lifecycle) return false;
      }
      if (stageId && f.stageId !== stageId) return false;
      if (clientId && f.clientId !== clientId) return false;
      if (q) {
        const hit =
          f.displayNumber.toLowerCase().includes(q) ||
          f.title.toLowerCase().includes(q) ||
          (f.clientName?.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });

    const totalItems = filtered.length;
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);
    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      items: filtered.slice(start, start + pageSize),
      meta: { page, pageSize, totalItems, totalPages },
    });
  }),

  http.post(FILES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = CreateFileRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const commerce = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);

    const targetStage = parsed.data.stageId
      ? findActiveStage(state, parsed.data.stageId)
      : activeStagesSorted(state)[0] ?? null;
    if (!targetStage) {
      return errorResponse(404, "STAGE_NOT_FOUND", "File stage was not found in this office");
    }

    let clientName: string | null = null;
    if (parsed.data.clientId) {
      const client = commerce.customers.find((c) => c.id === parsed.data.clientId);
      if (!client) {
        return errorResponse(404, "CLIENT_NOT_FOUND", "Client was not found in this office");
      }
      if (client.status === "archived") {
        return errorResponse(409, "RECORD_ARCHIVED", "Cannot link a file to an archived client");
      }
      clientName = client.name;
    }

    const fieldErrors = validateCustomFieldValues(
      commerce.fieldDefinitions,
      "file",
      parsed.data.fields,
      "fields",
      true
    );
    if (fieldErrors.length > 0) {
      return errorResponse(422, "VALIDATION_ERROR", "Request validation failed", fieldErrors);
    }

    const now = new Date().toISOString();
    const fileNumber = state.nextFileNumber++;
    const fileId = uuidV7();
    const created: FileDto = {
      id: fileId,
      tenantId: resolved.tenantId,
      officeId: resolved.officeRecord.id,
      number: fileNumber,
      displayNumber: formatFileDisplayNumber(fileNumber),
      title: parsed.data.title,
      clientId: parsed.data.clientId ?? null,
      clientName,
      stageId: targetStage.id,
      stageName: targetStage.name,
      lifecycle: "open",
      fields: { ...parsed.data.fields },
      createdBy: null,
      completedAt: null,
      cancelledAt: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    state.files.unshift(created);
    state.historyByFileId.set(fileId, [
      {
        id: uuidV7(),
        fileId,
        fromStageId: null,
        fromStageName: null,
        toStageId: targetStage.id,
        toStageName: targetStage.name,
        movedBy: null,
        note: null,
        fieldsSnapshot: { ...created.fields },
        movedAt: now,
      },
    ]);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.get(FILE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseUuidParam(params.fileId, "fileId", "file id");
    if ("response" in idRes) return idRes.response;

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const file = findFile(state, idRes.id);
    if (!file) return errorResponse(404, "FILE_NOT_FOUND", "File was not found in this office");
    return HttpResponse.json(file);
  }),

  http.patch(FILE_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseUuidParam(params.fileId, "fileId", "file id");
    if ("response" in idRes) return idRes.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = UpdateFileRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const commerce = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const file = findFile(state, idRes.id);
    if (!file) return errorResponse(404, "FILE_NOT_FOUND", "File was not found in this office");
    if (file.archivedAt !== null) {
      return errorResponse(409, "RECORD_ARCHIVED", "Archived files cannot be modified");
    }

    let nextClientId = file.clientId;
    let nextClientName = file.clientName;
    if (parsed.data.clientId !== undefined) {
      if (parsed.data.clientId === null) {
        nextClientId = null;
        nextClientName = null;
      } else {
        const client = commerce.customers.find((c) => c.id === parsed.data.clientId);
        if (!client) {
          return errorResponse(404, "CLIENT_NOT_FOUND", "Client was not found in this office");
        }
        if (client.status === "archived") {
          return errorResponse(409, "RECORD_ARCHIVED", "Cannot link a file to an archived client");
        }
        nextClientId = client.id;
        nextClientName = client.name;
      }
    }

    const incomingFields = parsed.data.fields;
    if (incomingFields) {
      const fieldErrors = validateCustomFieldValues(
        commerce.fieldDefinitions,
        "file",
        incomingFields,
        "fields",
        false
      );
      if (fieldErrors.length > 0) {
        return errorResponse(422, "VALIDATION_ERROR", "Request validation failed", fieldErrors);
      }
    }
    const mergedFields = incomingFields
      ? { ...file.fields, ...incomingFields }
      : { ...file.fields };

    const updated: FileDto = {
      ...file,
      title: parsed.data.title ?? file.title,
      clientId: nextClientId,
      clientName: nextClientName,
      fields: mergedFields,
      updatedAt: new Date().toISOString(),
    };
    state.files[state.files.findIndex((f) => f.id === file.id)] = updated;
    notifyMockDbChanged();
    return HttpResponse.json(updated);
  }),

  http.post(`${FILE_PATH}/move-stage`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseUuidParam(params.fileId, "fileId", "file id");
    if ("response" in idRes) return idRes.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = MoveFileStageRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const commerce = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const file = findFile(state, idRes.id);
    if (!file) return errorResponse(404, "FILE_NOT_FOUND", "File was not found in this office");
    if (file.archivedAt !== null) {
      return errorResponse(409, "RECORD_ARCHIVED", "Archived files cannot be modified");
    }
    if (file.lifecycle !== "open") {
      return errorResponse(409, "FILE_NOT_OPEN", `Cannot perform this action on a ${file.lifecycle} file`);
    }

    const targetStage = findActiveStage(state, parsed.data.toStageId);
    if (!targetStage) {
      return errorResponse(404, "STAGE_NOT_FOUND", "File stage was not found in this office");
    }
    if (file.stageId === targetStage.id) {
      return errorResponse(409, "INVALID_STAGE_TRANSITION", "File is already in the target stage");
    }

    const allowed = state.transitions.some(
      (t) => t.fromStageId === file.stageId && t.toStageId === targetStage.id
    );
    if (!allowed) {
      return errorResponse(
        409,
        "INVALID_STAGE_TRANSITION",
        "Transition between the current stage and target stage is not allowed"
      );
    }

    const incomingFields = parsed.data.fields;
    if (incomingFields) {
      const fieldErrors = validateCustomFieldValues(
        commerce.fieldDefinitions,
        "file",
        incomingFields,
        "fields",
        false
      );
      if (fieldErrors.length > 0) {
        return errorResponse(422, "VALIDATION_ERROR", "Request validation failed", fieldErrors);
      }
    }
    const nextFields = incomingFields ? { ...file.fields, ...incomingFields } : { ...file.fields };

    const requiredKeys = state.requiredFields
      .filter((rf) => rf.stageId === targetStage.id)
      .map((rf) => rf.fieldKey);
    const activeFileDefs = commerce.fieldDefinitions.filter(
      (d) => d.entity === "file" && d.retiredAt === null
    );
    const labelByKey = new Map(activeFileDefs.map((d) => [d.key, d.label]));
    const missing = requiredKeys.filter((k) => !isFieldValueFilled(nextFields[k]));
    if (missing.length > 0) {
      return errorResponse(
        422,
        "VALIDATION_ERROR",
        `Missing required fields for stage: ${missing.join(", ")}`,
        missing.map((key) => ({
          field: key,
          message: `${labelByKey.get(key) ?? key} (${key}) is required for this stage`,
          code: "REQUIRED_FOR_STAGE",
        }))
      );
    }

    const now = new Date().toISOString();
    const updated: FileDto = {
      ...file,
      stageId: targetStage.id,
      stageName: targetStage.name,
      fields: nextFields,
      updatedAt: now,
    };
    state.files[state.files.findIndex((f) => f.id === file.id)] = updated;
    const historyEntry: FileStageHistoryEntryDto = {
      id: uuidV7(),
      fileId: file.id,
      fromStageId: file.stageId,
      fromStageName: file.stageName,
      toStageId: targetStage.id,
      toStageName: targetStage.name,
      movedBy: null,
      note: parsed.data.note ?? null,
      fieldsSnapshot: nextFields,
      movedAt: now,
    };
    state.historyByFileId.set(file.id, [...(state.historyByFileId.get(file.id) ?? []), historyEntry]);
    notifyMockDbChanged();
    return HttpResponse.json(updated);
  }),
];
