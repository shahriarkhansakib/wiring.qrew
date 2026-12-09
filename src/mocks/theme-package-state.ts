import type { TenantThemePackageDto, ThemePresetDto, ThemeRuleDto } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import {
  PLATFORM_SCOPE_ID,
  createDefaultThemePackage,
  getEffectiveTenantFeatures,
  type TenantThemePackage,
} from "@/lib/theme-governance";
import type { Tenant } from "@/lib/types";
import { nowIso } from "./office-state";

export interface ThemePackageRecord {
  pkg: TenantThemePackage;
  updatedAt: string;
}

const packageStoreByDb = new WeakMap<DataStore, Map<string, ThemePackageRecord>>();

export function getThemePackageMap(db: DataStore): Map<string, ThemePackageRecord> {
  let map = packageStoreByDb.get(db);
  if (!map) {
    map = new Map();
    packageStoreByDb.set(db, map);
  }
  return map;
}

export function getOrInitThemePackage(db: DataStore, tenant: Tenant): ThemePackageRecord {
  const map = getThemePackageMap(db);
  let record = map.get(tenant.id);
  if (!record) {
    record = {
      pkg: createDefaultThemePackage(tenant.id, tenant.plan),
      updatedAt: nowIso(),
    };
    map.set(tenant.id, record);
  }
  return record;
}

export function getScopeThemePackage(
  db: DataStore,
  tenant: Tenant | null,
): ThemePackageRecord {
  if (!tenant) {
    return {
      pkg: createDefaultThemePackage(PLATFORM_SCOPE_ID),
      updatedAt: nowIso(),
    };
  }
  return getOrInitThemePackage(db, tenant);
}

export function setThemePackage(
  db: DataStore,
  tenantId: string,
  record: ThemePackageRecord,
): void {
  getThemePackageMap(db).set(tenantId, record);
}

export function toTenantThemePackageDto(
  tenant: Tenant,
  record: ThemePackageRecord,
): TenantThemePackageDto {
  const { pkg, updatedAt } = record;
  const evalResult = getEffectiveTenantFeatures(tenant, pkg, new Date());
  return {
    tenantId: tenant.id,
    includedBuiltInIds: [...pkg.includedBuiltInIds],
    packagePresets: pkg.packagePresets as unknown as ThemePresetDto[],
    defaultPresetId: pkg.defaultPresetId,
    defaultMode: pkg.defaultMode,
    useWorkspaceRules: pkg.useWorkspaceRules,
    workspaceRules: pkg.workspaceRules as unknown as ThemeRuleDto[],
    featureAccessMode: pkg.featureAccessMode,
    grantType: pkg.grantType,
    grantExpiresAt: pkg.grantExpiresAt ?? null,
    grantNote: pkg.grantNote ?? null,
    customFeatures: { ...pkg.customFeatures },
    effectiveFeatures: { ...evalResult.features },
    overrideExpired: evalResult.expired,
    updatedAt,
  };
}
