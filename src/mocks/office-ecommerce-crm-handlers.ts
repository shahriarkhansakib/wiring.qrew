import { HttpResponse, http } from "msw";
import {
  ArchiveEcommerceRecordRequestSchema,
  CreateEcommerceCustomerRequestSchema,
  CreateEcommerceSupplierRequestSchema,
  EcommerceCustomerRouteParamsSchema,
  EcommerceSupplierRouteParamsSchema,
  ListEcommerceCustomersQuerySchema,
  ListEcommerceSuppliersQuerySchema,
  OFFICE_ERROR_CODES as CODES,
  UpdateEcommerceCustomerRequestSchema,
  UpdateEcommerceSupplierRequestSchema,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "./db";
import { errorResponse, validationErrorResponse } from "./http";
import { currentMockControls } from "./inject";
import {
  createEcommerceCustomer,
  createEcommerceSupplier,
  updateEcommerceCustomer,
  updateEcommerceSupplier,
} from "./office-ecommerce-crm-ops";
import { nowIso, paginate, parseJsonBody, resolveOffice, searchParams } from "./office-state";

const BASE = "*/api/v1/offices/:officeId/ecommerce";

export const officeEcommerceCrmHandlers = [
  http.get(`${BASE}/customers`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const parsedQuery = ListEcommerceCustomersQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);
    if (currentMockControls().empty) return HttpResponse.json(paginate([], parsedQuery.data));

    const { lifecycleStatus, search } = parsedQuery.data;
    const q = search?.toLowerCase() ?? "";
    const filtered = resolved.state.ecommerce.customers.filter((c) => {
      if (lifecycleStatus && c.lifecycleStatus !== lifecycleStatus) return false;
      if (q && !`${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return HttpResponse.json(paginate(filtered, parsedQuery.data));
  }),

  http.post(`${BASE}/customers`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = CreateEcommerceCustomerRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    return createEcommerceCustomer(db, resolved.state, parsed.data);
  }),

  http.patch(`${BASE}/customers/:customerId`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceCustomerRouteParamsSchema.safeParse({
      officeId: params.officeId,
      customerId: params.customerId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateEcommerceCustomerRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    return updateEcommerceCustomer(db, resolved.state, routeCheck.data.customerId, parsed.data);
  }),

  http.post(`${BASE}/customers/:customerId/archive`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceCustomerRouteParamsSchema.safeParse({
      officeId: params.officeId,
      customerId: params.customerId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = ArchiveEcommerceRecordRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const customer = resolved.state.ecommerce.customers.find(
      (c) => c.id === routeCheck.data.customerId
    );
    if (!customer) return errorResponse(404, CODES.customerNotFound, "Customer not found");
    const now = nowIso();
    customer.lifecycleStatus = parsed.data.archived ? "archived" : "active";
    customer.archivedAt = parsed.data.archived ? now : null;
    customer.updatedAt = now;
    notifyMockDbChanged();
    return HttpResponse.json(customer);
  }),

  http.get(`${BASE}/suppliers`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const parsedQuery = ListEcommerceSuppliersQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);
    if (currentMockControls().empty) return HttpResponse.json(paginate([], parsedQuery.data));

    const { lifecycleStatus, status, search } = parsedQuery.data;
    const q = search?.toLowerCase() ?? "";
    const filtered = resolved.state.ecommerce.suppliers.filter((s) => {
      if (lifecycleStatus && s.lifecycleStatus !== lifecycleStatus) return false;
      if (status && s.status !== status) return false;
      if (q && !`${s.name} ${s.contactPerson} ${s.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return HttpResponse.json(paginate(filtered, parsedQuery.data));
  }),

  http.post(`${BASE}/suppliers`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = CreateEcommerceSupplierRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    return createEcommerceSupplier(db, resolved.state, parsed.data);
  }),

  http.patch(`${BASE}/suppliers/:supplierId`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceSupplierRouteParamsSchema.safeParse({
      officeId: params.officeId,
      supplierId: params.supplierId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateEcommerceSupplierRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    return updateEcommerceSupplier(db, resolved.state, routeCheck.data.supplierId, parsed.data);
  }),

  http.post(`${BASE}/suppliers/:supplierId/archive`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceSupplierRouteParamsSchema.safeParse({
      officeId: params.officeId,
      supplierId: params.supplierId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = ArchiveEcommerceRecordRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const supplier = resolved.state.ecommerce.suppliers.find(
      (s) => s.id === routeCheck.data.supplierId
    );
    if (!supplier) return errorResponse(404, CODES.supplierNotFound, "Supplier not found");
    const now = nowIso();
    supplier.lifecycleStatus = parsed.data.archived ? "archived" : "active";
    supplier.archivedAt = parsed.data.archived ? now : null;
    supplier.updatedAt = now;
    notifyMockDbChanged();
    return HttpResponse.json(supplier);
  }),
];
