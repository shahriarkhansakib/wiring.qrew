import type {
  CreateOrderRequest,
  CustomerDto,
  OrderDetailDto,
  OrderDto,
  OrderItemDto,
  OrderStatus,
  ProductDetailDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";

export const DEFAULT_ORDER_CURRENCY = "BDT";

export interface OrderIdempotencyEntry {
  readonly key: string;
  readonly requestHash: string;
  readonly responseStatus: number;
  readonly responseBody: OrderDetailDto;
  readonly createdAt: string;
}

const VALID_NEXT_STATUS: Readonly<Record<OrderStatus, OrderStatus | null>> = {
  pending: "confirmed",
  confirmed: "shipped",
  shipped: "delivered",
  delivered: null,
  cancelled: null,
};

export function isValidNextOrderStatus(current: OrderStatus, next: OrderStatus): boolean {
  return VALID_NEXT_STATUS[current] === next;
}

export function isOrderCancellable(status: OrderStatus): boolean {
  return status === "pending" || status === "confirmed";
}

/** Qrew formats the office's order number as `#<number>` by default. */
export function orderDisplayNumber(number: number): string {
  return `#${number}`;
}

export function stripOrderItems(detail: OrderDetailDto): OrderDto {
  return {
    id: detail.id,
    tenantId: detail.tenantId,
    officeId: detail.officeId,
    number: detail.number,
    displayNumber: detail.displayNumber,
    customerId: detail.customerId,
    customerName: detail.customerName,
    customerPhone: detail.customerPhone,
    shippingAddress: detail.shippingAddress,
    note: detail.note,
    status: detail.status,
    subtotalMinor: detail.subtotalMinor,
    discountMinor: detail.discountMinor,
    deliveryFeeMinor: detail.deliveryFeeMinor,
    totalMinor: detail.totalMinor,
    currency: detail.currency,
    createdBy: detail.createdBy,
    source: detail.source,
    storefrontChannelId: detail.storefrontChannelId,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
    cancelledAt: detail.cancelledAt,
    cancelReason: detail.cancelReason,
  };
}

export interface MergedOrderLineInput {
  readonly index: number;
  readonly variantId: string;
  readonly quantity: number;
}

/** Merges duplicate variantIds into one line, summing quantities and keeping first-seen index. */
export function mergeCreateOrderItems(
  items: ReadonlyArray<{ readonly variantId: string; readonly quantity: number }>
): MergedOrderLineInput[] {
  const byVariant = new Map<string, MergedOrderLineInput>();
  items.forEach((item, index) => {
    const existing = byVariant.get(item.variantId);
    if (existing) {
      byVariant.set(item.variantId, {
        index: existing.index,
        variantId: existing.variantId,
        quantity: existing.quantity + item.quantity,
      });
    } else {
      byVariant.set(item.variantId, {
        index,
        variantId: item.variantId,
        quantity: item.quantity,
      });
    }
  });
  return [...byVariant.values()];
}

export function stableOrderRequestHash(body: CreateOrderRequest): string {
  return JSON.stringify({
    customerId: body.customerId,
    items: body.items.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
    shippingAddress: body.shippingAddress,
    note: body.note,
    discountMinor: body.discountMinor,
    deliveryFeeMinor: body.deliveryFeeMinor,
  });
}

function buildSnapshotItem(
  product: ProductDetailDto,
  variantIndex: number,
  quantity: number
): OrderItemDto | null {
  const variant = product.variants[variantIndex];
  if (!variant) return null;
  return {
    id: uuidV7(),
    variantId: variant.id,
    productName: product.name,
    sku: variant.sku,
    options: { ...variant.options },
    fieldsSnapshot: {
      product: { ...product.fields },
      variant: { ...variant.fields },
    },
    quantity,
    unitPriceMinor: variant.priceMinor,
    lineTotalMinor: variant.priceMinor * quantity,
  };
}

export function seedCommerceOrders(
  tenantId: string,
  officeId: string,
  products: readonly ProductDetailDto[],
  customers: readonly CustomerDto[],
  now: string
): { orders: OrderDetailDto[]; nextOrderNumber: number } {
  const firstCustomer = customers[0];
  const secondCustomer = customers[1] ?? customers[0];
  const tee = products[0];
  const mug = products[1] ?? products[0];
  if (!firstCustomer || !secondCustomer || !tee || !mug) {
    return { orders: [], nextOrderNumber: 1001 };
  }

  const item1 = buildSnapshotItem(tee, 0, 2);
  const item2 = buildSnapshotItem(mug, 0, 1);
  const item3 = buildSnapshotItem(tee, 1, 3);
  const item4 = buildSnapshotItem(tee, 2, 1);
  const item5 = buildSnapshotItem(mug, 0, 2);
  if (!item1 || !item2 || !item3 || !item4 || !item5) {
    return { orders: [], nextOrderNumber: 1001 };
  }

  const sub1 = item1.lineTotalMinor + item2.lineTotalMinor;
  const sub2 = item3.lineTotalMinor;
  const sub3 = item4.lineTotalMinor + item2.lineTotalMinor;
  const sub4 = item5.lineTotalMinor;
  const storefrontChannelId = uuidV7();

  const orders: OrderDetailDto[] = [
    {
      id: uuidV7(),
      tenantId,
      officeId,
      number: 1004,
      displayNumber: orderDisplayNumber(1004),
      customerId: secondCustomer.id,
      customerName: secondCustomer.name,
      customerPhone: secondCustomer.phone,
      shippingAddress: "Level 4, Nasirabad Housing Society, Chattogram",
      note: "Online storefront checkout",
      status: "pending",
      subtotalMinor: sub4,
      discountMinor: 0,
      deliveryFeeMinor: 100,
      totalMinor: sub4 + 100,
      currency: DEFAULT_ORDER_CURRENCY,
      createdBy: null,
      source: "web",
      storefrontChannelId,
      createdAt: "2026-03-05T11:20:00.000Z",
      updatedAt: "2026-03-05T11:20:00.000Z",
      cancelledAt: null,
      cancelReason: null,
      items: [item5],
    },
    {
      id: uuidV7(),
      tenantId,
      officeId,
      number: 1003,
      displayNumber: orderDisplayNumber(1003),
      customerId: firstCustomer.id,
      customerName: firstCustomer.name,
      customerPhone: firstCustomer.phone,
      shippingAddress: "House 14, Road 6, Dhanmondi, Dhaka",
      note: "Call before delivery",
      status: "pending",
      subtotalMinor: sub3,
      discountMinor: 0,
      deliveryFeeMinor: 120,
      totalMinor: sub3 + 120,
      currency: DEFAULT_ORDER_CURRENCY,
      createdBy: null,
      source: "admin",
      storefrontChannelId: null,
      createdAt: "2026-03-04T09:30:00.000Z",
      updatedAt: "2026-03-04T09:30:00.000Z",
      cancelledAt: null,
      cancelReason: null,
      items: [item4, item2],
    },
    {
      id: uuidV7(),
      tenantId,
      officeId,
      number: 1002,
      displayNumber: orderDisplayNumber(1002),
      customerId: secondCustomer.id,
      customerName: secondCustomer.name,
      customerPhone: secondCustomer.phone,
      shippingAddress: "Plot 22, Agrabad C/A, Chattogram",
      note: null,
      status: "confirmed",
      subtotalMinor: sub2,
      discountMinor: 500,
      deliveryFeeMinor: 150,
      totalMinor: sub2 - 500 + 150,
      currency: DEFAULT_ORDER_CURRENCY,
      createdBy: null,
      source: "web",
      storefrontChannelId,
      createdAt: "2026-03-03T14:15:00.000Z",
      updatedAt: "2026-03-03T15:00:00.000Z",
      cancelledAt: null,
      cancelReason: null,
      items: [item3],
    },
    {
      id: uuidV7(),
      tenantId,
      officeId,
      number: 1001,
      displayNumber: orderDisplayNumber(1001),
      customerId: firstCustomer.id,
      customerName: firstCustomer.name,
      customerPhone: firstCustomer.phone,
      shippingAddress: "House 14, Road 6, Dhanmondi, Dhaka",
      note: "Gift wrap requested",
      status: "delivered",
      subtotalMinor: sub1,
      discountMinor: 250,
      deliveryFeeMinor: 100,
      totalMinor: sub1 - 250 + 100,
      currency: DEFAULT_ORDER_CURRENCY,
      createdBy: null,
      source: "admin",
      storefrontChannelId: null,
      createdAt: now,
      updatedAt: "2026-03-02T11:00:00.000Z",
      cancelledAt: null,
      cancelReason: null,
      items: [item1, item2],
    },
  ];

  return { orders, nextOrderNumber: 1005 };
}

export function orderPageMeta(page: number, pageSize: number, totalItems: number) {
  return {
    page,
    pageSize,
    totalItems,
    totalPages: Math.ceil(totalItems / pageSize),
  };
}

export function matchesOrderSearch(order: OrderDetailDto, search: string): boolean {
  const trimmed = search.trim();
  if (!trimmed) return true;
  const q = trimmed.toLowerCase();
  const numStr = String(order.number);
  if (numStr.includes(q.replace(/^#/, ""))) return true;
  if (`#${numStr}`.toLowerCase().includes(q)) return true;
  if (order.customerName.toLowerCase().includes(q)) return true;
  if (order.customerPhone?.toLowerCase().includes(q)) return true;
  return false;
}
