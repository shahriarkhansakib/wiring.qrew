import { describe, expect, it } from "vitest";
import { DataStore, type QrewRepository } from "../data-store";
import { formatOfficeMoney, sanitizeFieldKey } from "../office-sections-config";
import { DEFAULT_DATA } from "../seed-data";
import type { PlatformStateData } from "../types";
import { buildWorkspaceContext, getSidebarConfig } from "../workspace-config";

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

    store.saveOfficePageConfig("off_ctg_port", "customers", {
      sidebarLabel: "Clients",
      title: "Client Directory",
      singularName: "Client",
      pluralName: "Clients",
    });
    store.saveOfficePageConfig("off_ctg_port", "suppliers", {
      enabled: false,
    });

    const officeCtx = buildWorkspaceContext(store, "office", "dashboard", {
      tenantId: "ten_sst",
      officeId: "off_ctg_port",
    });
    const officeLabels = getSidebarConfig(officeCtx).items.map((item) => item.label);
    expect(officeLabels).toContain("Clients");
    expect(officeLabels).not.toContain("Customers");
    expect(officeLabels).not.toContain("Suppliers");

    const cfgCtx = buildWorkspaceContext(store, "office-config", "customers-config", {
      tenantId: "ten_sst",
      officeId: "off_ctg_port",
    });
    const cfgLabels = getSidebarConfig(cfgCtx).items.map((item) => item.label);
    expect(cfgLabels).toContain("Clients Config");
  });

  it("persists custom fields, editable dropdown options, mode switching, and resets cleanly", () => {
    const store = new DataStore(new MemoryRepo(), DEFAULT_DATA);

    store.saveOfficeWorkspaceConfig("off_mgl_port", {
      mode: "ecommerce",
      currencyCode: "USD",
      currencySymbol: "$",
    });

    store.saveOfficePageConfig("off_mgl_port", "products", (page) => ({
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

    const updated = store.getOfficeWorkspaceConfig("off_mgl_port");
    expect(updated.mode).toBe("ecommerce");
    expect(formatOfficeMoney(1250, updated)).toBe("$1,250");
    expect(updated.pages.products.fields.some((f) => f.key === "origin_port")).toBe(true);
    expect(updated.pages.products.lists.categories).toContain("Maritime Gear");

    store.resetOfficeWorkspaceConfig("off_mgl_port", "products");
    const afterPageReset = store.getOfficeWorkspaceConfig("off_mgl_port");
    expect(afterPageReset.pages.products.fields.some((f) => f.key === "origin_port")).toBe(false);
    expect(afterPageReset.mode).toBe("ecommerce");

    store.resetOfficeWorkspaceConfig("off_mgl_port");
    const afterFullReset = store.getOfficeWorkspaceConfig("off_mgl_port");
    expect(afterFullReset.mode).toBe("standard");
    expect(afterFullReset.currencySymbol).toBe("৳");
  });
});
