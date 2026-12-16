import {
  OfficeSummaryDtoSchema,
  OrderDetailDtoSchema,
  OrderListDtoSchema,
  type CancelOrderRequest,
  type CreateOrderRequest,
  type ListOrdersQuery,
  type OfficeSummaryDto,
  type UpdateOrderStatusRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function enc(id: string): string {
  return encodeURIComponent(id);
}

function ordersBase(tenantId: string, officeId: string): string {
  return `/tenants/${enc(tenantId)}/offices/${enc(officeId)}/commerce/orders`;
}

export const commerceOrdersApi = {
  getOfficeSummary(
    tenantId: string,
    officeId: string,
    signal?: AbortSignal
  ): Promise<OfficeSummaryDto> {
    return apiFetch(`/tenants/${enc(tenantId)}/offices/${enc(officeId)}/summary`, {
      signal,
      schema: OfficeSummaryDtoSchema,
    });
  },
  listOrders(
    tenantId: string,
    officeId: string,
    query: Partial<ListOrdersQuery> = {},
    signal?: AbortSignal
  ) {
    return apiFetch(ordersBase(tenantId, officeId), {
      query,
      signal,
      schema: OrderListDtoSchema,
    });
  },
  getOrder(tenantId: string, officeId: string, orderId: string, signal?: AbortSignal) {
    return apiFetch(`${ordersBase(tenantId, officeId)}/${enc(orderId)}`, {
      signal,
      schema: OrderDetailDtoSchema,
    });
  },
  createOrder(
    tenantId: string,
    officeId: string,
    body: CreateOrderRequest,
    idempotencyKey: string
  ) {
    return apiFetch(ordersBase(tenantId, officeId), {
      method: "POST",
      body,
      headers: { "Idempotency-Key": idempotencyKey },
      schema: OrderDetailDtoSchema,
    });
  },
  updateOrderStatus(
    tenantId: string,
    officeId: string,
    orderId: string,
    body: UpdateOrderStatusRequest
  ) {
    return apiFetch(`${ordersBase(tenantId, officeId)}/${enc(orderId)}/status`, {
      method: "POST",
      body,
      schema: OrderDetailDtoSchema,
    });
  },
  cancelOrder(
    tenantId: string,
    officeId: string,
    orderId: string,
    body: CancelOrderRequest
  ) {
    return apiFetch(`${ordersBase(tenantId, officeId)}/${enc(orderId)}/cancel`, {
      method: "POST",
      body,
      schema: OrderDetailDtoSchema,
    });
  },
};
