import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api";
import type { OfficeSummaryDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { SEED_IDS } from "@/lib/seed-ids";
import { OfficeDashboardView } from "../OfficeDashboardView";

const mockOfficeSummary = vi.fn();
const mockCommerceAnalytics = vi.fn();
const mockCan = vi.fn();
const mockFiles = vi.fn();
const mockRequisitions = vi.fn();
const mockInvoices = vi.fn();
const mockFinance = vi.fn();
const mockSettings = vi.fn();

vi.mock("@/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api")>();
  return {
    ...actual,
    useOfficeSummary: () => mockOfficeSummary(),
    useCommerceAnalytics: (...args: unknown[]) => mockCommerceAnalytics(...args),
    useQrewOfficeFiles: (...args: unknown[]) => mockFiles(...args),
    useOfficeRequisitions: (...args: unknown[]) => mockRequisitions(...args),
    useInvoices: (...args: unknown[]) => mockInvoices(...args),
    useFinanceSummary: (...args: unknown[]) => mockFinance(...args),
    useCommerceOfficeSettings: (...args: unknown[]) => mockSettings(...args),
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

const WORK_PERMISSIONS = [
  "office.ops.file.read",
  "office.finance.ledger.read",
  "office.requisition.read",
  "office.requisition.read_all",
  "office.invoice.read",
];
const SHOP_PERMISSIONS = ["office.commerce.order.read", "office.commerce.stock.read"];

function allow(...permissions: string[]) {
  mockCan.mockImplementation((perm: string) => permissions.includes(perm));
}

const ok = (data: unknown) => ({
  isPending: false,
  isError: false,
  isFetching: false,
  error: null,
  data,
  refetch: vi.fn(),
});
const failed = (status: number, message: string) => ({
  ...ok(undefined),
  isError: true,
  error: new ApiError({ status, code: status === 403 ? "FORBIDDEN" : "INTERNAL_ERROR", message }),
});
/** A finance summary with what is owed in each currency, as Qrew orders them. */
const owed = (...rows: [currency: string, totalOwedMinor: number][]) => ({
  byCurrency: rows.map(([currency, totalOwedMinor]) => ({ currency, totalOwedMinor })),
});
const count = (totalItems: number) => ok({ data: [], meta: { totalItems } });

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
    mockCommerceAnalytics.mockReset().mockReturnValue(
      ok({
        revenueByDay: [],
        ordersByStatus: { pending: 0, confirmed: 0, shipped: 0, delivered: 0, cancelled: 0 },
        totals: { revenueMinor: 0, orderCount: 0, averageOrderMinor: 0, newCustomers: 0 },
        topVariants: [],
        lowStockCount: 0,
      })
    );
    mockCan.mockReset();
    mockFiles.mockReset().mockReturnValue(count(7));
    mockRequisitions.mockReset().mockReturnValue(count(2));
    mockInvoices.mockReset().mockReturnValue(count(0));
    mockFinance.mockReset().mockReturnValue(ok(owed(["BDT", 85000])));
    mockSettings.mockReset().mockReturnValue(ok({ currency: "BDT" }));
  });

  describe("happy paths", () => {
    it("shows an agency its own work, and asks for nothing about orders or stock", () => {
      allow(...WORK_PERMISSIONS);
      const html = renderDashboard();
      expect(html).toMatch(/Open Files.*>7</);
      expect(html).toMatch(/Owed by Clients.*850/);
      expect(html).not.toContain("Balances in");
      expect(html).toMatch(/Requisitions waiting.*>2</);
      for (const view of ["files", "finances", "requisitions", "invoices"]) {
        expect(html).toContain(`href="/office/sst/chittagong-store/${view}"`);
      }
      expect(mockOfficeSummary).not.toHaveBeenCalled();
    });

    it("counts on the server, never by reading rows", () => {
      allow(...WORK_PERMISSIONS);
      renderDashboard();
      expect(mockFiles.mock.calls[0][2]).toEqual({ lifecycle: "open", page: 1, pageSize: 1 });
      expect(mockRequisitions.mock.calls[0][2]).toMatchObject({ status: "pending", pageSize: 1 });
      expect(mockInvoices.mock.calls[0][2]).toMatchObject({ status: "draft", pageSize: 1 });
    });

    it("shows work and shop sections together, work first", () => {
      allow(...WORK_PERMISSIONS, ...SHOP_PERMISSIONS);
      mockOfficeSummary.mockReturnValue(ok(FULL_SUMMARY));
      const html = renderDashboard();
      expect(html.indexOf("Open Files")).toBeLessThan(html.indexOf("Pending Orders"));
    });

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

    it("lists every currency that is owed, the office's first, and never adds them up", () => {
      allow("office.finance.ledger.read");
      mockFinance.mockReturnValue(ok(owed(["BDT", 5000000], ["EUR", 0], ["USD", 120000])));
      const value = /qrew-ui-stat-value">([^<]*)</.exec(renderDashboard())?.[1];
      expect(value?.split("\n")).toEqual([
        formatMoney(5000000, "BDT"),
        `${formatMoney(120000, "USD")} USD`,
      ]);
    });

    it("shows only the other currency when nothing is owed in the office's", () => {
      allow("office.finance.ledger.read");
      mockFinance.mockReturnValue(ok(owed(["BDT", 0], ["USD", 120000])));
      const value = /qrew-ui-stat-value">([^<]*)</.exec(renderDashboard())?.[1];
      expect(value).toBe(`${formatMoney(120000, "USD")} USD`);
    });

    it("shows zero in the office currency when nobody owes anything", () => {
      allow("office.finance.ledger.read");
      mockFinance.mockReturnValue(ok(owed(["BDT", 0], ["USD", 0])));
      const value = /qrew-ui-stat-value">([^<]*)</.exec(renderDashboard())?.[1];
      expect(value).toBe(formatMoney(0, "BDT"));
    });

    it("shows zero as 0", () => {
      allow("office.invoice.read");
      expect(renderDashboard()).toMatch(/Draft Invoices.*>0</);
    });

    it("sends no request for a tile the person may not see", () => {
      allow("office.requisition.read", "office.requisition.approve");
      const html = renderDashboard();
      expect(html).toContain("Requisitions waiting");
      expect(html).not.toContain("Open Files");
      for (const hook of [mockFiles, mockInvoices, mockFinance, mockOfficeSummary]) {
        expect(hook).not.toHaveBeenCalled();
      }
    });

    it("does not tell someone who sees only their own requests to decide on them", () => {
      allow("office.requisition.read");
      const html = renderDashboard();
      expect(html).not.toContain("Requisitions waiting");
      expect(html).toContain('href="/office/sst/chittagong-store/requisitions"');
      expect(mockRequisitions).not.toHaveBeenCalled();
    });

    it("welcomes someone without tiles with links to the pages they can open", () => {
      allow("office.client.read", "office.expense.read");
      const html = renderDashboard();
      expect(html).toContain("Welcome");
      expect(html).toContain('href="/office/sst/chittagong-store/clients"');
      expect(html).toContain('href="/office/sst/chittagong-store/expenses"');
      expect(html).not.toContain("/wallets");
      expect(html).not.toMatch(/permission|role/i);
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
    it("keeps the other tiles when one request fails", () => {
      allow(...WORK_PERMISSIONS);
      mockFiles.mockReturnValue(failed(500, "Files down"));
      const html = renderDashboard();
      expect(html).toContain("Could not load Open Files");
      expect(html).toContain("Files down");
      expect(html).toContain("Requisitions waiting");
    });

    it("hides a tile the server refuses", () => {
      allow(...WORK_PERMISSIONS);
      mockFiles.mockReturnValue(failed(403, "No"));
      const html = renderDashboard();
      expect(html).not.toContain("Open Files");
      expect(html).toContain("Draft Invoices");
    });

    it("shows the server's message instead of an amount when the summary fails", () => {
      allow("office.finance.ledger.read");
      mockFinance.mockReturnValue(failed(500, "Summary of money down"));
      const html = renderDashboard();
      expect(html).toContain("Summary of money down");
      expect(html).not.toContain("qrew-ui-stat-value");
    });

    it("shows the code of a currency it does not know", () => {
      allow("office.finance.ledger.read");
      mockFinance.mockReturnValue(ok(owed(["BDT", 0], ["XXQ", 1200])));
      const value = /qrew-ui-stat-value">([^<]*)</.exec(renderDashboard())?.[1];
      expect(value).toMatch(/XXQ/);
      expect(value?.match(/XXQ/g)).toHaveLength(1);
    });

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
