import {
  LowStockListDtoSchema,
  StockMovementDtoSchema,
  StockMovementListDtoSchema,
  type AdjustStockRequest,
  type ListStockMovementsQuery,
  type PaginationQuery,
  type ReceiveStockRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function enc(id: string): string {
  return encodeURIComponent(id);
}

function officeBase(tenantId: string, officeId: string): string {
  return `/tenants/${enc(tenantId)}/offices/${enc(officeId)}`;
}

export const commerceStockApi = {
  adjustStock(tenantId: string, officeId: string, variantId: string, body: AdjustStockRequest) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/commerce/variants/${enc(variantId)}/stock/adjust`,
      {
        method: "POST",
        body,
        schema: StockMovementDtoSchema,
      }
    );
  },
  receiveStock(tenantId: string, officeId: string, variantId: string, body: ReceiveStockRequest) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/commerce/variants/${enc(variantId)}/stock/receive`,
      {
        method: "POST",
        body,
        schema: StockMovementDtoSchema,
      }
    );
  },
  listStockMovements(
    tenantId: string,
    officeId: string,
    query: Partial<ListStockMovementsQuery> = {},
    signal?: AbortSignal
  ) {
    return apiFetch(`${officeBase(tenantId, officeId)}/commerce/stock/movements`, {
      query,
      signal,
      schema: StockMovementListDtoSchema,
    });
  },
  listLowStock(
    tenantId: string,
    officeId: string,
    query: Partial<PaginationQuery> = {},
    signal?: AbortSignal
  ) {
    return apiFetch(`${officeBase(tenantId, officeId)}/commerce/stock/low`, {
      query,
      signal,
      schema: LowStockListDtoSchema,
    });
  },
};
