import {
  PROFILE_ERROR_CODES as CODES,
  type PersonalAppearanceOverrideDto,
  type ProfileAppearanceDto,
  type ThemePresetDto,
  type UpdateProfileAppearanceRequest,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { getBundledPresetsForPackage, getEffectiveTenantFeatures } from "@/lib/theme-governance";
import { errorResponse } from "./http";
import { nowIso } from "./office-state";
import {
  getProfileState,
  getUserAppearanceState,
  type ResolvedProfileContext,
} from "./profile-state";
import { getScopeThemePackage } from "./theme-package-state";

export function defaultAppearanceOverride(): PersonalAppearanceOverrideDto {
  return { presetId: null, customPresets: [], customRules: [], useCustomRules: false };
}

export function toProfileAppearanceDto(
  db: DataStore,
  resolved: ResolvedProfileContext,
): ProfileAppearanceDto {
  const state = getProfileState(db);
  const userAppearance = getUserAppearanceState(state, resolved.actorUserId);
  const scopePref = userAppearance.byScope.get(resolved.scopeId) ?? defaultAppearanceOverride();

  const pkgRecord = getScopeThemePackage(db, resolved.tenant);
  const { pkg } = pkgRecord;
  const evalResult = getEffectiveTenantFeatures(resolved.tenant, pkg, new Date());
  const bundled = getBundledPresetsForPackage(pkg);

  const hasPersonalOverride = Boolean(
    userAppearance.globalMode !== null ||
      scopePref.presetId !== null ||
      scopePref.useCustomRules ||
      scopePref.customPresets.length > 0,
  );

  return {
    scopeId: resolved.scopeId,
    tenantId: resolved.tenant ? resolved.tenant.id : null,
    tenantName: resolved.tenant ? resolved.tenant.name : null,
    globalMode: userAppearance.globalMode,
    preference: {
      presetId: scopePref.presetId,
      customPresets: scopePref.customPresets.map((p) => ({ ...p })),
      customRules: scopePref.customRules.map((r) => ({ ...r })),
      useCustomRules: scopePref.useCustomRules,
    },
    bundledPresetIds: bundled.map((p) => p.id),
    packagePresets: pkg.packagePresets as unknown as ThemePresetDto[],
    effectiveFeatures: { ...evalResult.features },
    hasPersonalOverride,
    updatedAt: userAppearance.updatedAt,
  };
}

export function applyPersonalAppearanceUpdate(
  db: DataStore,
  resolved: ResolvedProfileContext,
  data: UpdateProfileAppearanceRequest,
): { dto: ProfileAppearanceDto } | { response: Response } {
  const state = getProfileState(db);
  const userAppearance = getUserAppearanceState(state, resolved.actorUserId);
  const currentPref = userAppearance.byScope.get(resolved.scopeId) ?? defaultAppearanceOverride();

  const pkgRecord = getScopeThemePackage(db, resolved.tenant);
  const features = getEffectiveTenantFeatures(resolved.tenant, pkgRecord.pkg, new Date()).features;
  const bundledIds = new Set(getBundledPresetsForPackage(pkgRecord.pkg).map((p) => p.id));

  if (
    data.globalMode !== undefined &&
    data.globalMode !== null &&
    data.globalMode !== userAppearance.globalMode &&
    !features.allowModeSwitch
  ) {
    return {
      response: errorResponse(
        403,
        CODES.appearanceFeatureDisabled,
        "Color mode switching is disabled by your tenant's Theme Package.",
      ),
    };
  }

  if (
    data.presetId !== undefined &&
    data.presetId !== null &&
    data.presetId !== currentPref.presetId &&
    !features.allowPresetSwitch &&
    !features.allowSeedBuilder
  ) {
    return {
      response: errorResponse(
        403,
        CODES.appearanceFeatureDisabled,
        "Preset switching is disabled by your tenant's Theme Package.",
      ),
    };
  }

  if (data.customPresets !== undefined) {
    const changed = JSON.stringify(data.customPresets) !== JSON.stringify(currentPref.customPresets);
    if (changed && !features.allowSeedBuilder) {
      return {
        response: errorResponse(
          403,
          CODES.appearanceFeatureDisabled,
          "Custom preset creation is disabled by your tenant's Theme Package.",
        ),
      };
    }
    const hasOverrides = data.customPresets.some(
      (p) =>
        p.overrides &&
        (Object.keys(p.overrides.light ?? {}).length > 0 ||
          Object.keys(p.overrides.dark ?? {}).length > 0),
    );
    if (changed && hasOverrides && !features.allowTokenOverrides) {
      return {
        response: errorResponse(
          403,
          CODES.appearanceFeatureDisabled,
          "Raw token overrides are disabled by your tenant's Theme Package.",
        ),
      };
    }
  }

  const rulesChanged =
    data.customRules !== undefined &&
    JSON.stringify(data.customRules) !== JSON.stringify(currentPref.customRules);
  if (
    (rulesChanged || (data.useCustomRules === true && !currentPref.useCustomRules)) &&
    !features.allowWorkspaceRules
  ) {
    return {
      response: errorResponse(
        403,
        CODES.appearanceFeatureDisabled,
        "Personal workspace rules are disabled by your tenant's Theme Package.",
      ),
    };
  }

  const nextCustomPresets = data.customPresets ?? currentPref.customPresets;
  const allowedCustomIds = new Set(
    features.allowSeedBuilder ? nextCustomPresets.map((p) => p.id) : [],
  );

  if (
    data.presetId !== undefined &&
    data.presetId !== null &&
    !bundledIds.has(data.presetId) &&
    !allowedCustomIds.has(data.presetId)
  ) {
    return {
      response: errorResponse(
        422,
        "VALIDATION_ERROR",
        "Selected preset is not included in your tenant's Theme Package.",
        [
          {
            field: "presetId",
            message: "Selected preset is not included in your tenant's Theme Package.",
          },
        ],
      ),
    };
  }

  if (data.globalMode !== undefined) userAppearance.globalMode = data.globalMode;
  userAppearance.byScope.set(resolved.scopeId, {
    presetId: data.presetId !== undefined ? data.presetId : currentPref.presetId,
    customPresets: nextCustomPresets,
    customRules: data.customRules !== undefined ? data.customRules : currentPref.customRules,
    useCustomRules:
      data.useCustomRules !== undefined ? data.useCustomRules : currentPref.useCustomRules,
  });
  userAppearance.updatedAt = nowIso();

  return { dto: toProfileAppearanceDto(db, resolved) };
}
