import { HttpResponse, http } from "msw";
import { ThemePackageParamsSchema, UpdateTenantThemePackageRequestSchema } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { createDefaultThemePackage, type TenantThemePackage } from "@/lib/theme-governance";
import type { ThemePreset, ThemeRule } from "@/theme";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { nowIso, parseJsonBody } from "../office-state";
import {
  getOrInitThemePackage,
  setThemePackage,
  toTenantThemePackageDto,
  type ThemePackageRecord,
} from "../theme-package-state";

const THEME_PACKAGE_BASE = "*/api/v1/super-admin/tenants/:tenantId/theme-package";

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

    const record = getOrInitThemePackage(db, resolved.tenant);
    return HttpResponse.json(toTenantThemePackageDto(resolved.tenant, record));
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

    const record: ThemePackageRecord = { pkg: nextPkg, updatedAt: nowIso() };
    setThemePackage(db, resolved.tenant.id, record);
    notifyMockDbChanged();
    return HttpResponse.json(toTenantThemePackageDto(resolved.tenant, record));
  }),

  http.post(`${THEME_PACKAGE_BASE}/reset`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;

    const record: ThemePackageRecord = {
      pkg: createDefaultThemePackage(resolved.tenant.id, resolved.tenant.plan),
      updatedAt: nowIso(),
    };
    setThemePackage(db, resolved.tenant.id, record);
    notifyMockDbChanged();
    return HttpResponse.json(toTenantThemePackageDto(resolved.tenant, record));
  }),
];
