import { describe, expect, it } from "vitest";
import type { CommerceAnalyticsDto } from "@/contracts";
import {
  addCalendarDays,
  buildPresetDateRange,
  buildRevenueChartBars,
  buildStatusBreakdown,
  countInclusiveDays,
  formatAnalyticsMoney,
  getTodayInDhaka,
  isAnalyticsRangeEmpty,
  validateAnalyticsDateRange,
} from "../commerce-analytics-helpers";

const SAMPLE_ANALYTICS: CommerceAnalyticsDto = {
  revenueByDay: [
    { date: "2026-03-01", revenueMinor: 5000, orderCount: 1 },
    { date: "2026-03-02", revenueMinor: 0, orderCount: 0 },
    { date: "2026-03-03", revenueMinor: 10000, orderCount: 2 },
  ],
  ordersByStatus: {
    pending: 1,
    confirmed: 1,
    shipped: 0,
    delivered: 1,
    cancelled: 1,
  },
  totals: {
    revenueMinor: 15000,
    orderCount: 3,
    averageOrderMinor: 5000,
    newCustomers: 2,
  },
  topVariants: [],
  lowStockCount: 1,
};

describe("commerce-analytics-helpers", () => {
  describe("happy paths", () => {
    it("builds inclusive 7, 30, and 90 day presets in Asia/Dhaka", () => {
      const fixedNow = new Date("2026-03-30T10:00:00.000Z");
      expect(getTodayInDhaka(fixedNow)).toBe("2026-03-30");

      const r7 = buildPresetDateRange("7d", fixedNow);
      expect(r7).toEqual({ from: "2026-03-24", to: "2026-03-30" });
      expect(countInclusiveDays(r7.from, r7.to)).toBe(7);

      const r30 = buildPresetDateRange("30d", fixedNow);
      expect(r30).toEqual({ from: "2026-03-01", to: "2026-03-30" });
      expect(countInclusiveDays(r30.from, r30.to)).toBe(30);

      const r90 = buildPresetDateRange("90d", fixedNow);
      expect(countInclusiveDays(r90.from, r90.to)).toBe(90);
    });

    it("scales revenue bars proportionally and computes status percentages", () => {
      const bars = buildRevenueChartBars(SAMPLE_ANALYTICS.revenueByDay);
      expect(bars.map((b) => b.heightPct)).toEqual([50, 0, 100]);

      const breakdown = buildStatusBreakdown(SAMPLE_ANALYTICS.ordersByStatus);
      expect(breakdown.totalAllStatuses).toBe(4);
      expect(breakdown.segments.find((s) => s.status === "cancelled")?.percent).toBe(25);
      expect(isAnalyticsRangeEmpty(SAMPLE_ANALYTICS)).toBe(false);
    });

    it("formats money with office currency or neutral decimal fallback", () => {
      expect(formatAnalyticsMoney(15000, "BDT")).toContain("150");
      expect(formatAnalyticsMoney(15000, null)).toBe("150.00");
    });
  });

  describe("edge cases", () => {
    it("accepts a single-day range and a 366-day range", () => {
      expect(validateAnalyticsDateRange("2026-03-15", "2026-03-15")).toBeNull();
      expect(validateAnalyticsDateRange("2025-01-01", "2026-01-01")).toBeNull();
      expect(addCalendarDays("2026-03-01", -1)).toBe("2026-02-28");
    });

    it("detects an empty analytics range and produces zeroed bar heights", () => {
      const empty: CommerceAnalyticsDto = {
        revenueByDay: [{ date: "2026-03-15", revenueMinor: 0, orderCount: 0 }],
        ordersByStatus: { pending: 0, confirmed: 0, shipped: 0, delivered: 0, cancelled: 0 },
        totals: { revenueMinor: 0, orderCount: 0, averageOrderMinor: 0, newCustomers: 0 },
        topVariants: [],
        lowStockCount: 0,
      };
      expect(isAnalyticsRangeEmpty(empty)).toBe(true);
      expect(buildRevenueChartBars(empty.revenueByDay)[0]?.heightPct).toBe(0);
      expect(buildStatusBreakdown(empty.ordersByStatus).totalAllStatuses).toBe(0);
    });
  });

  describe("error cases", () => {
    it("rejects reversed, oversized, or malformed custom ranges", () => {
      expect(validateAnalyticsDateRange("2026-03-20", "2026-03-10")).toContain("on or before");
      expect(validateAnalyticsDateRange("2025-01-01", "2026-01-02")).toContain("366");
      expect(validateAnalyticsDateRange("", "2026-03-10")).toContain("valid");
    });
  });
});
