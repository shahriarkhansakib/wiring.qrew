import { describe, expect, it } from "vitest";
import { DataStore, type QrewRepository } from "../data-store";
import { formatOfficeMoney, resolveOfficeWorkspaceConfig, sanitizeFieldKey } from "../office-sections-config";
import { DEFAULT_DATA } from "../seed-data";
import type { PlatformStateData } from "../types";
import { buildWorkspaceContext, getSidebarConfig } from "../workspace-config";
import { SEED_IDS } from "@/lib/seed-ids";

class MemoryRepo implements QrewRepository {
  private state: PlatformStateData;

  constructor(initial: PlatformStateData = DEFAULT_DATA) {
    this.state = JSON.parse(JSON.stringify(initial)) as PlatformStateData;
  }

  loadSync(): PlatformStateData {
    return JSON.parse(JSON.stringify(this.state)) as PlatformStateData;
  }

  saveSync(data: PlatformStateData): void {
    this.state = JSON.parse(JSON.stringify(data)) as PlatformStateData;
  }

  resetSync(): PlatformStateData {
    this.state = JSON.parse(JSON.stringify(DEFAULT_DATA)) as PlatformStateData;
    return this.loadSync();
  }

  async loadAsync(): Promise<PlatformStateData> {
    return this.loadSync();
  }

  async saveAsync(data: PlatformStateData): Promise<void> {
    this.saveSync(data);
  }
}

describe("Office Config <-> Office dynamic integration", () => {
  it("propagates renamed labels and disabled pages from office-config into both sidebars", () => {
    const store = new DataStore(new MemoryRepo(), DEFAULT_DATA);

    store.saveOfficePageConfig(SEED_IDS.office.chittagong, "customers", {
      sidebarLabel: "Clients",
      title: "Client Directory",
      singularName: "Client",
      pluralName: "Clients",
    });
    store.saveOfficePageConfig(SEED_IDS.office.chittagong, "suppliers", {
      enabled: false,
    });

    const officeCtx = buildWorkspaceContext(store, "office", "dashboard", {
      tenantId: SEED_IDS.tenant.sst,
      officeId: SEED_IDS.office.chittagong,
    });
    const officeLabels = getSidebarConfig(officeCtx).items.map((item) => item.label);
    expect(officeLabels).toContain("Clients");
    expect(officeLabels).not.toContain("Customers");
    expect(officeLabels).not.toContain("Suppliers");

    const cfgCtx = buildWorkspaceContext(store, "office-config", "customers-config", {
      tenantId: SEED_IDS.tenant.sst,
      officeId: SEED_IDS.office.chittagong,
    });
    const cfgLabels = getSidebarConfig(cfgCtx).items.map((item) => item.label);
    expect(cfgLabels).toContain("Clients Config");
  });

  it("persists custom fields, editable dropdown options, mode switching, and resets cleanly", () => {
    const store = new DataStore(new MemoryRepo(), DEFAULT_DATA);

    store.saveOfficeWorkspaceConfig(SEED_IDS.office.mongla, {
      mode: "ecommerce",
      currencyCode: "USD",
      currencySymbol: "$",
    });

    store.saveOfficePageConfig(SEED_IDS.office.mongla, "products", (page) => ({
      ...page,
      fields: [
        ...page.fields,
        {
          key: sanitizeFieldKey("Origin Port"),
          label: "Origin Port",
          type: "text",
          required: false,
          showInTable: true,
          showInForm: true,
          showInDetails: true,
          isSystem: false,
        },
      ],
      lists: {
        ...page.lists,
        categories: [...(page.lists.categories || []), "Maritime Gear"],
      },
    }));

    const updated = store.getOfficeWorkspaceConfig(SEED_IDS.office.mongla);
    expect(updated.mode).toBe("ecommerce");
    expect(formatOfficeMoney(1250, updated)).toBe("$1,250");
    expect(updated.pages.products.fields.some((f) => f.key === "origin_port")).toBe(true);
    expect(updated.pages.products.lists.categories).toContain("Maritime Gear");

    store.resetOfficeWorkspaceConfig(SEED_IDS.office.mongla, "products");
    const afterPageReset = store.getOfficeWorkspaceConfig(SEED_IDS.office.mongla);
    expect(afterPageReset.pages.products.fields.some((f) => f.key === "origin_port")).toBe(false);
    expect(afterPageReset.mode).toBe("ecommerce");

    store.resetOfficeWorkspaceConfig(SEED_IDS.office.mongla);
    const afterFullReset = store.getOfficeWorkspaceConfig(SEED_IDS.office.mongla);
    expect(afterFullReset.mode).toBe("standard");
    expect(afterFullReset.currencySymbol).toBe("৳");
  });

  it("labels commerce customers as Customers for any office resolved in ecommerce mode", () => {
    const ecomResolved = resolveOfficeWorkspaceConfig("0195a1b2-3c4d-7e8f-9a0b-000000000999", {
      mode: "ecommerce",
    });
    expect(ecomResolved.pages.customers.sidebarLabel).toBe("Customers");

    const standardResolved = resolveOfficeWorkspaceConfig(
      "0195a1b2-3c4d-7e8f-9a0b-000000000999",
      { mode: "standard" }
    );
    expect(standardResolved.pages.customers.sidebarLabel).toBe("Clients");
  });
});
