"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CancelOrderRequest,
  CreateOrderRequest,
  ListOrdersQuery,
  OrderDetailDto,
  UpdateOrderStatusRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys, queryKeys } from "../query-keys";

export function useOfficeSummary(
  tenantId: string,
  officeId: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: officeKeys.summary(tenantId, officeId),
    queryFn: ({ signal }) => api.commerce.getOfficeSummary(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useCommerceOrders(
  tenantId: string,
  officeId: string,
  query: Partial<ListOrdersQuery> = {},
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.commerce.orders(tenantId, officeId, query),
    queryFn: ({ signal }) => api.commerce.listOrders(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useCommerceOrder(tenantId: string, officeId: string, orderId: string | null) {
  return useQuery({
    queryKey: queryKeys.commerce.orderDetail(tenantId, officeId, orderId ?? ""),
    queryFn: ({ signal }) => api.commerce.getOrder(tenantId, officeId, orderId!, signal),
    enabled: Boolean(tenantId && officeId && orderId),
  });
}

/**
 * Fetches `OrderDetailDto` for each visible order on the current page so the list table
 * can show items count while matching Qrew's exact `OrderListDto`.
 */
export function useCommerceOrderDetails(
  tenantId: string,
  officeId: string,
  orderIds: readonly string[]
): ReadonlyMap<string, OrderDetailDto> {
  const results = useQueries({
    queries: orderIds.map((orderId) => ({
      queryKey: queryKeys.commerce.orderDetail(tenantId, officeId, orderId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.commerce.getOrder(tenantId, officeId, orderId, signal),
      enabled: Boolean(tenantId && officeId && orderId),
    })),
  });
  const map = new Map<string, OrderDetailDto>();
  for (let i = 0; i < orderIds.length; i++) {
    const detail = results[i]?.data;
    if (detail) map.set(orderIds[i]!, detail);
  }
  return map;
}

export function useCreateCommerceOrder(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      body,
      idempotencyKey,
    }: {
      body: CreateOrderRequest;
      idempotencyKey: string;
    }) => api.commerce.createOrder(tenantId, officeId, body, idempotencyKey),
    onSuccess: (created) => {
      qc.setQueryData(queryKeys.commerce.orderDetail(tenantId, officeId, created.id), created);
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useUpdateCommerceOrderStatus(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, body }: { orderId: string; body: UpdateOrderStatusRequest }) =>
      api.commerce.updateOrderStatus(tenantId, officeId, orderId, body),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.commerce.orderDetail(tenantId, officeId, updated.id), updated);
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useCancelCommerceOrder(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, body }: { orderId: string; body: CancelOrderRequest }) =>
      api.commerce.cancelOrder(tenantId, officeId, orderId, body),
    onSuccess: (cancelled) => {
      qc.setQueryData(queryKeys.commerce.orderDetail(tenantId, officeId, cancelled.id), cancelled);
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}
