import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { SubscriptionPlanDto } from "@/contracts";
import {
  buildMatrixRows,
  describeSaveError,
  formatTotals,
  parseQuota,
  planFormFieldFor,
} from "../plans-helpers";

const SAMPLE_PLANS: SubscriptionPlanDto[] = [
  {
    id: "0195a1b2-3c4d-7e8f-9a0b-000000000001",
    key: "Starter",
    name: "Starter",
    tagline: "Entry tier",
    badge: "",
    accentColor: null,
    currency: "USD",
    monthlyPriceMinor: 4900,
    annualPriceMinor: 3900,
    isPopular: false,
    isCustom: false,
    tenantCount: 2,
    quotas: { offices: 2, staff: 10, clients: 50, storageGB: 50, invoicesPerMonth: 500 },
    auditRetention: "30 Days",
    supportSla: "24h Standard",
    entitlements: [
      { name: "Advanced Dynamic Formula Invoicing", included: true },
      { name: "Custom Capability X", included: true },
    ],
  },
];

describe("Plans & Entitlements helpers", () => {
  describe("happy paths", () => {
    it("formats multi-currency totals and builds capability matrix rows including custom capabilities", () => {
      const totals = new Map<string, number>([
        ["USD", 9800],
        ["BDT", 500000],
      ]);
      expect(formatTotals(totals)).toContain("$98");

      const rows = buildMatrixRows(SAMPLE_PLANS);
      expect(rows.some((r) => r.name === "Custom Capability X")).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("validates positive integer quotas and maps server field names", () => {
      expect(parseQuota("10")).toBe(10);
      expect(parseQuota("0")).toBeNull();
      expect(parseQuota("1.5")).toBeNull();
      expect(planFormFieldFor("quotas.offices")).toBe("offices");
      expect(planFormFieldFor("monthlyPriceMinor")).toBe("monthlyPrice");
      expect(planFormFieldFor("unknown")).toBeNull();
    });
  });

  describe("error cases", () => {
    it("maps 422 field details and 403 forbidden errors cleanly", () => {
      const err422 = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [{ field: "quotas.staff", message: "Must be >= 1" }],
      });
      expect(describeSaveError(err422)).toEqual({
        fields: { staff: "Must be >= 1" },
        form: null,
      });

      const err403 = new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Forbidden",
      });
      expect(describeSaveError(err403).form).toContain("platform:plans:manage");
    });
  });
});
