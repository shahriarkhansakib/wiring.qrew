import {
  ACTIVE_OFFICE_MODULE_KEYS,
  OFFICE_MODULE_DEPENDENCIES,
  type OfficeModuleDto,
  type OfficeModuleKey,
  type OfficeModulesDto,
  type PlatformOfficeModulesDto,
  type PlatformTenantModulesDto,
  type UpdatePlatformOfficeModulesRequest,
  type UpdatePlatformTenantModulesRequest,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { SEED_IDS } from "@/lib/seed-ids";

interface TenantModuleState {
  allowModuleToggle: boolean;
  granted: OfficeModuleKey[];
}

interface OfficeModuleState {
  granted: OfficeModuleKey[];
  enabled: OfficeModuleDto[];
}

interface StoreModuleState {
  tenants: Map<string, TenantModuleState>;
  offices: Map<string, OfficeModuleState>;
}

export type ModuleStateMutationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 409;
      code: "MODULE_DEPENDENCY_MISSING" | "MODULE_HAS_DEPENDENTS" | "MODULE_NOT_GRANTED_TO_TENANT";
      message: string;
      details: Array<{ field: string; message: string }>;
    };

const SEEDED_TENANT_IDS = new Set<string>(Object.values(SEED_IDS.tenant));
const SEEDED_OFFICE_IDS = new Set<string>(Object.values(SEED_IDS.office));

const STATE_BY_DB = new WeakMap<DataStore, StoreModuleState>();

function officeKey(tenantId: string, officeId: string): string {
  return `${tenantId}:${officeId}`;
}

function getStoreState(db: DataStore): StoreModuleState {
  let state = STATE_BY_DB.get(db);
  if (!state) {
    state = { tenants: new Map(), offices: new Map() };
    STATE_BY_DB.set(db, state);
  }
  return state;
}

function getOrSeedTenantState(db: DataStore, tenantId: string): TenantModuleState {
  const { tenants } = getStoreState(db);
  let entry = tenants.get(tenantId);
  if (!entry) {
    const isSeeded = SEEDED_TENANT_IDS.has(tenantId);
    entry = {
      allowModuleToggle: isSeeded,
      granted: isSeeded ? [...ACTIVE_OFFICE_MODULE_KEYS] : [],
    };
    tenants.set(tenantId, entry);
  }
  return entry;
}

function getOrSeedOfficeState(
  db: DataStore,
  tenantId: string,
  officeId: string
): OfficeModuleState {
  const { offices } = getStoreState(db);
  const tenantState = getOrSeedTenantState(db, tenantId);
  const key = officeKey(tenantId, officeId);
  let entry = offices.get(key);
  if (!entry) {
    const isSeeded = SEEDED_OFFICE_IDS.has(officeId);
    const initialKeys = isSeeded
      ? ACTIVE_OFFICE_MODULE_KEYS.filter((k) => tenantState.granted.includes(k))
      : [];
    entry = {
      granted: [...initialKeys],
      enabled: initialKeys.map((moduleKey) => ({
        moduleKey,
        enabledAt: "2026-03-01T10:00:00.000Z",
        enabledBy: null,
      })),
    };
    offices.set(key, entry);
  }
  return entry;
}

function validateModuleDependencySet(
  nextSet: ReadonlySet<OfficeModuleKey>,
  prevSet: ReadonlySet<OfficeModuleKey>,
  levelLabel: string
): ModuleStateMutationResult<void> {
  // Check newly added or retained modules for missing dependencies.
  for (const mod of nextSet) {
    const missing = OFFICE_MODULE_DEPENDENCIES[mod].filter((dep) => !nextSet.has(dep));
    if (missing.length > 0) {
      const removedDep = missing.find((dep) => prevSet.has(dep));
      if (removedDep) {
        const dependents = [...nextSet].filter((candidate) =>
          OFFICE_MODULE_DEPENDENCIES[candidate].includes(removedDep)
        );
        return {
          ok: false,
          status: 409,
          code: "MODULE_HAS_DEPENDENTS",
          message: `Cannot remove "${removedDep}" at ${levelLabel} while dependent modules are present: ${dependents.join(", ")}`,
          details: dependents.map((dep) => ({ field: "dependents", message: dep })),
        };
      }
      return {
        ok: false,
        status: 409,
        code: "MODULE_DEPENDENCY_MISSING",
        message: `Cannot enable "${mod}" at ${levelLabel} without required modules: ${missing.join(", ")}`,
        details: missing.map((dep) => ({ field: "missingDependencies", message: dep })),
      };
    }
  }
  return { ok: true, data: undefined };
}

