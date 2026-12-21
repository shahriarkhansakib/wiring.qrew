import { HttpResponse, http } from "msw";
import {
  CreatePaymentMethodRequestSchema,
  RenamePaymentMethodRequestSchema,
  ReorderPaymentMethodsRequestSchema,
  UuidV7Schema,
  type PaymentMethodDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { getMockDb, notifyMockDbChanged } from "./db";
import { getFinancesOfficeState } from "./finances-state";
import { errorResponse, validationErrorResponse } from "./http";
import { currentMockControls } from "./inject";
import { resolveTenantAndOffice } from "./office-role-mappers";
import { parseJsonBody } from "./office-state";

const FINANCES_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId/finances";

function parseMethodIdParam(raw: unknown) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid payment method id", [
        { field: "methodId", message: "Expected a UUIDv7 payment method id" },
      ]),
    };
  }
  return { id: parsed.data };
}

export const paymentMethodHandlers = [
  http.get(`${FINANCES_BASE}/payment-methods`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const state = getFinancesOfficeState(db, tenantId, officeId);
    const items = currentMockControls().empty
      ? []
      : [...state.paymentMethods].sort((a, b) => a.sortOrder - b.sortOrder);

    return HttpResponse.json({ items });
  }),

  http.post(`${FINANCES_BASE}/payment-methods`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreatePaymentMethodRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const state = getFinancesOfficeState(db, tenantId, officeId);
    const nameLower = parsedBody.data.name.toLowerCase();
    if (state.paymentMethods.some((m) => m.name.toLowerCase() === nameLower)) {
      return errorResponse(409, "CONFLICT", "A payment method with this name already exists");
    }

    const maxOrder = state.paymentMethods.reduce((max, m) => Math.max(max, m.sortOrder), -1);
    const created: PaymentMethodDto = {
      id: uuidV7(),
      name: parsedBody.data.name,
      status: "active",
      sortOrder: maxOrder + 1,
    };
    state.paymentMethods.push(created);

    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.post(`${FINANCES_BASE}/payment-methods/reorder`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ReorderPaymentMethodsRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const state = getFinancesOfficeState(db, tenantId, officeId);
    const requestedIds = parsedBody.data.ids;

    if (requestedIds.length !== state.paymentMethods.length) {
      return errorResponse(422, "VALIDATION_ERROR", "Every payment method must be included once", [
        { field: "ids", message: "Include every payment method of the office once" },
      ]);
    }

    const byId = new Map(state.paymentMethods.map((m) => [m.id.toLowerCase(), m]));
    const reordered: PaymentMethodDto[] = [];
    for (let i = 0; i < requestedIds.length; i++) {
      const item = byId.get(requestedIds[i]!.toLowerCase());
      if (!item) {
        return errorResponse(422, "VALIDATION_ERROR", "Unknown payment method id in order", [
          { field: "ids", message: "Order contains an unknown payment method id" },
        ]);
      }
      item.sortOrder = i;
      reordered.push(item);
    }
    state.paymentMethods = reordered;

    notifyMockDbChanged();
    return HttpResponse.json({ items: [...state.paymentMethods] });
  }),

  http.patch(`${FINANCES_BASE}/payment-methods/:methodId`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedMethod = parseMethodIdParam(params.methodId);
    if ("response" in parsedMethod) return parsedMethod.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = RenamePaymentMethodRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const state = getFinancesOfficeState(db, tenantId, officeId);
    const method = state.paymentMethods.find(
      (m) => m.id.toLowerCase() === parsedMethod.id.toLowerCase()
    );
    if (!method) {
      return errorResponse(404, "PAYMENT_METHOD_NOT_FOUND", "Payment method not found");
    }
    if (method.status === "archived") {
      return errorResponse(409, "CONFLICT", "Archived payment methods cannot be renamed");
    }

    const nameLower = parsedBody.data.name.toLowerCase();
    if (
      state.paymentMethods.some(
        (m) => m.id !== method.id && m.name.toLowerCase() === nameLower
      )
    ) {
      return errorResponse(409, "CONFLICT", "A payment method with this name already exists");
    }

    method.name = parsedBody.data.name;
    notifyMockDbChanged();
    return HttpResponse.json(method);
  }),

  http.post(`${FINANCES_BASE}/payment-methods/:methodId/archive`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedMethod = parseMethodIdParam(params.methodId);
    if ("response" in parsedMethod) return parsedMethod.response;

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const state = getFinancesOfficeState(db, tenantId, officeId);
    const method = state.paymentMethods.find(
      (m) => m.id.toLowerCase() === parsedMethod.id.toLowerCase()
    );
    if (!method) {
      return errorResponse(404, "PAYMENT_METHOD_NOT_FOUND", "Payment method not found");
    }
    if (method.status === "archived") {
      return errorResponse(409, "CONFLICT", "Payment method is already archived");
    }

    method.status = "archived";
    notifyMockDbChanged();
    return HttpResponse.json(method);
  }),
];
