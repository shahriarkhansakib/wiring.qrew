import { describe, expect, it } from "vitest";
import type { OfficeWorkspaceConfigDto } from "@/contracts";
import { createDefaultOfficeWorkspaceConfig } from "@/lib/office-sections-config";
import { SEED_IDS } from "@/lib/seed-ids";
import {
  buildUniqueFieldKey,
  extractPageVisibilityMap,
  findRenamedFields,
  hasOverviewConfigChanges,
  hasPageConfigChanges,
  isClearableFieldPageId,
  parseSelectOptions,
} from "../office-section-config-meta";

function toDtoWorkspace(officeId: string): OfficeWorkspaceConfigDto {
  const raw = createDefaultOfficeWorkspaceConfig(officeId);
  return {
    mode: raw.mode,
    currencyCode: "BDT",
    pages: raw.pages,
  };
}

describe("office-section-config-meta helpers", () => {
  describe("happy paths", () => {
    it("detects renamed fields by comparing trimmed labels on matching keys", () => {
      const renamed = findRenamedFields(
        [
          { key: "billingTerms", label: "Billing Terms" },
          { key: "title", label: "Title" },
        ],
        [
          { key: "billingTerms", label: "  Payment Terms " },
          { key: "title", label: "Title" },
          { key: "customFlag", label: "Custom Flag" },
        ]
      );

      expect(renamed).toEqual([
        { key: "billingTerms", oldLabel: "Billing Terms", newLabel: "Payment Terms" },
      ]);
    });

    it("generates unique sanitized field keys and parses comma-separated select options", () => {
      expect(buildUniqueFieldKey("Loyalty Tier", ["name", "email"])).toBe("loyalty_tier");
      expect(buildUniqueFieldKey("Loyalty Tier", ["loyalty_tier", "loyalty_tier_2"])).toBe(
        "loyalty_tier_3"
      );
      expect(parseSelectOptions("Bronze, Silver , , Gold")).toEqual(["Bronze", "Silver", "Gold"]);
    });

    it("distinguishes record-backed clearable pages from dashboard/inventory/financials", () => {
      expect(isClearableFieldPageId("files")).toBe(true);
      expect(isClearableFieldPageId("customers")).toBe(true);
      expect(isClearableFieldPageId("orders")).toBe(true);
      expect(isClearableFieldPageId("dashboard")).toBe(false);
      expect(isClearableFieldPageId("financials")).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("ignores whitespace-only label differences and handles Bangla/digit-prefixed text in unique keys", () => {
      expect(
        findRenamedFields(
          [{ key: "notes", label: "Notes" }],
          [{ key: "notes", label: "  Notes  " }]
        )
      ).toEqual([]);
      expect(buildUniqueFieldKey("নথি নম্বর", ["custom_field"])).toBe("custom_field_2");
      expect(buildUniqueFieldKey("2FA Status", [])).toBe("f_2fa_status");
      expect(parseSelectOptions("   ,  ")).toEqual([]);
    });

    it("tracks overview and page dirty detection accurately", () => {
      const baseWs = toDtoWorkspace(SEED_IDS.office.chittagong);
      const copyWs = structuredClone(baseWs);
      const facility = {
        code: "CTG-01",
        tier: "Tier 1",
        operatingHours: "24/7",
        primaryContact: "+880 31",
      };

      expect(hasOverviewConfigChanges(copyWs, baseWs, facility, { ...facility })).toBe(false);
      copyWs.currencyCode = "USD";
      expect(hasOverviewConfigChanges(copyWs, baseWs, facility, { ...facility })).toBe(true);

      const pageCopy = structuredClone(baseWs.pages.files);
      expect(hasPageConfigChanges(pageCopy, baseWs.pages.files)).toBe(false);
      pageCopy.title = "Custom Dossiers";
      expect(hasPageConfigChanges(pageCopy, baseWs.pages.files)).toBe(true);
      expect(extractPageVisibilityMap(baseWs).files).toBe(true);
    });
  });

  describe("error cases", () => {
    it("reports empty target label cleanly when a field label is cleared", () => {
      const renamed = findRenamedFields(
        [{ key: "billingTerms", label: "Billing Terms" }],
        [{ key: "billingTerms", label: "   " }]
      );
      expect(renamed).toEqual([
        { key: "billingTerms", oldLabel: "Billing Terms", newLabel: "" },
      ]);
    });
  });
});
