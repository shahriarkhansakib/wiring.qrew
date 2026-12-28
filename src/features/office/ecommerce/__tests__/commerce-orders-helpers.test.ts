import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import { queryKeys } from "@/api/query-keys";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { OrderDetailDto, OrderDto, OrderSource } from "@/contracts";
import {
  buildDateRangeBounds,
  computeOrderEstimate,
  extractInsufficientStockMessages,
  formatOrderNumber,
  getNextOrderActionLabel,
  getNextOrderStatus,
  getOrderActionAccess,
  getOrderSourceBadge,
  getOrderSourceLabel,
  mergeOrderDraftLines,
  readOrderFilters,
  type OrderDraftLine,
} from "../commerce-orders-helpers";
import { CommerceOrderDetailDrawer } from "../CommerceOrderDetailDrawer";
import { EcommerceOrdersView } from "../EcommerceOrdersView";

const TENANT_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000002";
const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000003";
const CUSTOMER_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000004";
const CHANNEL_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000009";

function makeOrder(overrides: Partial<OrderDto> = {}): OrderDto {
  return {
    id: "0195a1b2-3c4d-7e8f-9a0b-000000000010",
    tenantId: TENANT_ID,
    officeId: OFFICE_ID,
    number: 1001,
    displayNumber: "#1001",
    customerId: CUSTOMER_ID,
    customerName: "Nadia Rahman",
    customerPhone: "+8801712345678",
    shippingAddress: "House 14, Dhanmondi",
    note: null,
    status: "pending",
    subtotalMinor: 2500,
    discountMinor: 0,
    deliveryFeeMinor: 100,
    totalMinor: 2600,
    currency: "BDT",
    createdBy: null,
    source: "admin",
    storefrontChannelId: null,
    createdAt: "2026-03-04T09:30:00.000Z",
    updatedAt: "2026-03-04T09:30:00.000Z",
    cancelledAt: null,
    cancelReason: null,
    ...overrides,
  };
}

function makeOrderDetail(overrides: Partial<OrderDetailDto> = {}): OrderDetailDto {
  return {
    ...makeOrder(overrides),
    items: [],
    ...overrides,
  };
}

function renderWithQueryClient(qc: QueryClient, node: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(UiFeedbackProvider, null, node)
    )
  );
}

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
    it("reads the filters a dashboard link sets", () => {
      expect(readOrderFilters(new URLSearchParams("status=cancelled"))).toEqual({
        status: "cancelled",
        source: "",
      });
      expect(readOrderFilters(new URLSearchParams("source=web"))).toEqual({
        status: "",
        source: "web",
      });
    });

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

    it("resolves source badge and label for admin and web orders", () => {
      const adminOrder = makeOrder({ source: "admin", storefrontChannelId: null });
      const webOrder = makeOrder({ source: "web", storefrontChannelId: CHANNEL_ID });

      expect(getOrderSourceBadge(adminOrder)).toBeNull();
      expect(getOrderSourceLabel(adminOrder)).toBe("Staff");

      expect(getOrderSourceBadge(webOrder)).toEqual({ label: "Web", variant: "info" });
      expect(getOrderSourceLabel(webOrder)).toBe("Website");
    });

    it("shows the Web badge on web orders in the list and Website/Staff source in the drawer", () => {
      const webOrder = makeOrder({
        id: "0195a1b2-3c4d-7e8f-9a0b-000000000011",
        number: 1004,
        source: "web",
        storefrontChannelId: CHANNEL_ID,
      });
      const adminOrder = makeOrder({
        id: "0195a1b2-3c4d-7e8f-9a0b-000000000012",
        number: 1003,
        source: "admin",
        storefrontChannelId: null,
      });

      const listQc = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
      listQc.setQueryData(
        queryKeys.office.settings.commerce(TENANT_ID, OFFICE_ID),
        { currency: "BDT", minorUnits: 2 }
      );
      listQc.setQueryData(
        queryKeys.commerce.orders(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 20 }),
        {
          items: [webOrder, adminOrder],
          meta: { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 },
        }
      );
      const listHtml = renderWithQueryClient(
        listQc,
        React.createElement(EcommerceOrdersView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(listHtml).toContain("#1004");
      expect(listHtml).toContain("#1003");
      expect(listHtml.match(/qrew-ui-badge--info[^>]*>Web<\/span>/g)).toHaveLength(1);

      const webDrawerQc = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
      webDrawerQc.setQueryData(
        queryKeys.commerce.orderDetail(TENANT_ID, OFFICE_ID, webOrder.id),
        makeOrderDetail(webOrder)
      );
      const webDrawerHtml = renderWithQueryClient(
        webDrawerQc,
        React.createElement(CommerceOrderDetailDrawer, {
          open: true,
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          orderId: webOrder.id,
          onClose: () => {},
        })
      );
      expect(webDrawerHtml).toContain("Source");
      expect(webDrawerHtml).toContain("Website");
      expect(webDrawerHtml).not.toContain("Staff");

      const adminDrawerQc = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
      adminDrawerQc.setQueryData(
        queryKeys.commerce.orderDetail(TENANT_ID, OFFICE_ID, adminOrder.id),
        makeOrderDetail(adminOrder)
      );
      const adminDrawerHtml = renderWithQueryClient(
        adminDrawerQc,
        React.createElement(CommerceOrderDetailDrawer, {
          open: true,
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          orderId: adminOrder.id,
          onClose: () => {},
        })
      );
      expect(adminDrawerHtml).toContain("Source");
      expect(adminDrawerHtml).toContain("Staff");
      expect(adminDrawerHtml).not.toContain("Website");
    });
  });

  describe("edge cases", () => {
    it("treats web orders with null storefrontChannelId as Website with a Web badge", () => {
      const webNullChannel = makeOrder({ source: "web", storefrontChannelId: null });
      const adminWithChannel = makeOrder({ source: "admin", storefrontChannelId: CHANNEL_ID });

      expect(getOrderSourceBadge(webNullChannel)).toEqual({ label: "Web", variant: "info" });
      expect(getOrderSourceLabel(webNullChannel)).toBe("Website");

      expect(getOrderSourceBadge(adminWithChannel)).toBeNull();
      expect(getOrderSourceLabel(adminWithChannel)).toBe("Staff");
    });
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
    it("ignores unknown filters in the address instead of sending them", () => {
      expect(readOrderFilters(new URLSearchParams("status=open&source=shop"))).toEqual({
        status: "",
        source: "",
      });
      expect(readOrderFilters(null)).toEqual({ status: "", source: "" });
    });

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

    it("falls back safely without a badge when runtime order source is unrecognized", () => {
      const invalidOrder = {
        source: "pos" as OrderSource,
        storefrontChannelId: null,
      };
      expect(getOrderSourceBadge(invalidOrder)).toBeNull();
      expect(getOrderSourceLabel(invalidOrder)).toBe("Unknown");
    });
  });
});
