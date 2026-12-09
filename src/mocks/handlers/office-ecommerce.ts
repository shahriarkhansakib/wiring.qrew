import { HttpResponse, http } from "msw";
import {
  AdjustStockRequestSchema,
  ArchiveEcommerceRecordRequestSchema,
  CreateEcommerceCustomerRequestSchema,
  CreateEcommerceOrderRequestSchema,
  CreateEcommerceProductRequestSchema,
  CreateEcommerceSupplierRequestSchema,
  EcommerceCustomerRouteParamsSchema,
  EcommerceOrderRouteParamsSchema,
  EcommerceProductRouteParamsSchema,
  EcommerceReviewRouteParamsSchema,
  EcommerceSupplierRouteParamsSchema,
  ListEcommerceCustomersQuerySchema,
  ListEcommerceOrdersQuerySchema,
  ListEcommerceProductsQuerySchema,
  ListEcommerceReviewsQuerySchema,
  ListEcommerceSuppliersQuerySchema,
  ListStockMovementsQuerySchema,
  MAX_PRODUCT_IMAGE_BYTES,
  OFFICE_ERROR_CODES as CODES,
  PresignProductImageRequestSchema,
  UpdateEcommerceCustomerRequestSchema,
  UpdateEcommerceOrderFieldsRequestSchema,
  UpdateEcommerceOrderStatusRequestSchema,
  UpdateEcommerceProductRequestSchema,
  UpdateEcommerceReviewStatusRequestSchema,
  UpdateEcommerceSupplierRequestSchema,
  UuidV7Schema,
  type PresignProductImageResponse,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  adjustEcommerceStock,
  createEcommerceCustomer,
  createEcommerceOrder,
  createEcommerceProduct,
  createEcommerceSupplier,
  updateEcommerceCustomer,
  updateEcommerceProduct,
  updateEcommerceSupplier,
  validateEcommerceFields,
} from "../office-ecommerce-ops";
import { applyOrderStatusTransition, productStockBucket } from "../office-ecommerce-state";
import {
  newUuidV7,
  nowIso,
  paginate,
  parseJsonBody,
  resolveActor,
  resolveOffice,
  searchParams,
} from "../office-state";

const BASE = "*/api/v1/offices/:officeId/ecommerce";

