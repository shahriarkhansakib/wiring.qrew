import { describe, expect, it } from "vitest";
import { ACTIVE_OFFICE_MODULE_KEYS, type AccessSnapshotDto, type AnyOfficeModuleKey } from "@/contracts";
import { DataStore } from "@/lib/data-store";
import { SEED_IDS } from "@/lib/seed-ids";
import { buildWorkspaceContext, getSidebarConfig } from "@/lib/workspace-config";
import catalog from "@/mocks/qrew-permissions.json";
import { filterSidebarConfig } from "../sidebar-authz";

const tenantId = SEED_IDS.tenant.sst;
const officeId = SEED_IDS.office.chittagong;

const ALL_PERMISSIONS: string[] = catalog.map(
  (entry) => entry.key
);

function sidebar(
  workspace: "office" | "office-admin",
  permissions: string[],
  modules: readonly (AnyOfficeModuleKey | string)[] = ACTIVE_OFFICE_MODULE_KEYS
) {
  const store = new DataStore();
  const now = Date.now();
  const snapshot: AccessSnapshotDto = {
    catalogVersion: "1.0.0",
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
    subject: { userId: SEED_IDS.user.rafiq, email: "staff@qrew.demo", name: "Staff" },
    grants: [{ scope: { type: "office", tenantId, officeId }, permissions }],
    entitlements: [{ tenantId, officeId, modules: [...modules] }],
  };
  const ctx = buildWorkspaceContext(store, workspace, "overview", { tenantId, officeId });
  return filterSidebarConfig(getSidebarConfig(ctx), snapshot, ctx, store);
}

const labels = (...args: Parameters<typeof sidebar>) => sidebar(...args).items.map((i) => i.label);

describe("office sidebar", () => {
  describe("happy paths", () => {
    it("shows exactly Files and Invoices to a member who reads only those", () => {
      expect(labels("office", ["office.ops.file.read", "office.invoice.read"])).toEqual([
        "Dashboard",
        "Files",
        "Invoices",
      ]);
    });

    it("shows every page to an owner of an office with every module on", () => {
      expect(labels("office", ALL_PERMISSIONS)).toHaveLength(12);
    });
  });

  describe("edge cases", () => {
    it("hides a page whose module is off, however much the role holds", () => {
      const modules = ACTIVE_OFFICE_MODULE_KEYS.filter((key) => key !== "ops_files");
      expect(labels("office", ["office.ops.file.read", "office.invoice.read"], modules)).toEqual([
        "Dashboard",
        "Invoices",
      ]);
    });

    it("ignores a module key it does not know", () => {
      expect(labels("office", ["office.invoice.read"], ["invoices", "future_module"])).toEqual([
        "Dashboard",
        "Invoices",
      ]);
    });
  });

  describe("error cases", () => {
    it("shows nothing to a role with no permissions", () => {
      expect(labels("office", [])).toEqual([]);
    });
  });
});

describe("office admin sidebar", () => {
  describe("happy paths", () => {
    it("lists the admin pages, then Office Config", () => {
      expect(labels("office-admin", ALL_PERMISSIONS)).toEqual([
        "Overview",
        "Members",
        "Roles",
        "Invoice Templates",
        "Delivery Settings",
        "Payment Settings",
        "Office Config",
      ]);
      expect(sidebar("office-admin", ALL_PERMISSIONS).items.at(-1)?.dividerBefore).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("keeps Roles and drops Office Config when office_config is off", () => {
      const modules = ACTIVE_OFFICE_MODULE_KEYS.filter((key) => key !== "office_config");
      const shown = labels("office-admin", ALL_PERMISSIONS, modules);
      expect(shown).toContain("Roles");
      expect(shown).not.toContain("Office Config");
    });

    it("lists Invoice Templates only while that module is enabled", () => {
      const off = ACTIVE_OFFICE_MODULE_KEYS.filter((key) => key !== "invoice_templates");
      expect(labels("office-admin", ALL_PERMISSIONS, off)).not.toContain("Invoice Templates");
      expect(labels("office-admin", ALL_PERMISSIONS)).toContain("Invoice Templates");
    });
  });

  describe("error cases", () => {
    it("hides admin pages the role cannot read", () => {
      expect(labels("office-admin", ["office.invoice_template.read"])).not.toContain("Roles");
    });
  });
});
