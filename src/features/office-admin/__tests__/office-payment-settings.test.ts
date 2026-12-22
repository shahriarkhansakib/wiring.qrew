import { describe, expect, it } from "vitest";
import {
  hasPaymentSettingsChanges,
  normalizePaymentInstructions,
} from "../office-admin-settings-helpers";

describe("Office Payment Settings view helpers", () => {
  describe("happy paths", () => {
    it("detects when COD toggle or instructions differ from saved settings", () => {
      const saved = {
        cashOnDeliveryEnabled: true,
        cashOnDeliveryInstructions: "Collect exact cash",
      };
      expect(hasPaymentSettingsChanges(saved, true, "Collect exact cash")).toBe(false);
      expect(hasPaymentSettingsChanges(saved, false, "Collect exact cash")).toBe(true);
      expect(hasPaymentSettingsChanges(saved, true, "Call before arrival")).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("returns false when saved settings are not loaded yet and supports Bangla/Unicode", () => {
      expect(hasPaymentSettingsChanges(undefined, true, "")).toBe(false);
      expect(normalizePaymentInstructions("  নগদ টাকা গ্রহণ করুন  ")).toBe("নগদ টাকা গ্রহণ করুন");
    });
  });

  describe("error cases", () => {
    it("truncates instructions exceeding 500 characters", () => {
      const over = "a".repeat(650);
      expect(normalizePaymentInstructions(over)).toHaveLength(500);
    });
  });
});
