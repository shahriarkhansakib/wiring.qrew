import type {
  EcommerceOrderDto,
  EcommerceOrderStatus,
  EcommerceProductDto,
  EcommerceReviewDto,
  EcommerceSupplierDto,
  OfficeConfiguredFields,
  OfficeRecordLifecycleStatus,
  ProductImageMimeType,
  EcommerceStockMovementDto,
} from "@/contracts";

export interface LegacyEcommerceCustomerRecord {
  id: string;
  officeId: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  lifecycleStatus: OfficeRecordLifecycleStatus;
  fields: OfficeConfiguredFields;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface PresignedUploadEntry {
  id: string;
  objectKey: string;
  fileName: string;
  mimeType: ProductImageMimeType;
  sizeBytes: number;
  assetUrl: string;
  uploaded: boolean;
  bytes: ArrayBuffer | null;
  uploadedAt: string | null;
}

export interface OfficeEcommerceMockState {
  products: EcommerceProductDto[];
  orders: EcommerceOrderDto[];
  customers: LegacyEcommerceCustomerRecord[];
  suppliers: EcommerceSupplierDto[];
  reviews: EcommerceReviewDto[];
  stockMovements: EcommerceStockMovementDto[];
  media: Map<string, PresignedUploadEntry>;
  orderSeq: number;
}

export function productAvailableUnits(product: EcommerceProductDto): number {
  return Math.max(0, product.stock - product.committed - product.unavailable);
}

export function productStockBucket(
  product: EcommerceProductDto
): "in_stock" | "low_stock" | "out_of_stock" {
  const available = productAvailableUnits(product);
  if (available <= 0) return "out_of_stock";
  if (available <= product.minimum) return "low_stock";
  return "in_stock";
}

export function applyOrderStatusTransition(
  state: OfficeEcommerceMockState,
  order: EcommerceOrderDto,
  nextStatus: EcommerceOrderStatus,
  actorName: string,
  now: string,
  newUuidV7: () => string
): { ok: true } | { ok: false; code: "OFFICE_INSUFFICIENT_STOCK" | "OFFICE_PRODUCT_NOT_FOUND"; message: string } {
  if (order.status === nextStatus) return { ok: true };

  if (nextStatus === "Pending" || nextStatus === "Processing") {
    if (!order.stockCommitted && !order.stockDeducted) {
      for (const item of order.items) {
        const product = state.products.find((p) => p.id === item.productId);
        if (!product) {
          return { ok: false, code: "OFFICE_PRODUCT_NOT_FOUND", message: `Product ${item.productName} not found` };
        }
        if (productAvailableUnits(product) < item.quantity) {
          return { ok: false, code: "OFFICE_INSUFFICIENT_STOCK", message: `Insufficient available stock for ${product.name}` };
        }
      }
      for (const item of order.items) {
        const product = state.products.find((p) => p.id === item.productId);
        if (product) {
          product.committed += item.quantity;
          product.updatedAt = now;
        }
      }
      order.stockCommitted = true;
    }
  } else if (nextStatus === "Shipped" || nextStatus === "Delivered") {
    if (!order.stockDeducted) {
      for (const item of order.items) {
        const product = state.products.find((p) => p.id === item.productId);
        if (!product) {
          return { ok: false, code: "OFFICE_PRODUCT_NOT_FOUND", message: `Product ${item.productName} not found` };
        }
        const effectiveAvail = order.stockCommitted
          ? productAvailableUnits(product) + item.quantity
          : productAvailableUnits(product);
        if (effectiveAvail < item.quantity) {
          return { ok: false, code: "OFFICE_INSUFFICIENT_STOCK", message: `Insufficient available stock for ${product.name}` };
        }
      }
      for (const item of order.items) {
        const product = state.products.find((p) => p.id === item.productId);
        if (!product) continue;
        if (order.stockCommitted) {
          product.committed = Math.max(0, product.committed - item.quantity);
        }
        const previousStock = product.stock;
        product.stock = Math.max(0, product.stock - item.quantity);
        product.updatedAt = now;
        state.stockMovements.unshift({
          id: newUuidV7(),
          officeId: order.officeId,
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          transactionType: "Order Fulfillment",
          reason: `Order ${order.orderCode}`,
          previousStock,
          change: product.stock - previousStock,
          updatedStock: product.stock,
          supplierId: null,
          supplierName: null,
          referenceNumber: order.orderCode,
          notes: `${item.quantity} unit(s) deducted for order ${order.orderCode}`,
          purchaseCostMinor: null,
          currency: order.currency,
          performedBy: actorName,
          createdAt: now,
        });
      }
      order.stockCommitted = false;
      order.stockDeducted = true;
    }
  } else if (nextStatus === "Cancelled") {
    if (order.stockCommitted) {
      for (const item of order.items) {
        const product = state.products.find((p) => p.id === item.productId);
        if (!product) continue;
        product.committed = Math.max(0, product.committed - item.quantity);
        product.updatedAt = now;
        state.stockMovements.unshift({
          id: newUuidV7(),
          officeId: order.officeId,
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          transactionType: "Stock Reservation Release",
          reason: `Order ${order.orderCode}`,
          previousStock: product.stock,
          change: 0,
          updatedStock: product.stock,
          supplierId: null,
          supplierName: null,
          referenceNumber: order.orderCode,
          notes: `${item.quantity} reserved unit(s) released`,
          purchaseCostMinor: null,
          currency: order.currency,
          performedBy: actorName,
          createdAt: now,
        });
      }
      order.stockCommitted = false;
    }
  }

  order.status = nextStatus;
  order.updatedAt = now;
  return { ok: true };
}
