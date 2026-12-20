import { describe, expect, it } from "vitest";
import {
  computeDeliveryFee,
  hasDeliveryRuleChanges,
  parseMajorToMinorSafe,
} from "../office-admin-settings-helpers";

describe("Office Delivery Settings view helpers", () => {
  describe("happy paths", () => {
    it("computes flat fee and free_above threshold fees accurately", () => {
      expect(
        computeDeliveryFee(
          { enabled: true, feeType: "flat", flatFeeMinor: 6000, freeAboveMinor: null },
          50000
        )
      ).toBe(6000);

      expect(
        computeDeliveryFee(
          { enabled: true, feeType: "free_above", flatFeeMinor: 6000, freeAboveMinor: 100000 },
          50000
        )
      ).toBe(6000);

      expect(
        computeDeliveryFee(
          { enabled: true, feeType: "free_above", flatFeeMinor: 6000, freeAboveMinor: 100000 },
          100000
        )
      ).toBe(0);
    });

    it("detects dirty state when web or staff rules change", () => {
      const saved = {
        webOrders: { enabled: true, feeType: "flat" as const, flatFeeMinor: 6000, freeAboveMinor: null },
        staffOrders: { enabled: false, feeType: "disabled" as const, flatFeeMinor: 0, freeAboveMinor: null },
      };
      expect(hasDeliveryRuleChanges(saved, saved.webOrders, saved.staffOrders)).toBe(false);
      expect(
        hasDeliveryRuleChanges(
          saved,
          { ...saved.webOrders, flatFeeMinor: 8000 },
          saved.staffOrders
        )
      ).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("returns 0 fee when channel is disabled or feeType is disabled", () => {
      expect(
        computeDeliveryFee(
          { enabled: false, feeType: "flat", flatFeeMinor: 6000, freeAboveMinor: null },
          50000
        )
      ).toBe(0);
      expect(
        computeDeliveryFee(
          { enabled: true, feeType: "disabled", flatFeeMinor: 6000, freeAboveMinor: null },
          50000
        )
      ).toBe(0);
      expect(hasDeliveryRuleChanges(undefined, null, null)).toBe(false);
    });

    it("parses major currency amounts to integer minor units", () => {
      expect(parseMajorToMinorSafe("60.50", "BDT")).toBe(6050);
      expect(parseMajorToMinorSafe("0", "USD")).toBe(0);
    });
  });

  describe("error cases", () => {
    it("clamps negative, blank, or non-numeric inputs to 0 minor units", () => {
      expect(parseMajorToMinorSafe("", "BDT")).toBe(0);
      expect(parseMajorToMinorSafe("-25", "BDT")).toBe(0);
      expect(parseMajorToMinorSafe("abc", "USD")).toBe(0);
    });
  });
});
