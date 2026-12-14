import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import {
  buildDateRangeBounds,
  computeOrderEstimate,
  extractInsufficientStockMessages,
  formatOrderNumber,
  getNextOrderActionLabel,
  getNextOrderStatus,
  getOrderActionAccess,
  mergeOrderDraftLines,
  type OrderDraftLine,
} from "../commerce-orders-helpers";

function makeLine(overrides: Partial<OrderDraftLine> = {}): OrderDraftLine {
  return {
    variantId: "v-1",
    productName: "Tee",
    sku: "TEE-S",
    options: { Size: "S" },
    unitPriceMinor: 1000,
    stockOnHand: 10,
    quantity: 1,
    ...overrides,
  };
}

describe("commerce-orders-helpers", () => {
  describe("happy paths", () => {
    it("formats order numbers and resolves next status progression", () => {
      expect(formatOrderNumber(1001)).toBe("#1001");
      expect(getNextOrderStatus("pending")).toBe("confirmed");
      expect(getNextOrderStatus("confirmed")).toBe("shipped");
      expect(getNextOrderStatus("shipped")).toBe("delivered");
      expect(getNextOrderActionLabel("pending")).toBe("Confirm order");
      expect(getNextOrderActionLabel("confirmed")).toBe("Mark shipped");
      expect(getNextOrderActionLabel("shipped")).toBe("Mark delivered");
    });

    it("gates actions by status and permissions", () => {
      expect(
        getOrderActionAccess({ status: "pending", canUpdatePerm: true, canCancelPerm: true })
      ).toEqual({
        nextStatus: "confirmed",
        nextActionLabel: "Confirm order",
        canAdvance: true,
        canCancel: true,
      });

      expect(
        getOrderActionAccess({ status: "shipped", canUpdatePerm: true, canCancelPerm: true })
      ).toEqual({
        nextStatus: "delivered",
        nextActionLabel: "Mark delivered",
        canAdvance: true,
        canCancel: false,
      });
    });

    it("computes client order estimate and date range bounds", () => {
      const estimate = computeOrderEstimate({
        lines: [makeLine({ unitPriceMinor: 1500, quantity: 2 }), makeLine({ variantId: "v-2", unitPriceMinor: 500, quantity: 1 })],
        discountMinor: 300,
        deliveryFeeMinor: 120,
      });
      expect(estimate).toEqual({
        subtotalMinor: 3500,
        discountExceedsSubtotal: false,
        totalMinor: 3320,
      });

      expect(buildDateRangeBounds("2026-03-01", "2026-03-05")).toEqual({
        from: "2026-03-01T00:00:00.000Z",
        to: "2026-03-05T23:59:59.999Z",
      });
    });
  });

  describe("edge cases", () => {
    it("merges duplicate variants into one line summing quantities", () => {
      const merged = mergeOrderDraftLines([
        makeLine({ variantId: "v-1", quantity: 2 }),
        makeLine({ variantId: "v-2", sku: "TEE-M", quantity: 1 }),
        makeLine({ variantId: "v-1", quantity: 3 }),
      ]);
      expect(merged).toHaveLength(2);
      expect(merged[0]!.quantity).toBe(5);
      expect(merged[1]!.quantity).toBe(1);
    });

    it("offers no transitions or cancel for delivered or cancelled orders", () => {
      expect(
        getOrderActionAccess({ status: "delivered", canUpdatePerm: true, canCancelPerm: true })
      ).toEqual({
        nextStatus: null,
        nextActionLabel: null,
        canAdvance: false,
        canCancel: false,
      });
      expect(
        getOrderActionAccess({ status: "cancelled", canUpdatePerm: true, canCancelPerm: true })
      ).toEqual({
        nextStatus: null,
        nextActionLabel: null,
        canAdvance: false,
        canCancel: false,
      });
      expect(buildDateRangeBounds("", "")).toEqual({});
    });
  });

  describe("error cases", () => {
    it("flags discount exceeding subtotal and hides actions when permissions are denied", () => {
      const estimate = computeOrderEstimate({
        lines: [makeLine({ unitPriceMinor: 500, quantity: 1 })],
        discountMinor: 800,
        deliveryFeeMinor: 100,
      });
      expect(estimate.discountExceedsSubtotal).toBe(true);
      expect(estimate.totalMinor).toBe(100);

      expect(
        getOrderActionAccess({ status: "pending", canUpdatePerm: false, canCancelPerm: false })
      ).toEqual({
        nextStatus: "confirmed",
        nextActionLabel: "Confirm order",
        canAdvance: false,
        canCancel: false,
      });
    });

    it("extracts 409 INSUFFICIENT_STOCK details and ignores other errors", () => {
      const stockErr = new ApiError({
        status: 409,
        code: "INSUFFICIENT_STOCK",
        message: "Not enough stock",
        details: [
          { field: "items.1.quantity", message: "Only 2 of JKT-L left", code: "insufficient_stock" },
          { field: "lines.0.quantity", message: "Only 1 of TEE-S left", code: "insufficient_stock" },
        ],
      });
      expect(extractInsufficientStockMessages(stockErr)).toEqual({
        isInsufficientStock: true,
        messages: ["Only 2 of JKT-L left", "Only 1 of TEE-S left"],
        lineErrors: { 0: "Only 1 of TEE-S left", 1: "Only 2 of JKT-L left" },
      });

      const otherErr = new ApiError({
        status: 409,
        code: "ORDER_INVALID_TRANSITION",
        message: "Invalid transition",
      });
      expect(extractInsufficientStockMessages(otherErr)).toEqual({
        isInsufficientStock: false,
        messages: [],
        lineErrors: {},
      });
    });
  });
});