/**
 * The tenant-side list: one entry per active module key with its plan grant and enabled state,
 * plus whether the tenant may toggle (qrew1 `OfficeModulesDto`). A new office has nothing granted.
 */
export function getOfficeModulesView(
  db: DataStore,
  tenantId: string,
  officeId: string
): OfficeModulesDto {
  const tenantState = getOrSeedTenantState(db, tenantId);
  const officeState = getOrSeedOfficeState(db, tenantId, officeId);
  const enabledByKey = new Map(officeState.enabled.map((m) => [m.moduleKey, m] as const));
  return {
    allowModuleToggle: tenantState.allowModuleToggle,
    modules: ACTIVE_OFFICE_MODULE_KEYS.map((moduleKey) => {
      const record = enabledByKey.get(moduleKey);
      return {
        moduleKey,
        granted: officeState.granted.includes(moduleKey),
        enabled: record !== undefined,
        enabledAt: record?.enabledAt ?? null,
        enabledBy: record?.enabledBy ?? null,
      };
    }),
  };
}

/** The list answered under `?mock_empty=1`: every module present, none granted or enabled. */
export function getEmptyOfficeModulesView(allowModuleToggle: boolean): OfficeModulesDto {
  return {
    allowModuleToggle,
    modules: ACTIVE_OFFICE_MODULE_KEYS.map((moduleKey) => ({
      moduleKey,
      granted: false,
      enabled: false,
      enabledAt: null,
      enabledBy: null,
    })),
  };
}

export function getEnabledOfficeModuleKeys(
  db: DataStore,
  tenantId: string,
  officeId: string
): OfficeModuleKey[] {
  return getOrSeedOfficeState(db, tenantId, officeId).enabled.map((m) => m.moduleKey);
}

export function isTenantModuleToggleAllowed(db: DataStore, tenantId: string): boolean {
  return getOrSeedTenantState(db, tenantId).allowModuleToggle;
}

export function isOfficeModuleGranted(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey
): boolean {
  return getOrSeedOfficeState(db, tenantId, officeId).granted.includes(moduleKey);
}

export function getMissingModuleDependencies(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey
): OfficeModuleKey[] {
  const enabled = new Set(getEnabledOfficeModuleKeys(db, tenantId, officeId));
  return OFFICE_MODULE_DEPENDENCIES[moduleKey].filter((dep) => !enabled.has(dep));
}

export function getEnabledModuleDependents(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey
): OfficeModuleKey[] {
  const enabled = new Set(getEnabledOfficeModuleKeys(db, tenantId, officeId));
  const dependents: OfficeModuleKey[] = [];
  for (const [candidate, deps] of Object.entries(OFFICE_MODULE_DEPENDENCIES) as Array<
    [OfficeModuleKey, readonly OfficeModuleKey[]]
  >) {
    if (enabled.has(candidate) && deps.includes(moduleKey)) {
      dependents.push(candidate);
    }
  }
  return dependents;
}

export function enableOfficeModuleState(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey,
  enabledBy: string | null
): OfficeModuleDto {
  const state = getOrSeedOfficeState(db, tenantId, officeId);
  const existing = state.enabled.find((m) => m.moduleKey === moduleKey);
  if (existing) return { ...existing };

  const created: OfficeModuleDto = {
    moduleKey,
    enabledAt: new Date().toISOString(),
    enabledBy,
  };
  state.enabled.push(created);
  return { ...created };
}

export function disableOfficeModuleState(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey
): void {
  const state = getOrSeedOfficeState(db, tenantId, officeId);
  state.enabled = state.enabled.filter((m) => m.moduleKey !== moduleKey);
}

export function getPlatformTenantModulesState(
  db: DataStore,
  tenantId: string
): PlatformTenantModulesDto {
  const state = getOrSeedTenantState(db, tenantId);
  return {
    tenantId,
    allowModuleToggle: state.allowModuleToggle,
    granted: [...state.granted],
  };
}

