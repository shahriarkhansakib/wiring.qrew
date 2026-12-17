import { z } from "zod";
import {
  CancelOrderRequestSchema,
  CreateOrderRequestSchema,
  ListOrdersQuerySchema,
  OfficeSummaryDtoSchema,
  OrderDetailDtoSchema,
  OrderListDtoSchema,
  UpdateOrderStatusRequestSchema,
  UuidV7Schema,
} from "../index";
import { err, type EndpointDefinition } from "./types";

const OfficeParamsSchema = z.object({ tenantId: UuidV7Schema, officeId: UuidV7Schema }).strict();
const OrderParamsSchema = OfficeParamsSchema.extend({ orderId: UuidV7Schema }).strict();

const COMMON_ERRORS = [
  err(401, ["UNAUTHORIZED"]),
  err(403, ["FORBIDDEN"]),
  err(404, ["TENANT_NOT_FOUND", "OFFICE_NOT_FOUND"]),
  err(422, ["VALIDATION_ERROR"]),
];

export const COMMERCE_ORDERS_ENDPOINTS: readonly EndpointDefinition[] = [
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/summary",
    operationId: "getOfficeSummary",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Get office dashboard summary counts",
    description: "Returns timeZone and optional permission-gated counts (todayOrdersByStatus, pendingOrders, todayOrdersBySource, lowStockVariantCount). Fields the caller may not read are omitted.",
    permission: "office.read | office.profile.read | office.commerce.order.read | office.commerce.stock.read",
    params: OfficeParamsSchema,
    response: { status: 200, schema: OfficeSummaryDtoSchema },
    errors: COMMON_ERRORS,
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/orders",
    operationId: "createCommerceOrder",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Create an order with idempotency key, stock deduction, and server-computed totals",
    permission: "office.commerce.order.create",
    params: OfficeParamsSchema,
    body: CreateOrderRequestSchema,
    response: { status: 201, schema: OrderDetailDtoSchema },
    errors: [
      ...COMMON_ERRORS,
      err(404, ["CUSTOMER_NOT_FOUND", "VARIANT_NOT_FOUND"]),
      err(409, ["INSUFFICIENT_STOCK", "RECORD_ARCHIVED", "IDEMPOTENCY_KEY_REUSED"]),
    ],
  },
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/orders",
    operationId: "listCommerceOrders",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "List office orders with status, customer, date range, and search filters",
    permission: "office.commerce.order.read",
    params: OfficeParamsSchema,
    query: ListOrdersQuerySchema,
    response: { status: 200, schema: OrderListDtoSchema },
    errors: COMMON_ERRORS,
  },
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/orders/{orderId}",
    operationId: "getCommerceOrder",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Get a single order with its snapshotted line items",
    permission: "office.commerce.order.read",
    params: OrderParamsSchema,
    response: { status: 200, schema: OrderDetailDtoSchema },
    errors: [...COMMON_ERRORS, err(404, ["ORDER_NOT_FOUND"])],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/orders/{orderId}/status",
    operationId: "updateCommerceOrderStatus",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Advance an order status along pending -> confirmed -> shipped -> delivered",
    permission: "office.commerce.order.update",
    params: OrderParamsSchema,
    body: UpdateOrderStatusRequestSchema,
    response: { status: 200, schema: OrderDetailDtoSchema },
    errors: [
      ...COMMON_ERRORS,
      err(404, ["ORDER_NOT_FOUND"]),
      err(409, ["ORDER_INVALID_TRANSITION"]),
    ],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/orders/{orderId}/cancel",
    operationId: "cancelCommerceOrder",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Cancel a pending or confirmed order and restore variant stock",
    permission: "office.commerce.order.cancel",
    params: OrderParamsSchema,
    body: CancelOrderRequestSchema,
    response: { status: 200, schema: OrderDetailDtoSchema },
    errors: [
      ...COMMON_ERRORS,
      err(404, ["ORDER_NOT_FOUND"]),
      err(409, ["ORDER_INVALID_TRANSITION"]),
    ],
  },
];
