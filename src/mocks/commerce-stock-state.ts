import type { ProductDetailDto, ProductVariantDto, StockMovementDto } from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";

export function seedCommerceStockMovements(
  products: readonly ProductDetailDto[],
  now: string
): StockMovementDto[] {
  const tee = products[0];
  const mug = products[1];
  const teeS = tee?.variants[0];
  const teeM = tee?.variants[1];
  const teeL = tee?.variants[2];
  const mugV = mug?.variants[0];
  if (!tee || !mug || !teeS || !teeM || !teeL || !mugV) return [];

  // Seeded newest first; final stockAfter for each variant equals its stockOnHand.
  return [
    {
      id: uuidV7(),
      variantId: teeL.id,
      productId: tee.id,
      sku: teeL.sku,
      delta: -2,
      reason: "adjust",
      note: "Damaged unit count correction",
      orderId: null,
      performedBy: null,
      stockAfter: teeL.stockOnHand,
      createdAt: "2026-03-04T15:30:00.000Z",
    },
    {
      id: uuidV7(),
      variantId: teeS.id,
      productId: tee.id,
      sku: teeS.sku,
      delta: 12,
      reason: "receive",
      note: "Restock shipment #104",
      orderId: null,
      performedBy: null,
      stockAfter: teeS.stockOnHand,
      createdAt: "2026-03-03T11:15:00.000Z",
    },
    {
      id: uuidV7(),
      variantId: mugV.id,
      productId: mug.id,
      sku: mugV.sku,
      delta: mugV.stockOnHand,
      reason: "opening",
      note: "Opening stock",
      orderId: null,
      performedBy: null,
      stockAfter: mugV.stockOnHand,
      createdAt: now,
    },
    {
      id: uuidV7(),
      variantId: teeL.id,
      productId: tee.id,
      sku: teeL.sku,
      delta: 8,
      reason: "opening",
      note: "Opening stock",
      orderId: null,
      performedBy: null,
      stockAfter: 8,
      createdAt: now,
    },
    {
      id: uuidV7(),
      variantId: teeM.id,
      productId: tee.id,
      sku: teeM.sku,
      delta: teeM.stockOnHand,
      reason: "opening",
      note: "Opening stock",
      orderId: null,
      performedBy: null,
      stockAfter: teeM.stockOnHand,
      createdAt: now,
    },
    {
      id: uuidV7(),
      variantId: teeS.id,
      productId: tee.id,
      sku: teeS.sku,
      delta: 30,
      reason: "opening",
      note: "Opening stock",
      orderId: null,
      performedBy: null,
      stockAfter: 30,
      createdAt: now,
    },
  ];
}

export function recordOpeningStockMovements(
  stockMovements: StockMovementDto[],
  variants: readonly ProductVariantDto[],
  performedBy: string | null = null
): void {
  for (const variant of variants) {
    if (variant.stockOnHand <= 0) continue;
    stockMovements.unshift({
      id: uuidV7(),
      variantId: variant.id,
      productId: variant.productId,
      sku: variant.sku,
      delta: variant.stockOnHand,
      reason: "opening",
      note: null,
      orderId: null,
      performedBy,
      stockAfter: variant.stockOnHand,
      createdAt: variant.createdAt,
    });
  }
}
