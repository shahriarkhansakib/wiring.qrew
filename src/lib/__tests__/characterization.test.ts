import { afterEach, describe, expect, it, vi } from "vitest";
import { DataStore, LocalStorageQrewRepository, type QrewRepository } from "../data-store";
import { DEFAULT_DATA, STORAGE_KEY } from "../seed-data";
import { SEED_IDS } from "../seed-ids";
import type { PlatformStateData } from "../types";
import mainMethodSnapshot from "./fixtures/main-datastore-methods.json";
import mainSeedSnapshot from "./fixtures/main-seed-snapshot.json";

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

function stubWindowStorage(initial: Record<string, string>) {
  const map = new Map(Object.entries(initial));
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => map.set(key, value),
      removeItem: (key: string) => map.delete(key),
    },
  });
  return map;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("DataStore split characterization", () => {
  describe("happy paths", () => {
    it("produces DEFAULT_DATA deep-equal to the main snapshot", () => {
      expect(DEFAULT_DATA).toEqual(mainSeedSnapshot);
    });

    it("exposes the exact public DataStore method set from main", () => {
      const publicMethods = Object.getOwnPropertyNames(DataStore.prototype)
        .filter((name) => name !== "constructor")
        .sort();
      expect(publicMethods).toEqual(mainMethodSnapshot);
    });

    it("loads saved localStorage state from main without re-seeding", () => {
      const saved = JSON.parse(JSON.stringify(mainSeedSnapshot)) as PlatformStateData;
      saved.tenants[0].name = "Saved SST Org";
      const storage = stubWindowStorage({ [STORAGE_KEY]: JSON.stringify(saved) });

      const store = new DataStore(new LocalStorageQrewRepository());
      const loaded = store.hydrateFromStorage();

      expect(STORAGE_KEY).toBe("qrew_platform_state_v6");
      expect(loaded.tenants[0].name).toBe("Saved SST Org");
      expect(JSON.parse(storage.get(STORAGE_KEY)!).tenants[0].name).toBe("Saved SST Org");
    });
  });

  describe("edge cases", () => {
    it("keeps cross-domain cascades working across split modules", () => {
      const store = new DataStore(new MemoryQrewRepository(), DEFAULT_DATA);

      // access (studio-roles) -> tenancy (tenantMembers)
      const studioRole = store.createTenantStudioRole(SEED_IDS.tenant.sst, {
        name: "Port Auditor",
        key: "port_auditor",
        color: "#0d9488",
        scopeType: "tenant",
        permissions: ["tenant:read"],
      });
      store.updateTenantMemberRole(SEED_IDS.tenant.sst, SEED_IDS.user.nusrat, studioRole.name);
      store.updateTenantStudioRole(SEED_IDS.tenant.sst, studioRole.id, {
        name: "Lead Port Auditor",
      });
      const updatedMember = store
        .getTenantMembers(SEED_IDS.tenant.sst)
        .find((m) => m.userId === SEED_IDS.user.nusrat);
      expect(updatedMember?.tenantRole).toBe("Lead Port Auditor");

      // organisation -> tenancy (office & user) + access (audit)
      const dept = store.createDepartment({
        officeId: SEED_IDS.office.chittagong,
        name: "Harbor Telemetry",
        code: "TEL",
      });
      store.addDepartmentMember(dept.id, SEED_IDS.user.nusrat);
      expect(store.getDepartmentMembers(dept.id)[0]?.user.name).toBe("Nusrat Jahan");
    });
  });

  describe("error cases", () => {
    it("re-seeds when saved localStorage payload is missing required arrays", () => {
      const storage = stubWindowStorage({
        [STORAGE_KEY]: JSON.stringify({ tenants: "bad" }),
      });
      const loaded = new LocalStorageQrewRepository().loadSync();
      expect(loaded).toEqual(DEFAULT_DATA);
      expect(JSON.parse(storage.get(STORAGE_KEY)!)).toEqual(DEFAULT_DATA);
    });
  });
});
