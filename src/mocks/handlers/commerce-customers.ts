import { HttpResponse, http } from "msw";
import {
  CreateCustomerRequestSchema,
  ListCustomersQuerySchema,
  UpdateCustomerRequestSchema,
  UuidV7Schema,
  type CustomerDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { toCustomerDetailDto } from "../commerce-customers-state";
import {
  getCommerceOfficeState,
  validateCustomFieldValues,
} from "../commerce-products-state";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";

const OFFICE_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId/commerce";
const CUSTOMERS_PATH = `${OFFICE_BASE}/customers`;
const CUSTOMER_PATH = `${OFFICE_BASE}/customers/:customerId`;
const CUSTOMER_ARCHIVE_PATH = `${OFFICE_BASE}/customers/:customerId/archive`;

function parseCustomerId(raw: unknown) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid customer id", [
        { field: "customerId", message: "Expected a UUIDv7 customer id" },
      ]),
    };
  }
  return { id: parsed.data };
}

function cleanFieldValues(fields: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null && value !== undefined) {
      next[key] = value;
    }
  }
  return next;
}

function matchesSearch(customer: CustomerDto, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  if (customer.name.toLowerCase().includes(q)) return true;
  if (customer.email?.toLowerCase().includes(q)) return true;
  if (customer.phone) {
    const normalizedPhoneQuery = /^\+?[0-9\s().-]*[0-9][0-9\s().-]*$/.test(search.trim())
      ? search.trim().replace(/[\s().-]/g, "").toLowerCase()
      : q;
    if (customer.phone.toLowerCase().includes(normalizedPhoneQuery)) return true;
  }
  return false;
}

function hasActivePhoneConflict(
  customers: readonly CustomerDto[],
  phone: string | null,
  excludeCustomerId?: string
): boolean {
  if (!phone) return false;
  return customers.some(
    (c) => c.status === "active" && c.id !== excludeCustomerId && c.phone === phone
  );
}

const PHONE_CONFLICT_MESSAGE = "An active customer of this office already has that phone number";

export const commerceCustomerHandlers = [
  http.get(CUSTOMERS_PATH, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListCustomersQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { page, pageSize, search, status } = parsedQuery.data;
    if (currentMockControls().empty) {
      return HttpResponse.json({
        items: [],
        meta: { page, pageSize, totalItems: 0, totalPages: 0 },
      });
    }

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const filtered = state.customers.filter((c) => {
      if (c.status !== status) return false;
      if (search && !matchesSearch(c, search)) return false;
      return true;
    });

    const totalItems = filtered.length;
    const totalPages = Math.ceil(totalItems / pageSize);
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize);

    return HttpResponse.json({
      items,
      meta: { page, pageSize, totalItems, totalPages },
    });
  }),

  http.get(CUSTOMER_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseCustomerId(params.customerId);
    if ("response" in idRes) return idRes.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const customer = state.customers.find((c) => c.id === idRes.id);
    if (!customer) return errorResponse(404, "CUSTOMER_NOT_FOUND", "Customer not found");

    return HttpResponse.json(toCustomerDetailDto(db, resolved.officeRecord.id, customer));
  }),

  http.post(CUSTOMERS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateCustomerRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const { name, phone, email, fields } = parsedBody.data;

    const fieldDetails = validateCustomFieldValues(
      state.fieldDefinitions,
      "customer",
      fields,
      "fields",
      true
    );
    if (fieldDetails.length > 0) {
      return errorResponse(422, "VALIDATION_ERROR", fieldDetails[0]!.message, fieldDetails);
    }

    if (hasActivePhoneConflict(state.customers, phone)) {
      return errorResponse(409, "CUSTOMER_PHONE_TAKEN", PHONE_CONFLICT_MESSAGE, [
        { field: "phone", message: PHONE_CONFLICT_MESSAGE },
      ]);
    }

    const now = new Date().toISOString();
    const created: CustomerDto = {
      id: uuidV7(),
      tenantId: resolved.tenantId,
      officeId: resolved.officeRecord.id,
      name,
      phone,
      email,
      fields: cleanFieldValues(fields),
      status: "active",
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    state.customers.unshift(created);
    notifyMockDbChanged();
    return HttpResponse.json(toCustomerDetailDto(db, resolved.officeRecord.id, created), {
      status: 201,
    });
  }),

  http.patch(CUSTOMER_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseCustomerId(params.customerId);
    if ("response" in idRes) return idRes.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateCustomerRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const customer = state.customers.find((c) => c.id === idRes.id);
    if (!customer) return errorResponse(404, "CUSTOMER_NOT_FOUND", "Customer not found");
    if (customer.status === "archived") {
      return errorResponse(409, "RECORD_ARCHIVED", "An archived record cannot be changed");
    }

    const changes = parsedBody.data;
    if (changes.fields) {
      const mergedFields = { ...customer.fields, ...changes.fields };
      const fieldDetails = validateCustomFieldValues(
        state.fieldDefinitions,
        "customer",
        mergedFields,
        "fields",
        true
      );
      if (fieldDetails.length > 0) {
        return errorResponse(422, "VALIDATION_ERROR", fieldDetails[0]!.message, fieldDetails);
      }
      customer.fields = cleanFieldValues(mergedFields);
    }

    if (changes.phone !== undefined) {
      if (hasActivePhoneConflict(state.customers, changes.phone, customer.id)) {
        return errorResponse(409, "CUSTOMER_PHONE_TAKEN", PHONE_CONFLICT_MESSAGE, [
          { field: "phone", message: PHONE_CONFLICT_MESSAGE },
        ]);
      }
      customer.phone = changes.phone;
    }

    if (changes.name !== undefined) customer.name = changes.name;
    if (changes.email !== undefined) customer.email = changes.email;
    customer.updatedAt = new Date().toISOString();

    notifyMockDbChanged();
    return HttpResponse.json(toCustomerDetailDto(db, resolved.officeRecord.id, customer));
  }),

  http.post(CUSTOMER_ARCHIVE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseCustomerId(params.customerId);
    if ("response" in idRes) return idRes.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const customer = state.customers.find((c) => c.id === idRes.id);
    if (!customer) return errorResponse(404, "CUSTOMER_NOT_FOUND", "Customer not found");

    if (customer.status !== "archived") {
      const now = new Date().toISOString();
      customer.status = "archived";
      customer.archivedAt = now;
      customer.updatedAt = now;
      notifyMockDbChanged();
    }

    return HttpResponse.json(toCustomerDetailDto(db, resolved.officeRecord.id, customer));
  }),
];
