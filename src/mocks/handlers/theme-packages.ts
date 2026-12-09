import { HttpResponse, http } from "msw";
import {
  ThemePackageParamsSchema,
  UpdateTenantThemePackageRequestSchema,
  type TenantThemePackageDto,
  type ThemePresetDto,
  type ThemeRuleDto,
} from "@/contracts";
import {
  createDefaultThemePackage,
  getEffectiveTenantFeatures,
  type TenantThemePackage,
} from "@/lib/theme-governance";
import type { DataStore } from "@/lib/data-store";
import type { Tenant } from "@/lib/types";
import type { ThemePreset, ThemeRule } from "@/theme";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { nowIso, parseJsonBody } from "../office-state";

const THEME_PACKAGE_BASE = "*/api/v1/super-admin/tenants/:tenantId/theme-package";

interface PackageRecord {
  pkg: TenantThemePackage;
  updatedAt: string;
}

const packageStoreByDb = new WeakMap<DataStore, Map<string, PackageRecord>>();

function getPackageMap(db: DataStore): Map<string, PackageRecord> {
  let map = packageStoreByDb.get(db);
  if (!map) {
    map = new Map();
    packageStoreByDb.set(db, map);
  }
  return map;
}

function toDto(tenant: Tenant, record: PackageRecord): TenantThemePackageDto {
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

function resolveTenant(db: DataStore, params: Record<string, unknown>) {
  const parsed = ThemePackageParamsSchema.safeParse({ tenantId: params.tenantId });
  if (!parsed.success) {
    return { response: validationErrorResponse(parsed.error, "Invalid tenant id") };
  }
  const tenantId = parsed.data.tenantId.toLowerCase();
  const tenant = db.getTenants().find((t) => t.id.toLowerCase() === tenantId);
  if (!tenant) {
    return { response: errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found") };
  }
  return { tenant };
}

export const themePackageHandlers = [
  http.get(THEME_PACKAGE_BASE, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;

    const map = getPackageMap(db);
    let record = map.get(resolved.tenant.id);
    if (!record) {
      record = {
        pkg: createDefaultThemePackage(resolved.tenant.id, resolved.tenant.plan),
        updatedAt: nowIso(),
      };
      map.set(resolved.tenant.id, record);
    }
    return HttpResponse.json(toDto(resolved.tenant, record));
  }),

  http.put(THEME_PACKAGE_BASE, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateTenantThemePackageRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const data = parsedBody.data;
    const nextPkg: TenantThemePackage = {
      scopeId: resolved.tenant.id,
      includedBuiltInIds: [...data.includedBuiltInIds],
      packagePresets: data.packagePresets as unknown as ThemePreset[],
      defaultPresetId: data.defaultPresetId,
      defaultMode: data.defaultMode,
      useWorkspaceRules: data.useWorkspaceRules,
      workspaceRules: data.workspaceRules as unknown as ThemeRule[],
      featureAccessMode: data.featureAccessMode,
      grantType: data.grantType,
      grantExpiresAt: data.grantExpiresAt ?? "",
      grantNote: data.grantNote ?? "",
      customFeatures: { ...data.customFeatures },
    };

    const record: PackageRecord = { pkg: nextPkg, updatedAt: nowIso() };
    getPackageMap(db).set(resolved.tenant.id, record);
    notifyMockDbChanged();
    return HttpResponse.json(toDto(resolved.tenant, record));
  }),

  http.post(`${THEME_PACKAGE_BASE}/reset`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;

    const record: PackageRecord = {
      pkg: createDefaultThemePackage(resolved.tenant.id, resolved.tenant.plan),
      updatedAt: nowIso(),
    };
    getPackageMap(db).set(resolved.tenant.id, record);
    notifyMockDbChanged();
    return HttpResponse.json(toDto(resolved.tenant, record));
  }),
];
