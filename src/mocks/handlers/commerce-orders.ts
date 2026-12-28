import { HttpResponse, http } from "msw";
import {
  CancelOrderRequestSchema,
  CreateOrderRequestSchema,
  IdempotencyKeySchema,
  ListOrdersQuerySchema,
  MAX_STOCK,
  UpdateOrderStatusRequestSchema,
  UuidV7Schema,
  type OrderDetailDto,
  type OrderItemDto,
  type ProductDetailDto,
  type ProductVariantDto,
  type StockMovementDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import {
  DEFAULT_ORDER_CURRENCY,
  isOrderCancellable,
  isValidNextOrderStatus,
  matchesOrderSearch,
  mergeCreateOrderItems,
  orderDisplayNumber,
  orderPageMeta,
  stableOrderRequestHash,
  stripOrderItems,
} from "../commerce-orders-state";
import { findVariantInState, getCommerceOfficeState } from "../commerce-products-state";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";

const OFFICE_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";
const ORDERS_PATH = `${OFFICE_BASE}/commerce/orders`;
const ORDER_PATH = `${ORDERS_PATH}/:orderId`;
const ORDER_STATUS_PATH = `${ORDER_PATH}/status`;
const ORDER_CANCEL_PATH = `${ORDER_PATH}/cancel`;

function parseOrderId(raw: unknown) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid order id", [
        { field: "orderId", message: "Expected a UUIDv7 order id" },
      ]),
    };
  }
  return { id: parsed.data };
}