export const officeEcommerceHandlers = [
  // ---- Presigned Product Image Upload ----
  http.post(`${BASE}/media/presign`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = PresignProductImageRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const id = newUuidV7();
    const safeName = parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const objectKey = `offices/${resolved.state.officeId}/products/${id}-${safeName}`;
    const origin = new URL(request.url).origin;
    const uploadUrl = `${origin}/api/v1/offices/${resolved.state.officeId}/ecommerce/media/upload/${id}`;
    const assetUrl = `/api/v1/offices/${resolved.state.officeId}/ecommerce/media/${id}`;
    resolved.state.ecommerce.media.set(id, {
      id,
      objectKey,
      fileName: parsed.data.fileName,
      mimeType: parsed.data.mimeType,
      sizeBytes: parsed.data.sizeBytes,
      assetUrl,
      uploaded: false,
      bytes: null,
      uploadedAt: null,
    });

    const payload: PresignProductImageResponse = {
      id,
      objectKey,
      uploadUrl,
      assetUrl,
      method: "PUT",
      headers: { "Content-Type": parsed.data.mimeType },
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    };
    return HttpResponse.json(payload, { status: 201 });
  }),

  http.put(`${BASE}/media/upload/:mediaId`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const idCheck = UuidV7Schema.safeParse(params.mediaId);
    if (!idCheck.success) return validationErrorResponse(idCheck.error);
    const entry = resolved.state.ecommerce.media.get(idCheck.data);
    if (!entry) return errorResponse(404, CODES.mediaNotFound, "Presigned upload not found");

    const bytes = await request.arrayBuffer();
    if (bytes.byteLength <= 0 || bytes.byteLength > MAX_PRODUCT_IMAGE_BYTES) {
      return errorResponse(422, CODES.validationError, "Image must be between 1 byte and 2 MB", [
        { field: "file", message: "Image exceeds 2 MB size cap" },
      ]);
    }
    entry.bytes = bytes;
    entry.sizeBytes = bytes.byteLength;
    entry.uploaded = true;
    entry.uploadedAt = nowIso();
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${BASE}/media/:mediaId`, ({ params }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const idCheck = UuidV7Schema.safeParse(params.mediaId);
    if (!idCheck.success) return validationErrorResponse(idCheck.error);
    const entry = resolved.state.ecommerce.media.get(idCheck.data);
    if (!entry || !entry.uploaded || !entry.bytes) {
      return errorResponse(404, CODES.mediaNotFound, "Image not found");
    }
    return new HttpResponse(entry.bytes, {
      status: 200,
      headers: { "Content-Type": entry.mimeType },
    });
  }),

  // ---- Products & Stock ----
  http.get(`${BASE}/products`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const parsedQuery = ListEcommerceProductsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);
    if (currentMockControls().empty) return HttpResponse.json(paginate([], parsedQuery.data));

    const { lifecycleStatus, category, stockStatus, search } = parsedQuery.data;
    const q = search?.toLowerCase() ?? "";
    const filtered = resolved.state.ecommerce.products.filter((p) => {
      if (lifecycleStatus && p.lifecycleStatus !== lifecycleStatus) return false;
      if (category && p.category !== category) return false;
      if (stockStatus && productStockBucket(p) !== stockStatus) return false;
      if (q && !`${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return HttpResponse.json(paginate(filtered, parsedQuery.data));
  }),

  http.post(`${BASE}/products`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = CreateEcommerceProductRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const actor = resolveActor(request, resolved.state);
    return createEcommerceProduct(db, resolved.state, parsed.data, actor.name);
  }),

  http.patch(`${BASE}/products/:productId`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceProductRouteParamsSchema.safeParse({
      officeId: params.officeId,
      productId: params.productId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateEcommerceProductRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    return updateEcommerceProduct(db, resolved.state, routeCheck.data.productId, parsed.data);
  }),

  http.post(`${BASE}/products/:productId/archive`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceProductRouteParamsSchema.safeParse({
      officeId: params.officeId,
      productId: params.productId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = ArchiveEcommerceRecordRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const product = resolved.state.ecommerce.products.find((p) => p.id === routeCheck.data.productId);
    if (!product) return errorResponse(404, CODES.productNotFound, "Product not found");
    const now = nowIso();
    product.lifecycleStatus = parsed.data.archived ? "archived" : "active";
    product.archivedAt = parsed.data.archived ? now : null;
    product.updatedAt = now;
    notifyMockDbChanged();
    return HttpResponse.json(product);
  }),

  http.post(`${BASE}/products/:productId/stock`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceProductRouteParamsSchema.safeParse({
      officeId: params.officeId,
      productId: params.productId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = AdjustStockRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const actor = resolveActor(request, resolved.state);
    return adjustEcommerceStock(resolved.state, routeCheck.data.productId, parsed.data, actor.name);
  }),

  http.get(`${BASE}/stock-movements`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const parsedQuery = ListStockMovementsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);
    if (currentMockControls().empty) return HttpResponse.json(paginate([], parsedQuery.data));

    const { productId, search } = parsedQuery.data;
    const q = search?.toLowerCase() ?? "";
    const filtered = resolved.state.ecommerce.stockMovements.filter((m) => {
      if (productId && m.productId !== productId) return false;
      if (q && !`${m.productName} ${m.sku} ${m.reason} ${m.referenceNumber}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return HttpResponse.json(paginate(filtered, parsedQuery.data));
  }),

  // ---- Orders & Reviews ----
  http.get(`${BASE}/orders`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const parsedQuery = ListEcommerceOrdersQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);
    if (currentMockControls().empty) return HttpResponse.json(paginate([], parsedQuery.data));

    const { status, search } = parsedQuery.data;
    const q = search?.toLowerCase() ?? "";
    const filtered = resolved.state.ecommerce.orders.filter((o) => {
      if (status && o.status !== status) return false;
      if (q && !`${o.orderCode} ${o.customerName} ${o.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
    return HttpResponse.json(paginate(filtered, parsedQuery.data));
  }),

  http.post(`${BASE}/orders`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = CreateEcommerceOrderRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const actor = resolveActor(request, resolved.state);
    return createEcommerceOrder(db, resolved.state, parsed.data, actor.name);
  }),

  http.post(`${BASE}/orders/:orderId/status`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceOrderRouteParamsSchema.safeParse({
      officeId: params.officeId,
      orderId: params.orderId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateEcommerceOrderStatusRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const order = resolved.state.ecommerce.orders.find((o) => o.id === routeCheck.data.orderId);
    if (!order) return errorResponse(404, CODES.orderNotFound, "Order not found");

    const actor = resolveActor(request, resolved.state);
    const res = applyOrderStatusTransition(
      resolved.state.ecommerce,
      order,
      parsed.data.status,
      actor.name,
      nowIso(),
      newUuidV7
    );
    if (!res.ok) {
      return errorResponse(res.code === "OFFICE_PRODUCT_NOT_FOUND" ? 404 : 409, res.code, res.message);
    }
    notifyMockDbChanged();
    return HttpResponse.json(order);
  }),

  http.patch(`${BASE}/orders/:orderId/fields`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceOrderRouteParamsSchema.safeParse({
      officeId: params.officeId,
      orderId: params.orderId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateEcommerceOrderFieldsRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const order = resolved.state.ecommerce.orders.find((o) => o.id === routeCheck.data.orderId);
    if (!order) return errorResponse(404, CODES.orderNotFound, "Order not found");
    const fieldsCheck = validateEcommerceFields(db, resolved.state.officeId, "orders", parsed.data.fields, true);
    if (!fieldsCheck.ok) return fieldsCheck.response;
    order.fields = { ...order.fields, ...fieldsCheck.data };
    order.updatedAt = nowIso();
    notifyMockDbChanged();
    return HttpResponse.json(order);
  }),

  http.get(`${BASE}/reviews`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const parsedQuery = ListEcommerceReviewsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);
    if (currentMockControls().empty) return HttpResponse.json(paginate([], parsedQuery.data));

    const { productId } = parsedQuery.data;
    const filtered = productId
      ? resolved.state.ecommerce.reviews.filter((r) => r.productId === productId)
      : resolved.state.ecommerce.reviews;
    return HttpResponse.json(paginate(filtered, parsedQuery.data));
  }),

  http.patch(`${BASE}/reviews/:reviewId`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;
    const routeCheck = EcommerceReviewRouteParamsSchema.safeParse({
      officeId: params.officeId,
      reviewId: params.reviewId,
    });
    if (!routeCheck.success) return validationErrorResponse(routeCheck.error);
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateEcommerceReviewStatusRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const review = resolved.state.ecommerce.reviews.find((r) => r.id === routeCheck.data.reviewId);
    if (!review) return errorResponse(404, CODES.reviewNotFound, "Review not found");
    review.status = parsed.data.status;
    notifyMockDbChanged();
    return HttpResponse.json(review);
  }),

  // ---- Customers & Suppliers (soft-archive only) ----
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