export function updatePlatformTenantModulesState(
  db: DataStore,
  tenantId: string,
  body: UpdatePlatformTenantModulesRequest
): ModuleStateMutationResult<PlatformTenantModulesDto> {
  const state = getOrSeedTenantState(db, tenantId);

  if (body.granted !== undefined) {
    const nextSet = new Set<OfficeModuleKey>(body.granted);
    const prevSet = new Set<OfficeModuleKey>(state.granted);
    const check = validateModuleDependencySet(nextSet, prevSet, "tenant grant");
    if (!check.ok) return check;

    state.granted = [...body.granted];

    // Cascade revoked modules out of every office in this tenant.
    const tenantOffices = db.getOfficesByTenant(tenantId);
    for (const office of tenantOffices) {
      const officeState = getOrSeedOfficeState(db, tenantId, office.id);
      officeState.granted = officeState.granted.filter((k) => nextSet.has(k));
      officeState.enabled = officeState.enabled.filter((m) => nextSet.has(m.moduleKey));
    }
  }

  if (body.allowModuleToggle !== undefined) {
    state.allowModuleToggle = body.allowModuleToggle;
  }

  return {
    ok: true,
    data: {
      tenantId,
      allowModuleToggle: state.allowModuleToggle,
      granted: [...state.granted],
    },
  };
}

export function getPlatformOfficeModulesState(
  db: DataStore,
  tenantId: string,
  officeId: string
): PlatformOfficeModulesDto {
  const tenantState = getOrSeedTenantState(db, tenantId);
  const officeState = getOrSeedOfficeState(db, tenantId, officeId);
  return {
    tenantId,
    officeId,
    tenantGranted: [...tenantState.granted],
    granted: [...officeState.granted],
    enabled: officeState.enabled.map((m) => m.moduleKey),
  };
}

export function updatePlatformOfficeModulesState(
  db: DataStore,
  tenantId: string,
  officeId: string,
  body: UpdatePlatformOfficeModulesRequest,
  actorMembershipId: string | null
): ModuleStateMutationResult<PlatformOfficeModulesDto> {
  const tenantState = getOrSeedTenantState(db, tenantId);
  const tenantSet = new Set<OfficeModuleKey>(tenantState.granted);
  const officeState = getOrSeedOfficeState(db, tenantId, officeId);

  const notGrantedToTenant = body.granted.filter((k) => !tenantSet.has(k));
  if (notGrantedToTenant.length > 0) {
    return {
      ok: false,
      status: 409,
      code: "MODULE_NOT_GRANTED_TO_TENANT",
      message: `Cannot grant modules not granted to the tenant: ${notGrantedToTenant.join(", ")}`,
      details: notGrantedToTenant.map((m) => ({ field: "granted", message: m })),
    };
  }

  const nextGrantedSet = new Set<OfficeModuleKey>(body.granted);
  const prevGrantedSet = new Set<OfficeModuleKey>(officeState.granted);
  const grantCheck = validateModuleDependencySet(nextGrantedSet, prevGrantedSet, "office grant");
  if (!grantCheck.ok) return grantCheck;

  // Determine desired enabled set: explicit `enabled` (if provided) or keep existing enabled + auto-enable newly granted.
  const desiredEnabledKeys: OfficeModuleKey[] =
    body.enabled !== undefined
      ? body.enabled.filter((k) => nextGrantedSet.has(k))
      : [
          ...new Set([
            ...officeState.enabled
              .map((m) => m.moduleKey)
              .filter((k) => nextGrantedSet.has(k)),
            ...body.granted.filter((k) => !prevGrantedSet.has(k)),
          ]),
        ];

  if (body.enabled !== undefined) {
    const outOfGranted = body.enabled.filter((k) => !nextGrantedSet.has(k));
    if (outOfGranted.length > 0) {
      return {
        ok: false,
        status: 409,
        code: "MODULE_NOT_GRANTED_TO_TENANT",
        message: `Cannot enable modules that are not granted to the office: ${outOfGranted.join(", ")}`,
        details: outOfGranted.map((m) => ({ field: "enabled", message: m })),
      };
    }
  }

  const nextEnabledSet = new Set<OfficeModuleKey>(desiredEnabledKeys);
  const prevEnabledSet = new Set<OfficeModuleKey>(officeState.enabled.map((m) => m.moduleKey));
  const enabledCheck = validateModuleDependencySet(nextEnabledSet, prevEnabledSet, "office enabled");
  if (!enabledCheck.ok) return enabledCheck;

  const existingByKey = new Map(officeState.enabled.map((m) => [m.moduleKey, m] as const));
  const nowIso = new Date().toISOString();
  officeState.granted = [...body.granted];
  officeState.enabled = desiredEnabledKeys.map(
    (moduleKey) =>
      existingByKey.get(moduleKey) ?? {
        moduleKey,
        enabledAt: nowIso,
        enabledBy: actorMembershipId,
      }
  );

  return {
    ok: true,
    data: getPlatformOfficeModulesState(db, tenantId, officeId),
  };
}
