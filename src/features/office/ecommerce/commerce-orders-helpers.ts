import { isApiError } from "@/api";
import type { BadgeVariant } from "@/components/ui";
import { OrderSourceSchema, OrderStatusSchema, type OrderDto, type OrderStatus } from "@/contracts";

export const ORDER_STATUS_LIST: readonly OrderStatus[] = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
];

export const ORDER_STATUS_LABELS: Readonly<Record<OrderStatus, string>> = {
  pending: "Pending",
  confirmed: "Confirmed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const ORDER_STATUS_BADGE_VARIANT: Readonly<Record<OrderStatus, BadgeVariant>> = {
  pending: "warning",
  confirmed: "info",
  shipped: "info",
  delivered: "success",
  cancelled: "danger",
};

const NEXT_ORDER_STATUS: Readonly<Record<OrderStatus, OrderStatus | null>> = {
  pending: "confirmed",
  confirmed: "shipped",
  shipped: "delivered",
  delivered: null,
  cancelled: null,
};

const NEXT_ACTION_LABEL: Readonly<Record<OrderStatus, string | null>> = {
  pending: "Confirm order",
  confirmed: "Mark shipped",
  shipped: "Mark delivered",
  delivered: null,
  cancelled: null,
};

export function formatOrderNumber(number: number): string {
  return `#${number}`;
}

export interface OrderSourceBadge {
  readonly label: string;
  readonly variant: BadgeVariant;
}

/** Returns a compact badge descriptor for storefront (`web`) orders, or `null` for staff (`admin`) orders. */
export function getOrderSourceBadge(
  order: Pick<OrderDto, "source" | "storefrontChannelId">
): OrderSourceBadge | null {
  if (order.source === "web") {
    return { label: "Web", variant: "info" };
  }
  return null;
}

/** Human-readable order source label for the detail drawer. */
export function getOrderSourceLabel(
  order: Pick<OrderDto, "source" | "storefrontChannelId">
): string {
  if (order.source === "web") return "Website";
  if (order.source === "admin") return "Staff";
  return "Unknown";
}

export function getNextOrderStatus(status: OrderStatus): OrderStatus | null {
  return NEXT_ORDER_STATUS[status];
}

export function getNextOrderActionLabel(status: OrderStatus): string | null {
  return NEXT_ACTION_LABEL[status];
}

export function canCancelOrderStatus(status: OrderStatus): boolean {
  return status === "pending" || status === "confirmed";
}

export function getOrderActionAccess(params: {
  readonly status: OrderStatus;
  readonly canUpdatePerm: boolean;
  readonly canCancelPerm: boolean;
}): {
  readonly nextStatus: OrderStatus | null;
  readonly nextActionLabel: string | null;
  readonly canAdvance: boolean;
  readonly canCancel: boolean;
} {
  const nextStatus = getNextOrderStatus(params.status);
  const nextActionLabel = getNextOrderActionLabel(params.status);
  return {
    nextStatus,
    nextActionLabel,
    canAdvance: Boolean(nextStatus && params.canUpdatePerm),
    canCancel: canCancelOrderStatus(params.status) && params.canCancelPerm,
  };
}

export interface OrderDraftLine {
  readonly variantId: string;
  readonly productName: string;
  readonly sku: string;
  readonly options: Readonly<Record<string, string>>;
  readonly unitPriceMinor: number;
  readonly stockOnHand: number;
  readonly quantity: number;
}

/** Merges duplicate variantIds into one line, summing quantities and keeping first-seen order. */
export function mergeOrderDraftLines(lines: readonly OrderDraftLine[]): OrderDraftLine[] {
  const result: OrderDraftLine[] = [];
  const indexByVariant = new Map<string, number>();

  for (const line of lines) {
    const qty = Math.max(1, Math.trunc(line.quantity));
    const existingIndex = indexByVariant.get(line.variantId);
    if (existingIndex !== undefined) {
      const existing = result[existingIndex]!;
      result[existingIndex] = {
        ...existing,
        quantity: existing.quantity + qty,
      };
    } else {
      indexByVariant.set(line.variantId, result.length);
      result.push({ ...line, quantity: qty });
    }
  }
  return result;
}

export function computeOrderEstimate(params: {
  readonly lines: readonly OrderDraftLine[];
  readonly discountMinor: number;
  readonly deliveryFeeMinor: number;
}): {
  readonly subtotalMinor: number;
  readonly discountExceedsSubtotal: boolean;
  readonly totalMinor: number;
} {
  const subtotalMinor = params.lines.reduce(
    (sum, line) => sum + line.unitPriceMinor * line.quantity,
    0
  );
  const discountExceedsSubtotal = params.discountMinor > subtotalMinor;
  const clampedDiscount = Math.min(params.discountMinor, subtotalMinor);
  const totalMinor = Math.max(0, subtotalMinor - clampedDiscount + params.deliveryFeeMinor);
  return {
    subtotalMinor,
    discountExceedsSubtotal,
    totalMinor,
  };
}

/** The filters a dashboard link sets with `?status=` and `?source=`. Unknown values are ignored. */
export function readOrderFilters(params: { get(name: string): string | null } | null): {
  readonly status: OrderStatus | "";
  readonly source: OrderDto["source"] | "";
} {
  const status = OrderStatusSchema.safeParse(params?.get("status"));
  const source = OrderSourceSchema.safeParse(params?.get("source"));
  return { status: status.success ? status.data : "", source: source.success ? source.data : "" };
}

export function buildDateRangeBounds(
  fromDate: string,
  toDate: string
): { readonly from?: string; readonly to?: string } {
  const from = fromDate.trim() ? `${fromDate.trim()}T00:00:00.000Z` : undefined;
  const to = toDate.trim() ? `${toDate.trim()}T23:59:59.999Z` : undefined;
  return {
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}

export function extractInsufficientStockMessages(error: unknown): {
  readonly isInsufficientStock: boolean;
  readonly messages: readonly string[];
  readonly lineErrors: Readonly<Record<number, string>>;
} {
  if (!isApiError(error) || error.code !== "INSUFFICIENT_STOCK") {
    return { isInsufficientStock: false, messages: [], lineErrors: {} };
  }
  const messages: string[] = [];
  const lineErrors: Record<number, string> = {};
  for (const detail of error.details) {
    messages.push(detail.message);
    const match = /^(?:items|lines)\.(\d+)\.quantity$/.exec(detail.field ?? "");
    if (match) {
      const idx = Number.parseInt(match[1]!, 10);
      if (!Number.isNaN(idx)) {
        lineErrors[idx] = detail.message;
      }
    }
  }
  return {
    isInsufficientStock: true,
    messages: messages.length > 0 ? messages : [error.message],
    lineErrors,
  };
}
