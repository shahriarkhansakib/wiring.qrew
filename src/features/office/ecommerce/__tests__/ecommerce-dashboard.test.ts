import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api";
import type { AccessSnapshotDto, CommerceAnalyticsDto } from "@/contracts";
import { evaluateRoutePolicy, OFFICE_DASHBOARD_NAV_POLICY } from "@/lib/route-policies";
import { SEED_IDS } from "@/lib/seed-ids";
import { EcommerceDashboardView } from "../EcommerceDashboardView";

const mockAnalytics = vi.fn();
const mockSettings = vi.fn();
const mockCan = vi.fn();

vi.mock("@/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api")>();
  return {
    ...actual,
    useCommerceAnalytics: () => mockAnalytics(),
    useCommerceOfficeSettings: () => mockSettings(),
  };
});

vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: (perm: string) => ({ allowed: mockCan(perm) }),
}));

const SAMPLE_ANALYTICS: CommerceAnalyticsDto = {
  revenueByDay: [
    { date: "2026-03-01", revenueMinor: 12500, orderCount: 2 },
    { date: "2026-03-02", revenueMinor: 0, orderCount: 0 },
    { date: "2026-03-03", revenueMinor: 7500, orderCount: 1 },
  ],
  ordersByStatus: {
    pending: 1,
    confirmed: 1,
    shipped: 0,
    delivered: 1,
    cancelled: 1,
  },
  totals: {
    revenueMinor: 20000,
    orderCount: 3,
    averageOrderMinor: 6667,
    newCustomers: 2,
  },
  topVariants: [
    {
      variantId: "01960a90-0000-7000-8000-000000000001",
      productName: "Classic Crewneck Tee",
      sku: "TEE-S-BLK",
      options: { Size: "S", Color: "Black" },
      quantity: 5,
      revenueMinor: 12500,
    },
  ],
  lowStockCount: 3,
};

function renderDashboard(): string {
  return renderToStaticMarkup(
    React.createElement(EcommerceDashboardView, {
      tenantId: SEED_IDS.tenant.sst,
      officeId: SEED_IDS.office.chittagong,
      tenantSlug: "sst",
      officeSlug: "chittagong-store",
    })
  );
}

function makeSnapshot(permissions: string[]): AccessSnapshotDto {
  return {
    catalogVersion: "4.2.0",
    subject: {
      userId: SEED_IDS.user.rafiq,
      email: "rafiq@sst.com",
      name: "Rafiqul Islam",
    },
    grants: [
      {
        scope: {
          type: "office",
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        },
        permissions,
      },
    ],
    entitlements: [
      {
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.chittagong,
        modules: ["clients", "products", "inventory", "orders"],
      },
    ],
    issuedAt: new Date(Date.now() - 10_000).toISOString(),
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  };
}

describe("EcommerceDashboardView", () => {
  beforeEach(() => {
    mockAnalytics.mockReset();
    mockSettings.mockReset();
    mockCan.mockReset();
    mockSettings.mockReturnValue({
      isPending: false,
      isError: false,
      data: { currency: "BDT", minorUnits: 2 },
      error: null,
    });
  });

  describe("happy paths", () => {
    it("renders 30-day view with stat tiles, charts, top variants, and low-stock link", () => {
      mockCan.mockReturnValue(true);
      mockAnalytics.mockReturnValue({
        isPending: false,
        isError: false,
        data: SAMPLE_ANALYTICS,
        error: null,
        refetch: vi.fn(),
        isFetching: false,
      });

      const html = renderDashboard();
      expect(html).toContain("7 days");
      expect(html).toContain("30 days");
      expect(html).toContain("90 days");
      expect(html).toContain("Custom");
      expect(html).toContain("Booked Revenue");
      expect(html).toContain("Average Order");
      expect(html).toContain("New Customers");
      expect(html).toContain("Low-Stock Variants");
      expect(html).toContain("Revenue by day");
      expect(html).toContain("Orders by status");
      expect(html).toContain("Top 10 variants");
      expect(html).toContain("Classic Crewneck Tee");
      expect(html).toContain("TEE-S-BLK");
      expect(html).toContain('href="/office/sst/chittagong-store/inventory?lowStock=1"');
      expect(html).toContain('href="/office/sst/chittagong-store/orders?status=cancelled"');
    });
  });

  describe("edge cases", () => {
    it("renders zeros and an empty-state hint without errors for an empty office", () => {
      mockCan.mockReturnValue(true);
      mockAnalytics.mockReturnValue({
        isPending: false,
        isError: false,
        data: {
          revenueByDay: [{ date: "2026-03-15", revenueMinor: 0, orderCount: 0 }],
          ordersByStatus: { pending: 0, confirmed: 0, shipped: 0, delivered: 0, cancelled: 0 },
          totals: { revenueMinor: 0, orderCount: 0, averageOrderMinor: 0, newCustomers: 0 },
          topVariants: [],
          lowStockCount: 0,
        },
        error: null,
        refetch: vi.fn(),
        isFetching: false,
      });

      const html = renderDashboard();
      expect(html).toContain("No orders in this date range");
      expect(html).toContain("No variant sales in this range");
      expect(html).not.toContain("Unable to load");
    });

    it("renders loading skeletons while analytics query is pending", () => {
      mockCan.mockReturnValue(true);
      mockAnalytics.mockReturnValue({
        isPending: true,
        isError: false,
        data: undefined,
        error: null,
        refetch: vi.fn(),
        isFetching: true,
      });

      const html = renderDashboard();
      expect(html).toContain("Loading commerce analytics");
    });
  });

  describe("error cases", () => {
    it("hides the dashboard nav item when office.commerce.order.read is missing", () => {
      const stockOnlySnapshot = makeSnapshot(["office.commerce.stock.read"]);
      const result = evaluateRoutePolicy(OFFICE_DASHBOARD_NAV_POLICY, stockOnlySnapshot, {
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.chittagong,
      });
      expect(result.allowed).toBe(false);

      const bothSnapshot = makeSnapshot([
        "office.commerce.order.read",
        "office.commerce.stock.read",
      ]);
      const allowedResult = evaluateRoutePolicy(OFFICE_DASHBOARD_NAV_POLICY, bothSnapshot, {
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.chittagong,
      });
      expect(allowedResult.allowed).toBe(true);
    });

    it("renders access restricted without Retry when caller lacks analytics permissions", () => {
      mockCan.mockImplementation((perm: string) => perm === "office.commerce.stock.read");
      mockAnalytics.mockReturnValue({
        isPending: false,
        isError: false,
        data: undefined,
        error: null,
        refetch: vi.fn(),
        isFetching: false,
      });

      const html = renderDashboard();
      expect(html).toContain("Access restricted");
      expect(html).not.toContain("Retry");
    });

    it("renders inline alert with Retry on server error", () => {
      mockCan.mockReturnValue(true);
      mockAnalytics.mockReturnValue({
        isPending: false,
        isError: true,
        data: undefined,
        error: new ApiError({ status: 500, code: "INTERNAL_ERROR", message: "Analytics failed" }),
        refetch: vi.fn(),
        isFetching: false,
      });

      const html = renderDashboard();
      expect(html).toContain("Unable to load commerce analytics");
      expect(html).toContain("Analytics failed");
      expect(html).toContain("Retry");
    });
  });
});
