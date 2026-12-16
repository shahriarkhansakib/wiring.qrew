import type { OfficeModuleDto, OfficeModuleKey } from "@/contracts";
import type { DataStore } from "@/lib/data-store";

const STATE_BY_DB = new WeakMap<DataStore, Map<string, OfficeModuleDto[]>>();

function officeKey(tenantId: string, officeId: string): string {
  return `${tenantId}:${officeId}`;
}

function getStoreMap(db: DataStore): Map<string, OfficeModuleDto[]> {
  let map = STATE_BY_DB.get(db);
  if (!map) {
    map = new Map();
    STATE_BY_DB.set(db, map);
  }
  return map;
}

function getOrSeedModules(db: DataStore, tenantId: string, officeId: string): OfficeModuleDto[] {
  const map = getStoreMap(db);
  const key = officeKey(tenantId, officeId);
  let list = map.get(key);
  if (!list) {
    // Every seeded office starts with `commerce` enabled (Qrew#12).
    list = [
      {
        moduleKey: "commerce",
        enabledAt: "2026-03-01T10:00:00.000Z",
        enabledBy: null,
      },
    ];
    map.set(key, list);
  }
  return list;
}

export function listOfficeModulesState(
  db: DataStore,
  tenantId: string,
  officeId: string
): OfficeModuleDto[] {
  return getOrSeedModules(db, tenantId, officeId).map((m) => ({ ...m }));
}

export function getEnabledOfficeModuleKeys(
  db: DataStore,
  tenantId: string,
  officeId: string
): OfficeModuleKey[] {
  return getOrSeedModules(db, tenantId, officeId).map((m) => m.moduleKey);
}

export function enableOfficeModuleState(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey,
  enabledBy: string | null
): OfficeModuleDto {
  const list = getOrSeedModules(db, tenantId, officeId);
  const existing = list.find((m) => m.moduleKey === moduleKey);
  if (existing) return { ...existing };

  const created: OfficeModuleDto = {
    moduleKey,
    enabledAt: new Date().toISOString(),
    enabledBy,
  };
  list.push(created);
  return { ...created };
}

export function disableOfficeModuleState(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey
): void {
  const map = getStoreMap(db);
  const list = getOrSeedModules(db, tenantId, officeId);
  map.set(
    officeKey(tenantId, officeId),
    list.filter((m) => m.moduleKey !== moduleKey)
  );
}
