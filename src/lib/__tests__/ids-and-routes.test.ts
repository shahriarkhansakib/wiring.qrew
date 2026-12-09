import { afterEach, describe, expect, it, vi } from "vitest";
import { UuidV7Schema } from "@/contracts/qrew1/common";
import { DataStore, LocalStorageQrewRepository, OBSOLETE_STORAGE_KEYS, type QrewRepository } from "../data-store";
import { resolveRoute } from "../route-resolver";
import { parseRouteFromPathname, routes, SEED_OFFICE_ROUTES, SEED_SLUGS } from "../routes";
import { DEFAULT_DATA, INITIAL_EXPENSES, STORAGE_KEY } from "../seed-data";
import { SEED_IDS } from "../seed-ids";
import { SLUG_MAX_LENGTH, uniqueSlug } from "../slugs";
import { uuidV7 } from "../uuid-v7";

function createStore(): DataStore {
  const repo: QrewRepository = {
    loadSync: () => structuredClone(DEFAULT_DATA),
    saveSync: () => {},
    resetSync: () => structuredClone(DEFAULT_DATA),
    loadAsync: async () => structuredClone(DEFAULT_DATA),
    saveAsync: async () => {},
  };
  return new DataStore(repo, DEFAULT_DATA);
}

const owner = { ownerName: "Sample Owner", ownerEmail: "owner@example.com" };

function expectUuidV7(ids: string[]) {
  expect(ids.filter((id) => !UuidV7Schema.safeParse(id).success)).toEqual([]);
}

function stubStorage(entries: Record<string, string>) {
  const values = new Map(Object.entries(entries));
  const localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  vi.stubGlobal("window", { localStorage });
  return values;
}

afterEach(() => vi.unstubAllGlobals());

