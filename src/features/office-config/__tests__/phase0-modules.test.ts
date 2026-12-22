import { describe, expect, it } from "vitest";
import {
  CustomFieldEntitySchema,
  ModuleNumberingConfigSchema,
  OfficeModuleKeySchema,
} from "@/contracts";
import { buildConfigPayload, buildDraftFromConfig } from "../module-config-helpers";
import { getCustomFieldEntityTabs, isReadOnlyCustomFieldEntity } from "../office-custom-fields-helpers";

function ordersDraft(numbering: Record<string, unknown>) {
  return buildDraftFromConfig({
    tenantId: "019a0000-0000-7000-8000-000000000001",
    officeId: "019a0000-0000-7000-8000-000000000002",
    moduleKey: "orders",
    config: { numbering },
    version: 1,
    updatedAt: null,
    updatedBy: null,
  });
}

describe("Qrew Phase 0 modules (#243)", () => {
  describe("happy paths", () => {
    it("keeps a stored numbering format and reset period when the prefix is saved", () => {
      const stored = { prefix: "ORD-", format: "SO-{YYYY}-{SEQ:4}", resetPeriod: "yearly" };
      const payload = buildConfigPayload(
        "orders",
        { ...ordersDraft(stored), numberPrefix: "SO-" },
        { storedNumbering: stored }
      );
      expect(payload.numbering).toEqual({ ...stored, prefix: "SO-" });
      expect(ModuleNumberingConfigSchema.safeParse(payload.numbering).success).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("drops only the prefix when it is cleared, and keeps numbering on other modules", () => {
      const stored = { prefix: "ORD-", format: "SO-{SEQ:4}" };
      expect(
        buildConfigPayload("orders", { ...ordersDraft(stored), numberPrefix: "" }, { storedNumbering: stored })
          .numbering
      ).toEqual({ format: "SO-{SEQ:4}" });
      const opsFilesDraft = buildDraftFromConfig({
        tenantId: "019a0000-0000-7000-8000-000000000001",
        officeId: "019a0000-0000-7000-8000-000000000002",
        moduleKey: "ops_files",
        config: { numbering: { format: "F-{SEQ:4}" } },
        version: 1,
        updatedAt: null,
        updatedBy: null,
      });
      expect(buildConfigPayload("ops_files", opsFilesDraft).numbering).toEqual({ format: "F-{SEQ:4}" });
      expect(buildConfigPayload("ops_files", ordersDraft({})).numbering).toBeUndefined();
    });

    it("adds an editable Files tab when the office has file fields", () => {
      expect(getCustomFieldEntityTabs(false).map((tab) => tab.id)).toEqual(["product", "variant", "customer"]);
      expect(getCustomFieldEntityTabs(true).map((tab) => tab.id)).toEqual([...CustomFieldEntitySchema.options]);
      expect(isReadOnlyCustomFieldEntity("file")).toBe(false);
      expect(isReadOnlyCustomFieldEntity("customer")).toBe(false);
    });
  });

  describe("error cases", () => {
    it("still rejects unknown and retired module keys", () => {
      for (const key of ["crm", "customers", "files", "wallet"]) {
        expect(OfficeModuleKeySchema.safeParse(key).success).toBe(false);
      }
    });
  });
});
