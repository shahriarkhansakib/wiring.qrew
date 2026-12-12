// COPIED FROM qrew1 — do not edit here. Re-sync instead (see src/contracts/AGENTS.md).
// Source: shahriarkhansakib/Qrew packages/contracts/src/commerce-stock.ts
// Commit: 887cf0a23f7309ed0652a202935a22bb2f313745
// Whole file copied verbatim. The one change from the source: relative imports drop
// the `.js` suffix (`./commerce-products.js` -> `./commerce-products`, `./common.js` -> `./common`).
import { z } from 'zod';
import { MAX_STOCK, ProductVariantDtoSchema } from './commerce-products';
import { createPaginatedResponseSchema, PaginationQuerySchema, UuidV7Schema } from './common';

export const StockMovementReasonSchema = z.enum([
  'opening',
  'receive',
  'adjust',
  'order',
  'order_cancel',
]);
export type StockMovementReason = z.infer<typeof StockMovementReasonSchema>;

const NoteSchema = z.string().trim().min(1).max(500);

export const AdjustStockRequestSchema = z.strictObject({
  delta: z
    .number()
    .int()
    .min(-MAX_STOCK)
    .max(MAX_STOCK)
    .refine((delta) => delta !== 0, 'Delta cannot be 0'),
  note: NoteSchema,
});
export type AdjustStockRequest = z.infer<typeof AdjustStockRequestSchema>;

export const ReceiveStockRequestSchema = z.strictObject({
  quantity: z.number().int().min(1).max(MAX_STOCK),
  note: NoteSchema.optional(),
});
export type ReceiveStockRequest = z.infer<typeof ReceiveStockRequestSchema>;

export const ListStockMovementsQuerySchema = PaginationQuerySchema.extend({
  variantId: UuidV7Schema.optional(),
  productId: UuidV7Schema.optional(),
  reason: StockMovementReasonSchema.optional(),
});
export type ListStockMovementsQuery = z.infer<typeof ListStockMovementsQuerySchema>;

export const StockMovementDtoSchema = z.object({
  id: UuidV7Schema,
  variantId: UuidV7Schema,
  productId: UuidV7Schema,
  sku: z.string(),
  delta: z.number().int(),
  reason: StockMovementReasonSchema,
  note: z.string().nullable(),
  orderId: UuidV7Schema.nullable(),
  /** Tenant membership id of whoever made the change. */
  performedBy: UuidV7Schema.nullable(),
  stockAfter: z.number().int(),
  createdAt: z.string(),
});
export type StockMovementDto = z.infer<typeof StockMovementDtoSchema>;

export const StockMovementListDtoSchema = createPaginatedResponseSchema(StockMovementDtoSchema);
export type StockMovementListDto = z.infer<typeof StockMovementListDtoSchema>;

export const LowStockVariantDtoSchema = ProductVariantDtoSchema.extend({ productName: z.string() });
export type LowStockVariantDto = z.infer<typeof LowStockVariantDtoSchema>;

export const LowStockListDtoSchema = createPaginatedResponseSchema(LowStockVariantDtoSchema);
export type LowStockListDto = z.infer<typeof LowStockListDtoSchema>;
