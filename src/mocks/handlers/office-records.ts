import { HttpResponse, http } from "msw";
import {
  ArchiveOfficeClientRequestSchema,
  OFFICE_ERROR_CODES as CODES,
  CreateOfficeClientRequestSchema,
  ListOfficeClientsQuerySchema,
  ListOfficeStaffsQuerySchema,
  OfficeClientRouteParamsSchema,
  OfficeStaffRouteParamsSchema,
  UpdateOfficeClientRequestSchema,
  UpdateOfficeStaffRequestSchema,
  validateOfficeConfiguredFields,
  type OfficeClientDto,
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

const OFFICE_BASE = "*/api/v1/offices/:officeId";

export const officeRecordHandlers = [
  http.get(`${OFFICE_BASE}/clients`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListOfficeClientsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { lifecycleStatus, search, page, pageSize } = parsedQuery.data;
    let items = currentMockControls().empty ? [] : [...resolved.state.clients];
    if (lifecycleStatus) items = items.filter((c) => c.lifecycleStatus === lifecycleStatus);
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
      );
    }
    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),

  http.post(`${OFFICE_BASE}/clients`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateOfficeClientRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { state } = resolved;
    const fieldRules = getOfficePageFields(db, state.officeId, "customers");
    const fieldCheck = validateOfficeConfiguredFields(parsedBody.data.fields ?? {}, fieldRules);
    if (!fieldCheck.valid) {
      return errorResponse(422, CODES.validationError, "Request validation failed", fieldCheck.details);
    }

    const now = nowIso();
    const created: OfficeClientDto = {
      id: newUuidV7(),
      officeId: state.officeId,
      code: parsedBody.data.code ?? `CLI-${String(state.seq.client++).padStart(3, "0")}`,
      name: parsedBody.data.name,
      lifecycleStatus: "active",
      fields: fieldCheck.data ?? {},
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };

    state.clients.unshift(created);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.patch(`${OFFICE_BASE}/clients/:clientId`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeClientRouteParamsSchema.safeParse({
      officeId: params.officeId,
      clientId: params.clientId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const client = resolved.state.clients.find(
      (c) => c.id.toLowerCase() === parsedParams.data.clientId.toLowerCase()
    );
    if (!client) return errorResponse(404, CODES.clientNotFound, "Office client not found");
    if (client.lifecycleStatus === "archived") {
      return errorResponse(409, CODES.recordArchived, "Archived clients are read-only");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeClientRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.fields !== undefined) {
      const fieldRules = getOfficePageFields(db, resolved.state.officeId, "customers");
      const fieldCheck = validateOfficeConfiguredFields(parsedBody.data.fields, fieldRules, {
        partial: true,
      });
      if (!fieldCheck.valid) {
        return errorResponse(422, CODES.validationError, "Request validation failed", fieldCheck.details);
      }
      client.fields = { ...client.fields, ...(fieldCheck.data ?? {}) };
    }

    if (parsedBody.data.name !== undefined) client.name = parsedBody.data.name;
    client.updatedAt = nowIso();
    notifyMockDbChanged();
    return HttpResponse.json(client);
  }),

  http.post(`${OFFICE_BASE}/clients/:clientId/archive`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeClientRouteParamsSchema.safeParse({
      officeId: params.officeId,
      clientId: params.clientId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const client = resolved.state.clients.find(
      (c) => c.id.toLowerCase() === parsedParams.data.clientId.toLowerCase()
    );
    if (!client) return errorResponse(404, CODES.clientNotFound, "Office client not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ArchiveOfficeClientRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const now = nowIso();
    client.lifecycleStatus = parsedBody.data.archived ? "archived" : "active";
    client.archivedAt = parsedBody.data.archived ? now : null;
    client.updatedAt = now;
    notifyMockDbChanged();
    return HttpResponse.json(client);
  }),

  http.get(`${OFFICE_BASE}/staffs`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListOfficeStaffsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { staffStatus, officeRole, search, page, pageSize } = parsedQuery.data;
    let items = currentMockControls().empty ? [] : [...resolved.state.staffs];
    if (staffStatus) items = items.filter((s) => s.staffStatus === staffStatus);
    if (officeRole) items = items.filter((s) => s.officeRole.toLowerCase() === officeRole.toLowerCase());
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.staffCode.toLowerCase().includes(q)
      );
    }
    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),

  http.patch(`${OFFICE_BASE}/staffs/:staffId`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeStaffRouteParamsSchema.safeParse({
      officeId: params.officeId,
      staffId: params.staffId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const staff = resolved.state.staffs.find(
      (s) => s.id.toLowerCase() === parsedParams.data.staffId.toLowerCase()
    );
    if (!staff) return errorResponse(404, CODES.staffNotFound, "Office staff assignment not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeStaffRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.fields !== undefined) {
      const fieldRules = getOfficePageFields(db, resolved.state.officeId, "staffs");
      const fieldCheck = validateOfficeConfiguredFields(parsedBody.data.fields, fieldRules, {
        partial: true,
      });
      if (!fieldCheck.valid) {
        return errorResponse(422, CODES.validationError, "Request validation failed", fieldCheck.details);
      }
      staff.fields = { ...staff.fields, ...(fieldCheck.data ?? {}) };
    }

    const now = nowIso();
    if (parsedBody.data.officeRole !== undefined) staff.officeRole = parsedBody.data.officeRole;
    if (parsedBody.data.staffStatus !== undefined) staff.staffStatus = parsedBody.data.staffStatus;
    staff.updatedAt = now;

    const wallet = resolved.state.wallets.find(
      (w) => w.userId.toLowerCase() === staff.userId.toLowerCase()
    );
    if (wallet) {
      wallet.officeRole = staff.officeRole;
      wallet.staffStatus = staff.staffStatus;
      wallet.updatedAt = now;
    }

    notifyMockDbChanged();
    return HttpResponse.json(staff);
  }),
];
