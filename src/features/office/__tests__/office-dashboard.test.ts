import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api";
import type { OfficeSummaryDto } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { OfficeDashboardView } from "../OfficeDashboardView";

const mockOfficeSummary = vi.fn();
const mockCan = vi.fn();

vi.mock("@/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api")>();
  return {
    ...actual,
    useOfficeSummary: () => mockOfficeSummary(),
  };
});

vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: (perm: string) => ({ allowed: mockCan(perm) }),
}));

const FULL_SUMMARY: OfficeSummaryDto = {
  timeZone: "Asia/Dhaka",
  todayOrdersByStatus: {
    pending: 2,
    confirmed: 3,
    shipped: 1,
    delivered: 4,
    cancelled: 0,
  },
  pendingOrders: 5,
  todayOrdersBySource: { web: 6, admin: 4 },
  lowStockVariantCount: 3,
};

function renderDashboard(): string {
  return renderToStaticMarkup(
    React.createElement(OfficeDashboardView, {
      tenantId: SEED_IDS.tenant.sst,
      officeId: SEED_IDS.office.chittagong,
      tenantSlug: "sst",
      officeSlug: "chittagong-store",
    })
  );
}

describe("OfficeDashboardView", () => {
  beforeEach(() => {
    mockOfficeSummary.mockReset();
    mockCan.mockReset();
  });

  describe("happy paths", () => {
    it("renders all permitted order and stock tiles with filtered links", () => {
      mockCan.mockReturnValue(true);
      mockOfficeSummary.mockReturnValue({
        isPending: false,
        isError: false,
        data: FULL_SUMMARY,
        error: null,
        refetch: vi.fn(),
        isFetching: false,
      });

      const html = renderDashboard();
      expect(html).toContain("Today&#x27;s Orders");
      expect(html).toContain("Pending Orders");
      expect(html).toContain("Web Orders Today");
      expect(html).toContain("Low-Stock Variants");
      expect(html).toContain('href="/office/sst/chittagong-store/orders?status=pending"');
      expect(html).toContain('href="/office/sst/chittagong-store/orders?source=web"');
      expect(html).toContain('href="/office/sst/chittagong-store/inventory"');
    });
  });

  describe("edge cases", () => {
    it("hides omitted fields and unpermitted tiles instead of showing 0", () => {
      mockCan.mockImplementation((perm: string) => perm === "office.commerce.stock.read");
      mockOfficeSummary.mockReturnValue({
        isPending: false,
        isError: false,
        data: {
          timeZone: "Asia/Dhaka",
          lowStockVariantCount: 2,
        },
        error: null,
        refetch: vi.fn(),
        isFetching: false,
      });

      const html = renderDashboard();
      expect(html).toContain("Low-Stock Variants");
      expect(html).not.toContain("Pending Orders");
      expect(html).not.toContain("Web Orders Today");
    });

    it("renders empty state when no tiles are permitted or returned", () => {
      mockCan.mockReturnValue(false);
      mockOfficeSummary.mockReturnValue({
        isPending: false,
        isError: false,
        data: { timeZone: "Asia/Dhaka" },
        error: null,
        refetch: vi.fn(),
        isFetching: false,
      });

      const html = renderDashboard();
      expect(html).toContain("No summary tiles available");
    });

    it("renders loading skeleton while summary is pending", () => {
      mockCan.mockReturnValue(true);
      mockOfficeSummary.mockReturnValue({
        isPending: true,
        isError: false,
        data: undefined,
        error: null,
        refetch: vi.fn(),
        isFetching: true,
      });

      const html = renderDashboard();
      expect(html).toContain("Loading");
    });
  });

  describe("error cases", () => {
    it("renders inline alert with Retry on server error", () => {
      mockCan.mockReturnValue(true);
      mockOfficeSummary.mockReturnValue({
        isPending: false,
        isError: true,
        data: undefined,
        error: new ApiError({ status: 500, code: "INTERNAL_ERROR", message: "Summary down" }),
        refetch: vi.fn(),
        isFetching: false,
      });

      const html = renderDashboard();
      expect(html).toContain("Unable to load");
      expect(html).toContain("Summary down");
      expect(html).toContain("Retry");
    });
  });
});
