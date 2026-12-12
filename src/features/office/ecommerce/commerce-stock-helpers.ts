import type {
  LowStockVariantDto,
  ProductDetailDto,
  ProductDto,
  ProductVariantDto,
  StockMovementReason,
} from "@/contracts";

export interface InventoryVariantRow {
  readonly id: string;
  readonly productId: string;
  readonly productName: string;
  readonly sku: string;
  readonly options: Record<string, string>;
  readonly stockOnHand: number;
  readonly lowStockThreshold: number;
  readonly status: ProductVariantDto["status"];
}

export interface StockActionAccess {
  readonly canAdjust: boolean;
  readonly canReceive: boolean;
  readonly canReadMovements: boolean;
}

const MOVEMENT_REASON_LABELS: Record<StockMovementReason, string> = {
  opening: "Opening",
  receive: "Receive",
  adjust: "Adjust",
  order: "Order",
  order_cancel: "Order cancel",
};

export function formatVariantOptions(options: Record<string, string>): string {
  const entries = Object.entries(options);
  if (entries.length === 0) return "Default";
  return entries.map(([key, value]) => `${key}: ${value}`).join(" · ");
}

export function isLowStockVariant(stockOnHand: number, lowStockThreshold: number): boolean {
  return stockOnHand <= lowStockThreshold;
}

export function buildInventoryRows(
  products: readonly ProductDto[],
  detailMap: ReadonlyMap<string, ProductDetailDto>,
  search = ""
): InventoryVariantRow[] {
  const q = search.trim().toLowerCase();
  const rows: InventoryVariantRow[] = [];

  for (const product of products) {
    if (product.status !== "active") continue;
    const detail = detailMap.get(product.id);
    if (!detail) continue;

    for (const variant of detail.variants) {
      if (variant.status !== "active") continue;
      if (q) {
        const optionText = formatVariantOptions(variant.options).toLowerCase();
        const matches =
          product.name.toLowerCase().includes(q) ||
          variant.sku.toLowerCase().includes(q) ||
          optionText.includes(q);
        if (!matches) continue;
      }
      rows.push({
        id: variant.id,
        productId: product.id,
        productName: product.name,
        sku: variant.sku,
        options: variant.options,
        stockOnHand: variant.stockOnHand,
        lowStockThreshold: variant.lowStockThreshold,
        status: variant.status,
      });
    }
  }

  return rows;
}

export function buildLowStockRows(
  variants: readonly LowStockVariantDto[],
  search = ""
): InventoryVariantRow[] {
  const q = search.trim().toLowerCase();
  return variants
    .filter((variant) => {
      if (!q) return true;
      const optionText = formatVariantOptions(variant.options).toLowerCase();
      return (
        variant.productName.toLowerCase().includes(q) ||
        variant.sku.toLowerCase().includes(q) ||
        optionText.includes(q)
      );
    })
    .map((variant) => ({
      id: variant.id,
      productId: variant.productId,
      productName: variant.productName,
      sku: variant.sku,
      options: variant.options,
      stockOnHand: variant.stockOnHand,
      lowStockThreshold: variant.lowStockThreshold,
      status: variant.status,
    }));
}

export function formatMovementReason(reason: StockMovementReason): string {
  return MOVEMENT_REASON_LABELS[reason];
}

export function formatStockDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

export function getStockActionAccess(input: {
  readonly status: ProductVariantDto["status"];
  readonly canAdjustPerm: boolean;
  readonly canReceivePerm: boolean;
  readonly canReadMovementsPerm: boolean;
}): StockActionAccess {
  const isActive = input.status === "active";
  return {
    canAdjust: isActive && input.canAdjustPerm,
    canReceive: isActive && input.canReceivePerm,
    canReadMovements: input.canReadMovementsPerm,
  };
}

export function formatInsufficientStockError(currentStock: number | null): string {
  if (currentStock === null) {
    return "Not enough stock for this change. Refreshing current stock.";
  }
  return `Insufficient stock: current on-hand stock is ${currentStock}.`;
}
