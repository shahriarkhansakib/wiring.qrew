import { describe, expect, it } from "vitest";
import type { EcommerceOrderDto, EcommerceProductDto, EcommerceReviewDto } from "@/contracts";
import {
  computeRevenueSummary,
  formatIsoDate,
  getAvailableUnits,
  getProductRatingMetrics,
  getStockStatus,
  sortProducts,
} from "../ecommerce-helpers";

function makeProduct(overrides: Partial<EcommerceProductDto> = {}): EcommerceProductDto {
  return {
    id: "0195a1b2-3c4d-7e8f-9a0b-000000000001",
    officeId: "0195a1b2-3c4d-7e8f-9a0b-000000000000",
    name: "Sundarban Honey",
    sku: "QW-HNY-250",
    priceMinor: 85000,
    currency: "USD",
    stock: 10,
    committed: 2,
    unavailable: 1,
    incoming: 0,
    minimum: 5,
    category: "Food & Beverage",
    description: "Wildflower honey",
    image: null,
    lifecycleStatus: "active",
    fields: {},
    createdAt: "2026-11-20T06:00:00.000Z",
    updatedAt: "2026-11-20T06:00:00.000Z",
    archivedAt: null,
    ...overrides,
  };
}

describe("ecommerce-helpers", () => {
  describe("happy paths", () => {
    it("computes available stock and stock status accurately", () => {
      const inStock = makeProduct({ stock: 20, committed: 2, unavailable: 1, minimum: 5 });
      expect(getAvailableUnits(inStock)).toBe(17);
      expect(getStockStatus(inStock)).toBe("In Stock");

      const lowStock = makeProduct({ stock: 6, committed: 2, unavailable: 0, minimum: 5 });
      expect(getAvailableUnits(lowStock)).toBe(4);
      expect(getStockStatus(lowStock)).toBe("Low Stock");
    });

    it("calculates published rating metrics and sorts products", () => {
      const p1 = makeProduct({ id: "0195a1b2-3c4d-7e8f-9a0b-000000000001", name: "Beta", priceMinor: 5000 });
      const p2 = makeProduct({ id: "0195a1b2-3c4d-7e8f-9a0b-000000000002", name: "Alpha", priceMinor: 9000 });
      const reviews: EcommerceReviewDto[] = [
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-000000000010",
          officeId: p1.officeId,
          orderId: "0195a1b2-3c4d-7e8f-9a0b-000000000020",
          orderCode: "ORD-1001",
          productId: p1.id,
          productName: p1.name,
          customerId: null,
          customerName: "Farzana",
          rating: 5,
          comment: "Great",
          status: "Published",
          createdAt: "2026-11-22T06:00:00.000Z",
        },
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-000000000011",
          officeId: p1.officeId,
          orderId: "0195a1b2-3c4d-7e8f-9a0b-000000000020",
          orderCode: "ORD-1001",
          productId: p1.id,
          productName: p1.name,
          customerId: null,
          customerName: "Hidden",
          rating: 1,
          comment: "Hidden",
          status: "Hidden",
          createdAt: "2026-11-22T06:00:00.000Z",
        },
      ];

      expect(getProductRatingMetrics(p1.id, reviews)).toEqual({
        average: 5,
        publishedCount: 1,
        totalCount: 2,
      });
      expect(sortProducts([p1, p2], "name", reviews).map((p) => p.name)).toEqual(["Alpha", "Beta"]);
      expect(sortProducts([p1, p2], "price-desc", reviews).map((p) => p.name)).toEqual(["Alpha", "Beta"]);
    });

    it("computes revenue summary only from Shipped and Delivered orders", () => {
      const orders: EcommerceOrderDto[] = [
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-000000000030",
          orderCode: "ORD-1",
          officeId: "0195a1b2-3c4d-7e8f-9a0b-000000000000",
          customerId: null,
          customerName: "Nadia",
          email: "",
          phone: "",
          address: "",
          items: [{ productId: "0195a1b2-3c4d-7e8f-9a0b-000000000001", productName: "Honey", quantity: 1, unitPriceMinor: 5000 }],
          totalMinor: 5000,
          currency: "USD",
          paymentStatus: "Paid",
          paymentReference: "ORD-1",
          status: "Delivered",
          shippingMethod: "Courier",
          shippingReference: "OK",
          stockCommitted: false,
          stockDeducted: true,
          fields: {},
          createdAt: "2026-11-20T06:00:00.000Z",
          updatedAt: "2026-11-20T06:00:00.000Z",
        },
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-000000000031",
          orderCode: "ORD-2",
          officeId: "0195a1b2-3c4d-7e8f-9a0b-000000000000",
          customerId: null,
          customerName: "Imran",
          email: "",
          phone: "",
          address: "",
          items: [{ productId: "0195a1b2-3c4d-7e8f-9a0b-000000000001", productName: "Honey", quantity: 1, unitPriceMinor: 9000 }],
          totalMinor: 9000,
          currency: "USD",
          paymentStatus: "Due",
          paymentReference: "ORD-2",
          status: "Pending",
          shippingMethod: "Courier",
          shippingReference: "",
          stockCommitted: true,
          stockDeducted: false,
          fields: {},
          createdAt: "2026-11-21T06:00:00.000Z",
          updatedAt: "2026-11-21T06:00:00.000Z",
        },
      ];
      const summary = computeRevenueSummary(orders);
      expect(summary.totalRevenueMinor).toBe(5000);
      expect(summary.buckets).toHaveLength(1);
    });
  });

  describe("edge cases", () => {
    it("clamps negative computed availability to zero and reports Out of Stock", () => {
      const overCommitted = makeProduct({ stock: 2, committed: 5, unavailable: 1, minimum: 3 });
      expect(getAvailableUnits(overCommitted)).toBe(0);
      expect(getStockStatus(overCommitted)).toBe("Out of Stock");
    });

    it("handles empty orders and empty reviews", () => {
      expect(computeRevenueSummary([])).toEqual({ totalRevenueMinor: 0, buckets: [] });
      expect(getProductRatingMetrics("0195a1b2-3c4d-7e8f-9a0b-000000000001", [])).toEqual({
        average: 0,
        publishedCount: 0,
        totalCount: 0,
      });
    });
  });

  describe("error cases", () => {
    it("returns raw string when ISO date is malformed", () => {
      expect(formatIsoDate("not-a-date")).toBe("not-a-date");
    });
  });
});
