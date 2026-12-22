import { HttpResponse, http } from "msw";
import { UuidV7Schema, type FileDto } from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { getOpsFilesOfficeState } from "../ops-files-state";

const OFFICE_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";
const FILE_PATH = `${OFFICE_BASE}/files/:fileId`;

function parseFileId(raw: unknown) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid file id", [
        { field: "fileId", message: "Expected a UUIDv7 file id" },
      ]),
    };
  }
  return { id: parsed.data };
}

export const opsFileLinkedHandlers = [
  http.post(`${FILE_PATH}/complete`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseFileId(params.fileId);
    if ("response" in idRes) return idRes.response;

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const file = state.files.find((f) => f.id === idRes.id);
    if (!file) return errorResponse(404, "FILE_NOT_FOUND", "File was not found in this office");
    if (file.archivedAt !== null) return errorResponse(409, "RECORD_ARCHIVED", "Archived files cannot be modified");
    if (file.lifecycle !== "open") return errorResponse(409, "FILE_NOT_OPEN", `Cannot perform this action on a ${file.lifecycle} file`);

    const now = new Date().toISOString();
    const updated: FileDto = { ...file, lifecycle: "completed", completedAt: now, updatedAt: now };
    state.files[state.files.findIndex((f) => f.id === file.id)] = updated;
    notifyMockDbChanged();
    return HttpResponse.json(updated);
  }),

  http.post(`${FILE_PATH}/cancel`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseFileId(params.fileId);
    if ("response" in idRes) return idRes.response;

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const file = state.files.find((f) => f.id === idRes.id);
    if (!file) return errorResponse(404, "FILE_NOT_FOUND", "File was not found in this office");
    if (file.archivedAt !== null) return errorResponse(409, "RECORD_ARCHIVED", "Archived files cannot be modified");
    if (file.lifecycle !== "open") return errorResponse(409, "FILE_NOT_OPEN", `Cannot perform this action on a ${file.lifecycle} file`);

    const now = new Date().toISOString();
    const updated: FileDto = { ...file, lifecycle: "cancelled", cancelledAt: now, updatedAt: now };
    state.files[state.files.findIndex((f) => f.id === file.id)] = updated;
    notifyMockDbChanged();
    return HttpResponse.json(updated);
  }),

  http.post(`${FILE_PATH}/archive`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseFileId(params.fileId);
    if ("response" in idRes) return idRes.response;

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const file = state.files.find((f) => f.id === idRes.id);
    if (!file) return errorResponse(404, "FILE_NOT_FOUND", "File was not found in this office");
    if (file.archivedAt !== null) return errorResponse(409, "RECORD_ARCHIVED", "File is already archived");
    if (file.lifecycle === "open") return errorResponse(409, "INVALID_LIFECYCLE_TRANSITION", "Only completed or cancelled files can be archived");

    const now = new Date().toISOString();
    const updated: FileDto = { ...file, archivedAt: now, updatedAt: now };
    state.files[state.files.findIndex((f) => f.id === file.id)] = updated;
    notifyMockDbChanged();
    return HttpResponse.json(updated);
  }),

  http.get(`${FILE_PATH}/history`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseFileId(params.fileId);
    if ("response" in idRes) return idRes.response;

    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const file = state.files.find((f) => f.id === idRes.id);
    if (!file) return errorResponse(404, "FILE_NOT_FOUND", "File was not found in this office");

    return HttpResponse.json({
      items: currentMockControls().empty ? [] : state.historyByFileId.get(file.id) ?? [],
    });
  }),
];
