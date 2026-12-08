import { afterEach, describe, expect, it, vi } from "vitest";
import { DataStore, LocalStorageQrewRepository, type QrewRepository } from "../data-store";
import { DEFAULT_DATA, STORAGE_KEY } from "../seed-data";
import type { PlatformStateData } from "../types";
import { SEED_IDS } from "@/lib/seed-ids";

class MemoryQrewRepository implements QrewRepository {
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

function createTestStore(): DataStore {
  return new DataStore(new MemoryQrewRepository(), DEFAULT_DATA);
}

describe("DataStore RBAC and cascade invariants", () => {
  it("prevents Platform Owner from becoming Tenant Admin and vice versa", () => {
    const store = createTestStore();
    const owner = store.getUsers().find((u) => u.platformRole === "Platform Owner");
    expect(owner).toBeDefined();

    // Platform Owner cannot be added directly as Tenant Admin
    expect(() =>
      store.addTenantMember(SEED_IDS.tenant.apex, {
        userId: owner!.id,
        tenantRole: "Tenant Admin",
      })
    ).toThrow(/Business Rule Violation/);

    // Existing Tenant Admin cannot be promoted to Platform Owner
    const tenantAdminMember = store
      .getTenantMembers(SEED_IDS.tenant.sst)
      .find((tm) => tm.tenantRole === "Tenant Admin");
    expect(tenantAdminMember).toBeDefined();

    expect(() =>
      store.updatePlatformUser(tenantAdminMember!.userId, { platformRole: "Platform Owner" })
    ).toThrow(/Business Rule Violation/);
  });

  it("enforces office-within-tenant scope and prerequisite tenant membership for office staff", () => {
    const store = createTestStore();

    expect(() => store.createOffice("", { name: "Orphan Branch", location: "Dhaka" })).toThrow(
      /Scope Violation/
    );

    const createdUser = store.createPlatformUser({
      name: "Test Maritime Officer",
      email: "officer.test@qrew.io",
      platformRole: "Platform User",
    });

    // Assigning to an office automatically creates prerequisite Tenant Member row
    store.addOfficeStaff(SEED_IDS.office.chittagong, {
      userId: createdUser.id,
      officeRole: "Office Staff",
    });
    expect(
      store.getTenantMembers(SEED_IDS.tenant.sst).some((tm) => tm.userId === createdUser.id)
    ).toBe(true);
    expect(
      store.getOfficeStaff(SEED_IDS.office.chittagong).some((os) => os.userId === createdUser.id)
    ).toBe(true);

    // Removing from tenant cascades to remove office staff records inside that tenant
    store.removeTenantMember(SEED_IDS.tenant.sst, createdUser.id);
    expect(
      store.getOfficeStaff(SEED_IDS.office.chittagong).some((os) => os.userId === createdUser.id)
    ).toBe(false);
  });

  it("cascades tenant deletion across offices, memberships, and audit logs", () => {
    const store = createTestStore();
    const beforeAuditCount = store.getAuditLogs().length;

    const deleted = store.deleteTenant(SEED_IDS.tenant.sst);
    expect(deleted).toBe(true);
    expect(store.getTenants().some((t) => t.id === SEED_IDS.tenant.sst)).toBe(false);
    expect(store.getOfficesByTenant(SEED_IDS.tenant.sst)).toHaveLength(0);
    expect(store.getTenantMembers(SEED_IDS.tenant.sst)).toHaveLength(0);
    expect(store.getAuditLogs().length).toBe(beforeAuditCount + 1);
  });

  it("supports full Invoice Template lifecycle including headerGrid & archival", () => {
    const store = createTestStore();
    const created = store.createInvoiceTemplate(SEED_IDS.office.chittagong, {
      name: "Test Berth Invoice",
      type: "custom",
      code: "INV-TEST-01",
      headerGrid: {
        colsCount: 2,
        rowsCount: 1,
        cells: [
          {
            id: "c_0_0",
            row: 0,
            col: 0,
            colspan: 1,
            rowspan: 1,
            empty: false,
            key: "GRT",
            label: "GRT",
            value: "4200",
          },
          { id: "c_0_1", row: 0, col: 1, colspan: 1, rowspan: 1, empty: true },
        ],
      },
    });

    expect(created.type).toBe("custom");
    expect(created.headerGrid?.cells[0]?.value).toBe("4200");

    store.archiveInvoiceTemplate(created.id);
    expect(store.getInvoiceTemplateById(created.id)?.status).toBe("Archived");

    store.unarchiveInvoiceTemplate(created.id);
    expect(store.getInvoiceTemplateById(created.id)?.status).toBe("Active");

    const duplicated = store.duplicateInvoiceTemplate(created.id);
    expect(duplicated.id).not.toBe(created.id);
    expect(duplicated.name).toContain("(Copy)");

    expect(store.deleteInvoiceTemplate(created.id)).toBe(true);
    expect(store.getInvoiceTemplateById(created.id)).toBeNull();
  });

  it("supports custom subscription tier creation, renaming, deletion with tenant reassignment, and reset", () => {
    const store = createTestStore();
    expect(store.getSubscriptionPlans()).toHaveLength(4);

    const created = store.createSubscriptionPlan({
      name: "Maritime VIP",
      tagline: "Dedicated fleet operations",
      badge: "Custom VIP",
      monthlyPrice: 599,
      annualPrice: 479,
      quotas: { offices: 40, staff: 200, storageGB: 1000, invoicesPerMonth: 15000 },
      entitlements: [{ name: "Dedicated VPN Tunnel", included: true }],
    });
    expect(created.isCustom).toBe(true);
    expect(created.key).toBe("Maritime VIP");
    expect(store.getSubscriptionPlans()).toHaveLength(5);

    // Duplicate name rejected
    expect(() => store.createSubscriptionPlan({ name: "maritime vip" })).toThrow(/already exists/i);

    // Assigning tenant & renaming custom tier syncs tenant plan key
    store.updateTenant(SEED_IDS.tenant.sst, { plan: created.key });
    const renamed = store.updateSubscriptionPlan(created.id, {
      name: "Maritime Elite",
      key: "Maritime Elite",
      monthlyPrice: 649,
    });
    expect(renamed?.name).toBe("Maritime Elite");
    expect(store.getTenantById(SEED_IDS.tenant.sst)?.plan).toBe("Maritime Elite");

    // Built-in tiers can also be renamed and deleted when other tiers remain
    const renamedStarter = store.updateSubscriptionPlan(SEED_IDS.plan.starter, {
      name: "Starter Plus",
      key: "Starter Plus",
    });
    expect(renamedStarter?.name).toBe("Starter Plus");
    const delStarter = store.deleteSubscriptionPlan(SEED_IDS.plan.starter);
    expect(delStarter).not.toBeNull();
    expect(store.getSubscriptionPlans()).toHaveLength(4);

    // Deleting custom tier reassigns enrolled tenants to chosen fallback
    const delResult = store.deleteSubscriptionPlan(created.id, "Professional");
    expect(delResult?.reassignedCount).toBe(1);
    expect(delResult?.fallbackPlanKey).toBe("Professional");
    expect(store.getTenantById(SEED_IDS.tenant.sst)?.plan).toBe("Professional");
    expect(store.getSubscriptionPlans()).toHaveLength(3);

    // Deleting the last remaining tier is rejected
    store.deleteSubscriptionPlan(SEED_IDS.plan.standard);
    store.deleteSubscriptionPlan(SEED_IDS.plan.enterprise);
    expect(() => store.deleteSubscriptionPlan(SEED_IDS.plan.professional)).toThrow(/At least one/);

    // Custom tier added again is cleared on resetSubscriptionPlans
    store.createSubscriptionPlan({ name: "Temp Tier", monthlyPrice: 99, annualPrice: 79 });
    expect(store.getSubscriptionPlans()).toHaveLength(2);
    const resetPlans = store.resetSubscriptionPlans();
    expect(resetPlans).toHaveLength(4);
    expect(resetPlans.every((p) => !p.isCustom)).toBe(true);
  });

  it("stores a plan currency, reading missing, unknown or withdrawn codes as USD", () => {
    const store = createTestStore();
    expect(store.createSubscriptionPlan({ name: "Taka Tier", currency: "bdt" }).currency).toBe("BDT");
    expect(store.createSubscriptionPlan({ name: "No Currency" }).currency).toBe("USD");
    expect(store.createSubscriptionPlan({ name: "Unknown", currency: "XYZ" }).currency).toBe("USD");
    const withdrawn = store.createSubscriptionPlan({ name: "Kuna", currency: "HRK" });
    expect(withdrawn.currency).toBe("USD");
    expect(store.updateSubscriptionPlan(withdrawn.id, { currency: "EUR" })?.currency).toBe("EUR");
  });

  it("moves only tenants on a deleted custom plan to Enterprise on reset", () => {
    const store = createTestStore();
    const custom = store.createSubscriptionPlan({ name: "Short Lived" });
    store.updateTenant(SEED_IDS.tenant.sst, { plan: custom.key });
    store.updateTenant(SEED_IDS.tenant.apex, { plan: "Starter" });
    store.updateTenant(SEED_IDS.tenant.meridian, { plan: "Retired Plan" });
    store.resetSubscriptionPlans();
    expect(store.getTenantById(SEED_IDS.tenant.sst)?.plan).toBe("Enterprise");
    expect(store.getTenantById(SEED_IDS.tenant.apex)?.plan).toBe("Starter");
    expect(store.getTenantById(SEED_IDS.tenant.meridian)?.plan).toBe("Retired Plan");
  });

  it("enforces Best Choice (isPopular) exclusivity and sanitizes tier accentColor", () => {
    const store = createTestStore();
    const initialPopular = store.getSubscriptionPlans().filter((p) => p.isPopular);
    expect(initialPopular).toHaveLength(1);
    expect(initialPopular[0]?.id).toBe(SEED_IDS.plan.professional);

    const updated = store.updateSubscriptionPlan(SEED_IDS.plan.enterprise, {
      isPopular: true,
      badge: "Best Choice",
      accentColor: "#7c3aed",
    });
    expect(updated?.isPopular).toBe(true);
    expect(updated?.accentColor).toBe("#7C3AED");

    const prof = store.getSubscriptionPlan(SEED_IDS.plan.professional);
    expect(prof?.isPopular).toBe(false);
    expect(prof?.badge).toBe("");

    const created = store.createSubscriptionPlan({
      name: "Oceanic Plus",
      monthlyPrice: 399,
      annualPrice: 329,
      isPopular: true,
      badge: "Best Choice",
      accentColor: "not-a-hex",
    });
    expect(created.isPopular).toBe(true);
    expect(created.accentColor).toBe("");
    expect(store.getSubscriptionPlan(SEED_IDS.plan.enterprise)?.isPopular).toBe(false);
    expect(store.getSubscriptionPlan(SEED_IDS.plan.enterprise)?.badge).toBe("");
  });

  it("supports office-scoped system & custom roles, permission updates, member cascades, and ADR-0006 principal separation", () => {
    const store = createTestStore();

    const ctgRoles = store.getOfficeRoles(SEED_IDS.office.chittagong, SEED_IDS.tenant.sst);
    expect(ctgRoles.map((r) => r.name)).toContain("Finance & Billing Officer");
    expect(ctgRoles.some((r) => r.isSystem && r.key === "office_manager")).toBe(true);

    const dhkRoles = store.getOfficeRoles(SEED_IDS.office.dhaka, SEED_IDS.tenant.apex);
    expect(dhkRoles.map((r) => r.name)).not.toContain("Finance & Billing Officer");

    expect(() =>
      store.addOfficeStaff(SEED_IDS.office.chittagong, { userId: SEED_IDS.user.sakib, officeRole: "Office Manager" })
    ).toThrow(/ADR-0006/);

    expect(() => store.updateOfficeRole("d94bb344-188f-7da9-bc03-1a9c3605760b", { name: "Renamed Mgr" })).toThrow(
      /System role/i
    );
    expect(() => store.deleteOfficeRole("d94bb344-188f-7da9-bc03-1a9c3605760b")).toThrow(/System role/i);

    const custom = store.createOfficeRole({
      name: "Port Gate Inspector",
      color: "#ea580c",
      tenantId: SEED_IDS.tenant.sst,
      officeId: SEED_IDS.office.chittagong,
      permissions: ["client:view", "file:view", "file:advance_status"],
    });
    expect(custom.isSystem).toBe(false);
    expect(custom.color).toBe("#EA580C");

    store.addOfficeStaff(SEED_IDS.office.chittagong, {
      userId: SEED_IDS.user.fahim,
      officeRole: "Port Gate Inspector",
    });

    const renamed = store.updateOfficeRole(custom.id, {
      name: "Senior Gate Inspector",
      permissions: ["client:view", "file:view", "file:advance_status", "inventory:view"],
    });
    expect(renamed.name).toBe("Senior Gate Inspector");
    expect(renamed.permissions).toContain("inventory:view");

    const fahimStaff = store
      .getOfficeStaff(SEED_IDS.office.chittagong)
      .find((s) => s.userId === SEED_IDS.user.fahim);
    expect(fahimStaff?.officeRole).toBe("Senior Gate Inspector");

    const del = store.deleteOfficeRole(custom.id, "Office Staff");
    expect(del.reassignedCount).toBe(1);
    expect(del.fallbackRoleName).toBe("Office Staff");
    const fahimAfter = store
      .getOfficeStaff(SEED_IDS.office.chittagong)
      .find((s) => s.userId === SEED_IDS.user.fahim);
    expect(fahimAfter?.officeRole).toBe("Office Staff");
  });
});

describe("LocalStorageQrewRepository", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resets stale snapshots containing non-UUIDv7 IDs back to DEFAULT_DATA", () => {
    const storeMap = new Map<string, string>();
    storeMap.set(
      STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_DATA,
        tenants: [{ ...DEFAULT_DATA.tenants[0], id: "ten_sst" }],
      })
    );

    const mockStorage = {
      getItem: (key: string) => storeMap.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storeMap.set(key, value);
      },
      removeItem: (key: string) => {
        storeMap.delete(key);
      },
    };

    vi.stubGlobal("window", { localStorage: mockStorage });
    vi.stubGlobal("localStorage", mockStorage);

    const repo = new LocalStorageQrewRepository();
    const loaded = repo.loadSync();

    expect(loaded.tenants[0]?.id).toBe(SEED_IDS.tenant.sst);
    expect(loaded.tenants[0]?.slug).toBe("sst");
    const persisted = JSON.parse(storeMap.get(STORAGE_KEY) ?? "{}") as PlatformStateData;
    expect(persisted.tenants[0]?.id).toBe(SEED_IDS.tenant.sst);
  });

  it("resets stale snapshots missing tenant or office slugs back to DEFAULT_DATA", () => {
    const storeMap = new Map<string, string>();
    storeMap.set(
      STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_DATA,
        offices: [{ ...DEFAULT_DATA.offices[0], slug: "" }],
      })
    );

    const mockStorage = {
      getItem: (key: string) => storeMap.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storeMap.set(key, value);
      },
      removeItem: (key: string) => {
        storeMap.delete(key);
      },
    };

    vi.stubGlobal("window", { localStorage: mockStorage });
    vi.stubGlobal("localStorage", mockStorage);

    const repo = new LocalStorageQrewRepository();
    const loaded = repo.loadSync();

    expect(loaded.offices[0]?.id).toBe(SEED_IDS.office.chittagong);
    expect(loaded.offices[0]?.slug).toBe("chittagong-store");
  });
});
