import { HttpResponse, http } from "msw";
import {
  AdjustStockRequestSchema,
  ListStockMovementsQuerySchema,
  MAX_STOCK,
  PaginationQuerySchema,
  ReceiveStockRequestSchema,
  UuidV7Schema,
  type LowStockVariantDto,
  type StockMovementDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { findVariantInState, getCommerceOfficeState } from "../commerce-products-state";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";

const OFFICE_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";
const ADJUST_STOCK_PATH = `${OFFICE_BASE}/commerce/variants/:variantId/stock/adjust`;
const RECEIVE_STOCK_PATH = `${OFFICE_BASE}/commerce/variants/:variantId/stock/receive`;
const MOVEMENTS_PATH = `${OFFICE_BASE}/commerce/stock/movements`;
const LOW_STOCK_PATH = `${OFFICE_BASE}/commerce/stock/low`;

function parseVariantId(raw: unknown) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid variant id", [
        { field: "variantId", message: "Expected a UUIDv7 variant id" },
      ]),
    };
  }
  return { id: parsed.data };
}

function pageMeta(page: number, pageSize: number, totalItems: number) {
  return {
    page,
    pageSize,
    totalItems,
    totalPages: Math.ceil(totalItems / pageSize),
  };
}

export const commerceStockHandlers = [
  http.post(ADJUST_STOCK_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseVariantId(params.variantId);
    if ("response" in idRes) return idRes.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = AdjustStockRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const match = findVariantInState(state, idRes.id);
    if (!match) return errorResponse(404, "VARIANT_NOT_FOUND", "Variant not found");

    const { product, variant } = match;
    if (product.status === "archived" || variant.status === "archived") {
      return errorResponse(409, "RECORD_ARCHIVED", "An archived record cannot be changed");
    }

    const { delta, note } = parsedBody.data;
    const nextStock = variant.stockOnHand + delta;
    if (nextStock > MAX_STOCK) {
      const message = `Stock cannot exceed ${MAX_STOCK}`;
      return errorResponse(422, "VALIDATION_ERROR", message, [{ field: "delta", message }]);
    }
    if (nextStock < 0) {
      return errorResponse(409, "INSUFFICIENT_STOCK", "Not enough stock for this change");
    }

    const now = new Date().toISOString();
    variant.stockOnHand = nextStock;
    variant.updatedAt = now;

    const movement: StockMovementDto = {
      id: uuidV7(),
      variantId: variant.id,
      productId: product.id,
      sku: variant.sku,
      delta,
      reason: "adjust",
      note,
      orderId: null,
      performedBy: null,
      stockAfter: nextStock,
      createdAt: now,
    };
    state.stockMovements.unshift(movement);
    notifyMockDbChanged();
    return HttpResponse.json(movement, { status: 201 });
  }),

  http.post(RECEIVE_STOCK_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseVariantId(params.variantId);
    if ("response" in idRes) return idRes.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ReceiveStockRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const match = findVariantInState(state, idRes.id);
    if (!match) return errorResponse(404, "VARIANT_NOT_FOUND", "Variant not found");

    const { product, variant } = match;
    if (product.status === "archived" || variant.status === "archived") {
      return errorResponse(409, "RECORD_ARCHIVED", "An archived record cannot be changed");
    }

    const { quantity, note } = parsedBody.data;
    const nextStock = variant.stockOnHand + quantity;
    if (nextStock > MAX_STOCK) {
      const message = `Stock cannot exceed ${MAX_STOCK}`;
      return errorResponse(422, "VALIDATION_ERROR", message, [{ field: "quantity", message }]);
    }

    const now = new Date().toISOString();
    variant.stockOnHand = nextStock;
    variant.updatedAt = now;

    const movement: StockMovementDto = {
      id: uuidV7(),
      variantId: variant.id,
      productId: product.id,
      sku: variant.sku,
      delta: quantity,
      reason: "receive",
      note: note ?? null,
      orderId: null,
      performedBy: null,
      stockAfter: nextStock,
      createdAt: now,
    };
    state.stockMovements.unshift(movement);
    notifyMockDbChanged();
    return HttpResponse.json(movement, { status: 201 });
  }),

  http.get(MOVEMENTS_PATH, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListStockMovementsQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      variantId: url.searchParams.get("variantId") ?? undefined,
      productId: url.searchParams.get("productId") ?? undefined,
      reason: url.searchParams.get("reason") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { page, pageSize, variantId, productId, reason } = parsedQuery.data;
    if (currentMockControls().empty) {
      return HttpResponse.json({
        items: [],
        meta: pageMeta(page, pageSize, 0),
      });
    }

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const filtered = state.stockMovements.filter((m) => {
      if (variantId && m.variantId !== variantId) return false;
      if (productId && m.productId !== productId) return false;
      if (reason && m.reason !== reason) return false;
      return true;
    });

    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      items: filtered.slice(start, start + pageSize),
      meta: pageMeta(page, pageSize, filtered.length),
    });
  }),

  http.get(LOW_STOCK_PATH, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = PaginationQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { page, pageSize } = parsedQuery.data;
    if (currentMockControls().empty) {
      return HttpResponse.json({
        items: [],
        meta: pageMeta(page, pageSize, 0),
      });
    }

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const lowVariants: LowStockVariantDto[] = [];
    for (const product of state.products) {
      if (product.status !== "active") continue;
      for (const variant of product.variants) {
        if (variant.status !== "active") continue;
        if (variant.stockOnHand <= variant.lowStockThreshold) {
          lowVariants.push({
            ...variant,
            productName: product.name,
          });
        }
      }
    }

    lowVariants.sort(
      (a, b) =>
        a.stockOnHand - a.lowStockThreshold - (b.stockOnHand - b.lowStockThreshold)
    );

    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      items: lowVariants.slice(start, start + pageSize),
      meta: pageMeta(page, pageSize, lowVariants.length),
    });
  }),
];