describe("UUIDv7 ids and slug routes", () => {
  describe("happy paths", () => {
    it("gives every seed record a UUIDv7 id", () => {
      const d = DEFAULT_DATA;
      const records = [
        d.users, d.tenants, d.offices, d.tenantMembers, d.officeStaff, d.departments,
        d.departmentMembers, d.memberTasks, d.memberActivity, d.roles.platform, d.roles.tenant,
        d.roles.office, d.tenantStudioRoles ?? [], d.auditLogs, d.operationalFiles,
        d.invoiceTemplates, d.subscriptionPlans ?? [], INITIAL_EXPENSES,
      ];
      records.forEach((list) => expectUuidV7(list.map((record) => record.id)));
    });

    it("points every seed reference at an existing record", () => {
      const d = DEFAULT_DATA;
      const known = {
        tenantId: new Set(d.tenants.map((r) => r.id)),
        officeId: new Set(d.offices.map((r) => r.id)),
        deptId: new Set(d.departments.map((r) => r.id)),
        userId: new Set(d.users.map((r) => r.id)),
      };
      const rows: object[] = [
        ...d.offices, ...d.tenantMembers, ...d.officeStaff, ...d.departments,
        ...d.departmentMembers, ...d.memberTasks, ...d.memberActivity,
        ...d.operationalFiles, ...d.invoiceTemplates, ...(d.tenantStudioRoles ?? []),
      ];
      for (const row of rows) {
        for (const [key, ids] of Object.entries(known)) {
          const value = (row as Record<string, unknown>)[key];
          if (typeof value === "string") expect(ids, `${key} ${value}`).toContain(value);
        }
      }
      Object.keys(d.officeConfigs).forEach((id) => expect(known.officeId).toContain(id));
    });

    it("generates UUIDv7 ids and slugs for new records", () => {
      const store = createStore();
      const tenant = store.createTenant({ name: "Blue Harbour", ...owner });
      const office = store.createOffice(tenant.id, { name: "North Gate" });
      expectUuidV7([tenant.id, office.id, uuidV7(), store.data.auditLogs[0].id]);
      expect(tenant.slug).toBe("blue-harbour");
      expect(office.slug).toBe("north-gate");
    });

    it("resolves a built route back to the same records", () => {
      const store = createStore();
      for (const { tenantSlug, officeSlug } of SEED_OFFICE_ROUTES) {
        const parsed = parseRouteFromPathname(routes.office(tenantSlug, officeSlug));
        const resolution = resolveRoute(store.data, parsed);
        expect(resolution.found).toBe(true);
        if (!resolution.found) continue;
        expect(store.getOfficeRouteSlugs(resolution.ids.officeId!)).toEqual({ tenantSlug, officeSlug });
      }
    });
  });

  describe("edge cases", () => {
    it("allows the same office slug in two tenants and resolves each within its tenant", () => {
      const store = createStore();
      const a = store.createOffice(SEED_IDS.tenant.sst, { name: "Head Office" });
      const b = store.createOffice(SEED_IDS.tenant.apex, { name: "Head Office" });
      expect([a.slug, b.slug]).toEqual(["head-office", "head-office"]);
      expect(resolveRoute(store.data, { tenantSlug: "apex", officeSlug: "head-office" })).toEqual({
        found: true,
        ids: { tenantId: SEED_IDS.tenant.apex, officeId: b.id },
      });
    });

    it("suffixes a taken slug and keeps it within the length limit", () => {
      const store = createStore();
      expect(store.createTenant({ name: "SST", ...owner }).slug).toBe("sst-2");
      expect(store.createTenant({ name: "SST", ...owner }).slug).toBe("sst-3");
      const long = "a".repeat(SLUG_MAX_LENGTH);
      expect(uniqueSlug(long, "tenant", [long])).toBe(`${"a".repeat(SLUG_MAX_LENGTH - 2)}-2`);
    });

    it("falls back for a name with no usable characters", () => {
      const store = createStore();
      expect(store.createTenant({ name: "মেঘনা", ...owner }).slug).toBe("tenant");
      expect(store.createOffice(SEED_IDS.tenant.sst, { name: "!" }).slug).toBe("office");
    });

    it("keeps the slug when a tenant or office is renamed", () => {
      const store = createStore();
      store.updateTenant(SEED_IDS.tenant.sst, { name: "Renamed", slug: SEED_SLUGS.tenant.apex });
      const office = store.updateOffice(SEED_IDS.office.mongla, { name: "Renamed Office" });
      expect(store.getTenantById(SEED_IDS.tenant.sst)?.slug).toBe("sst");
      expect(office.slug).toBe("mongla-office");
    });

    it("removes saved data from before the id change and starts from the seed", () => {
      const old = Object.fromEntries(OBSOLETE_STORAGE_KEYS.map((key) => [key, '{"tenants":[]}']));
      const values = stubStorage(old);
      const data = new LocalStorageQrewRepository().loadSync();
      expect(OBSOLETE_STORAGE_KEYS.filter((key) => values.has(key))).toEqual([]);
      expect(data.tenants.map((t) => t.id)).toEqual(Object.values(SEED_IDS.tenant));
      expect(values.has(STORAGE_KEY)).toBe(true);
    });
  });

  describe("error cases", () => {
    it.each([
      ["tenant", { tenantSlug: "ten_sst" }],
      ["tenant", { tenantSlug: SEED_IDS.tenant.sst }],
      ["office", { tenantSlug: "sst", officeSlug: "off_ctg_port" }],
      ["office", { tenantSlug: "apex", officeSlug: "chittagong-store" }],
      ["department", { deptId: "dept_ctg_ops" }],
      ["member", { userId: "usr_nusrat" }],
    ] as const)("reports a missing %s for %o", (missing, target) => {
      expect(resolveRoute(createStore().data, target)).toEqual({ found: false, missing });
    });

    it("reports a department whose office was deleted as not found", () => {
      const store = createStore();
      store.deleteOffice(SEED_IDS.office.mongla);
      expect(resolveRoute(store.data, { deptId: SEED_IDS.department.monglaOps })).toEqual({
        found: false,
        missing: "department",
      });
    });

    it("never answers an unknown id with another record", () => {
      const store = createStore();
      expect(store.getTenantById("ten_sst")).toBeNull();
      expect(store.getTenantById(undefined)).toBeNull();
      expect(store.getOfficeById("off_ctg_agr")).toBeNull();
      expect(store.getOfficesByTenant("ten_ctg")).toEqual([]);
      expect(store.getTenantMembers(null)).toEqual([]);
      expect(store.getTenantBySlug(SEED_IDS.tenant.sst)).toBeNull();
      expect(() => store.createInvoiceTemplate("off_ctg_port", {})).toThrow("Office not found");
    });

    it("re-seeds when saved data is corrupt", () => {
      stubStorage({ [STORAGE_KEY]: "{not json" });
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const data = new LocalStorageQrewRepository().loadSync();
      expect(data.tenants).toHaveLength(DEFAULT_DATA.tenants.length);
    });
  });
});
