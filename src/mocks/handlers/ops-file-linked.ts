import { HttpResponse, http } from "msw";
import { ListPaymentsQuerySchema, UuidV7Schema, type FileDto } from "@/contracts";
import { ListExpensesQuerySchema, ListRequisitionsQuerySchema } from "@/contracts/qrew1/wallets";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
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

function paginateItems<T>(items: readonly T[], page: number, pageSize: number) {
  const totalItems = items.length;
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), meta: { page, pageSize, totalItems, totalPages } };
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

  http.get(`${OFFICE_BASE}/expenses`, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListExpensesQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      fileId: url.searchParams.get("fileId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { page, pageSize, fileId, status } = parsedQuery.data;
    if (currentMockControls().empty) {
      return HttpResponse.json({ items: [], meta: { page, pageSize, totalItems: 0, totalPages: 0 } });
    }
    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const filtered = state.expenses.filter(
      (e) => (!fileId || e.fileId === fileId) && (!status || e.status === status)
    );
    return HttpResponse.json(paginateItems(filtered, page, pageSize));
  }),

  http.get(`${OFFICE_BASE}/requisitions`, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListRequisitionsQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      fileId: url.searchParams.get("fileId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { page, pageSize, fileId, status } = parsedQuery.data;
    if (currentMockControls().empty) {
      return HttpResponse.json({ items: [], meta: { page, pageSize, totalItems: 0, totalPages: 0 } });
    }
    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const filtered = state.requisitions.filter(
      (r) => (!fileId || r.fileId === fileId) && (!status || r.status === status)
    );
    return HttpResponse.json(paginateItems(filtered, page, pageSize));
  }),

  http.get(`${OFFICE_BASE}/finances/payments`, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListPaymentsQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      fileId: url.searchParams.get("fileId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { page, pageSize, fileId, status } = parsedQuery.data;
    if (currentMockControls().empty) {
      return HttpResponse.json({
        items: [],
        meta: { page, pageSize, totalItems: 0, totalPages: 0 },
        totalMinor: 0,
      });
    }
    const state = getOpsFilesOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const filtered = state.payments.filter(
      (p) => (!fileId || p.fileId === fileId) && (!status || p.status === status)
    );
    const totalMinor = filtered
      .filter((p) => p.status === "recorded")
      .reduce((acc, p) => acc + p.amountMinor, 0);
    return HttpResponse.json({ ...paginateItems(filtered, page, pageSize), totalMinor });
  }),
];