export const commerceOrderHandlers = [
  http.get(ORDERS_PATH, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListOrdersQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      source: url.searchParams.get("source") ?? undefined,
      customerId: url.searchParams.get("customerId") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { page, pageSize, status, source, customerId, from, to, search } = parsedQuery.data;
    if (currentMockControls().empty) {
      return HttpResponse.json({
        items: [],
        meta: orderPageMeta(page, pageSize, 0),
      });
    }

    const fromMs = from ? Date.parse(from) : null;
    const toMs = to ? Date.parse(to) : null;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const filtered = state.orders.filter((order) => {
      if (status && order.status !== status) return false;
      if (source && order.source !== source) return false;
      if (customerId && order.customerId !== customerId) return false;
      const createdMs = Date.parse(order.createdAt);
      if (fromMs !== null && createdMs < fromMs) return false;
      if (toMs !== null && createdMs > toMs) return false;
      if (search && !matchesOrderSearch(order, search)) return false;
      return true;
    });

    const start = (page - 1) * pageSize;
    return HttpResponse.json({
      items: filtered.slice(start, start + pageSize).map(stripOrderItems),
      meta: orderPageMeta(page, pageSize, filtered.length),
    });
  }),

  http.get(ORDER_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseOrderId(params.orderId);
    if ("response" in idRes) return idRes.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const order = state.orders.find((o) => o.id === idRes.id);
    if (!order) return errorResponse(404, "ORDER_NOT_FOUND", "Order not found");

    return HttpResponse.json(order);
  }),

  http.post(ORDERS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const rawKey = request.headers.get("Idempotency-Key");
    if (!rawKey) {
      return errorResponse(422, "VALIDATION_ERROR", "Idempotency-Key header is required", [
        { field: "Idempotency-Key", message: "Idempotency-Key header is required" },
      ]);
    }
    const parsedKey = IdempotencyKeySchema.safeParse(rawKey);
    if (!parsedKey.success) {
      const message = parsedKey.error.issues[0]?.message ?? "Invalid Idempotency-Key header";
      return errorResponse(422, "VALIDATION_ERROR", message, [
        { field: "Idempotency-Key", message },
      ]);
    }
    const idempotencyKey = parsedKey.data;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateOrderRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const requestHash = stableOrderRequestHash(parsedBody.data);

    const existingKey = state.orderIdempotencyKeys.get(idempotencyKey);
    if (existingKey) {
      if (existingKey.requestHash !== requestHash) {
        return errorResponse(
          409,
          "IDEMPOTENCY_KEY_REUSED",
          "This Idempotency-Key was already used for a different order request"
        );
      }
      return HttpResponse.json(existingKey.responseBody, { status: existingKey.responseStatus });
    }

    const { customerId, items: rawItems, shippingAddress, note, discountMinor, deliveryFeeMinor } =
      parsedBody.data;

    const customer = state.customers.find((c) => c.id === customerId);
    if (!customer) return errorResponse(404, "CUSTOMER_NOT_FOUND", "Customer not found");
    if (customer.status === "archived") {
      return errorResponse(409, "RECORD_ARCHIVED", "An archived customer cannot place orders");
    }

    const mergedLines = mergeCreateOrderItems(rawItems);
    const resolvedLines: Array<{
      readonly index: number;
      readonly quantity: number;
      readonly product: ProductDetailDto;
      readonly variant: ProductVariantDto;
    }> = [];

    for (const line of mergedLines) {
      const match = findVariantInState(state, line.variantId);
      if (!match) return errorResponse(404, "VARIANT_NOT_FOUND", "Variant not found");
      if (match.product.status === "archived" || match.variant.status === "archived") {
        return errorResponse(409, "RECORD_ARCHIVED", "An archived variant cannot be sold");
      }
      resolvedLines.push({
        index: line.index,
        quantity: line.quantity,
        product: match.product,
        variant: match.variant,
      });
    }

    const shortLines = resolvedLines.filter((line) => line.quantity > line.variant.stockOnHand);
    if (shortLines.length > 0) {
      return errorResponse(
        409,
        "INSUFFICIENT_STOCK",
        "Not enough stock for this order",
        shortLines.map((line) => ({
          field: `items.${line.index}.quantity`,
          message: `Only ${line.variant.stockOnHand} of ${line.variant.sku} left`,
          code: "insufficient_stock",
        }))
      );
    }

    const subtotalMinor = resolvedLines.reduce(
      (sum, line) => sum + line.variant.priceMinor * line.quantity,
      0
    );
    if (discountMinor > subtotalMinor) {
      const message = "Discount cannot exceed the subtotal";
      return errorResponse(422, "VALIDATION_ERROR", message, [
        { field: "discountMinor", message },
      ]);
    }

    // `deliveryFeeMinor` is optional in qrew1; the mock has no per-office default fee yet, so omitted means 0 (backend: confirm the real default).
    const deliveryFee = deliveryFeeMinor ?? 0;
    const totalMinor = subtotalMinor - discountMinor + deliveryFee;
    const now = new Date().toISOString();
    const orderId = uuidV7();
    const orderNumber = state.nextOrderNumber;
    state.nextOrderNumber += 1;

    const orderItems: OrderItemDto[] = resolvedLines.map((line) => {
      const nextStock = line.variant.stockOnHand - line.quantity;
      line.variant.stockOnHand = nextStock;
      line.variant.updatedAt = now;

      const movement: StockMovementDto = {
        id: uuidV7(),
        variantId: line.variant.id,
        productId: line.product.id,
        sku: line.variant.sku,
        delta: -line.quantity,
        reason: "order",
        note: `Order #${orderNumber}`,
        orderId,
        performedBy: null,
        stockAfter: nextStock,
        createdAt: now,
      };
      state.stockMovements.unshift(movement);

      return {
        id: uuidV7(),
        variantId: line.variant.id,
        productName: line.product.name,
        sku: line.variant.sku,
        options: { ...line.variant.options },
        fieldsSnapshot: {
          product: { ...line.product.fields },
          variant: { ...line.variant.fields },
        },
        quantity: line.quantity,
        unitPriceMinor: line.variant.priceMinor,
        lineTotalMinor: line.variant.priceMinor * line.quantity,
      };
    });

    const created: OrderDetailDto = {
      id: orderId,
      tenantId: resolved.tenantId,
      officeId: resolved.officeRecord.id,
      number: orderNumber,
      displayNumber: orderDisplayNumber(orderNumber),
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      shippingAddress,
      note,
      status: "pending",
      subtotalMinor,
      discountMinor,
      deliveryFeeMinor: deliveryFee,
      totalMinor,
      currency: DEFAULT_ORDER_CURRENCY,
      createdBy: null,
      source: "admin",
      storefrontChannelId: null,
      createdAt: now,
      updatedAt: now,
      cancelledAt: null,
      cancelReason: null,
      items: orderItems,
    };

    state.orders.unshift(created);
    state.orderIdempotencyKeys.set(idempotencyKey, {
      key: idempotencyKey,
      requestHash,
      responseStatus: 201,
      responseBody: created,
      createdAt: now,
    });
    notifyMockDbChanged();

    return HttpResponse.json(created, { status: 201 });
  }),

  http.post(ORDER_STATUS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseOrderId(params.orderId);
    if ("response" in idRes) return idRes.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOrderStatusRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const order = state.orders.find((o) => o.id === idRes.id);
    if (!order) return errorResponse(404, "ORDER_NOT_FOUND", "Order not found");

    const nextStatus = parsedBody.data.status;
    if (!isValidNextOrderStatus(order.status, nextStatus)) {
      return errorResponse(
        409,
        "ORDER_INVALID_TRANSITION",
        `Cannot transition order from ${order.status} to ${nextStatus}`
      );
    }

    order.status = nextStatus;
    order.updatedAt = new Date().toISOString();
    notifyMockDbChanged();

    return HttpResponse.json(order);
  }),

  http.post(ORDER_CANCEL_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseOrderId(params.orderId);
    if ("response" in idRes) return idRes.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CancelOrderRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const order = state.orders.find((o) => o.id === idRes.id);
    if (!order) return errorResponse(404, "ORDER_NOT_FOUND", "Order not found");

    if (!isOrderCancellable(order.status)) {
      return errorResponse(
        409,
        "ORDER_INVALID_TRANSITION",
        `Orders in ${order.status} status cannot be cancelled`
      );
    }

    const now = new Date().toISOString();
    for (const item of order.items) {
      const match = findVariantInState(state, item.variantId);
      if (!match) continue;
      const nextStock = Math.min(MAX_STOCK, match.variant.stockOnHand + item.quantity);
      match.variant.stockOnHand = nextStock;
      match.variant.updatedAt = now;

      const movement: StockMovementDto = {
        id: uuidV7(),
        variantId: match.variant.id,
        productId: match.product.id,
        sku: match.variant.sku,
        delta: item.quantity,
        reason: "order_cancel",
        note: `Cancelled order #${order.number}: ${parsedBody.data.reason}`,
        orderId: order.id,
        performedBy: null,
        stockAfter: nextStock,
        createdAt: now,
      };
      state.stockMovements.unshift(movement);
    }

    order.status = "cancelled";
    order.cancelledAt = now;
    order.cancelReason = parsedBody.data.reason;
    order.updatedAt = now;
    notifyMockDbChanged();

    return HttpResponse.json(order);
  }),
];
