"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdjustStockRequest,
  ListStockMovementsQuery,
  PaginationQuery,
  ReceiveStockRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useCommerceStockMovements(
  tenantId: string,
  officeId: string,
  query: Partial<ListStockMovementsQuery> = {},
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.commerce.stockMovements(tenantId, officeId, query),
    queryFn: ({ signal }) => api.commerce.listStockMovements(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useCommerceLowStock(
  tenantId: string,
  officeId: string,
  query: Partial<PaginationQuery> = {},
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.commerce.lowStock(tenantId, officeId, query),
    queryFn: ({ signal }) => api.commerce.listLowStock(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useAdjustCommerceStock(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ variantId, body }: { variantId: string; body: AdjustStockRequest }) =>
      api.commerce.adjustStock(tenantId, officeId, variantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useReceiveCommerceStock(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ variantId, body }: { variantId: string; body: ReceiveStockRequest }) =>
      api.commerce.receiveStock(tenantId, officeId, variantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}
