import { z } from "zod";
import {
  AdjustStockRequestSchema,
  ListStockMovementsQuerySchema,
  LowStockListDtoSchema,
  PaginationQuerySchema,
  ReceiveStockRequestSchema,
  StockMovementDtoSchema,
  StockMovementListDtoSchema,
  UuidV7Schema,
} from "../index";
import { err, type EndpointDefinition } from "./types";

const OfficeParamsSchema = z.object({ tenantId: UuidV7Schema, officeId: UuidV7Schema }).strict();
const VariantParamsSchema = OfficeParamsSchema.extend({ variantId: UuidV7Schema }).strict();

const COMMON_ERRORS = [
  err(401, ["UNAUTHORIZED"]),
  err(403, ["FORBIDDEN"]),
  err(404, ["TENANT_NOT_FOUND", "OFFICE_NOT_FOUND"]),
  err(422, ["VALIDATION_ERROR"]),
];

export const COMMERCE_STOCK_ENDPOINTS: readonly EndpointDefinition[] = [
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/variants/{variantId}/stock/adjust",
    operationId: "adjustCommerceStock",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Correct the stock of a variant with a signed non-zero delta and required note",
    permission: "office.commerce.stock.adjust",
    params: VariantParamsSchema,
    body: AdjustStockRequestSchema,
    response: { status: 201, schema: StockMovementDtoSchema },
    errors: [
      ...COMMON_ERRORS,
      err(404, ["VARIANT_NOT_FOUND"]),
      err(409, ["INSUFFICIENT_STOCK", "RECORD_ARCHIVED"]),
    ],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/variants/{variantId}/stock/receive",
    operationId: "receiveCommerceStock",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Record inbound stock of a variant",
    permission: "office.commerce.stock.receive",
    params: VariantParamsSchema,
    body: ReceiveStockRequestSchema,
    response: { status: 201, schema: StockMovementDtoSchema },
    errors: [
      ...COMMON_ERRORS,
      err(404, ["VARIANT_NOT_FOUND"]),
      err(409, ["RECORD_ARCHIVED"]),
    ],
  },
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/stock/movements",
    operationId: "listCommerceStockMovements",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "Read the stock movement history of an office, newest first",
    permission: "office.commerce.stock.read_movements",
    params: OfficeParamsSchema,
    query: ListStockMovementsQuerySchema,
    response: { status: 200, schema: StockMovementListDtoSchema },
    errors: COMMON_ERRORS,
  },
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}/commerce/stock/low",
    operationId: "listCommerceLowStock",
    domain: "office-ecommerce",
    source: "qrew1",
    summary: "List active variants at or below their low stock threshold",
    permission: "office.commerce.stock.read",
    params: OfficeParamsSchema,
    query: PaginationQuerySchema,
    response: { status: 200, schema: LowStockListDtoSchema },
    errors: COMMON_ERRORS,
  },
];
