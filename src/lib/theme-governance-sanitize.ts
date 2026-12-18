import { sanitizePreset, type ThemePreset, type ThemeRule } from "@/theme";
import type {
  PersonalThemeOverride,
  TenantThemePackage,
  ThemeFeatureFlags,
} from "./theme-governance";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sanitizeFeatureFlags(raw: unknown, fallback: ThemeFeatureFlags): ThemeFeatureFlags {
  if (!isRecord(raw)) return { ...fallback };
  return {
    allowModeSwitch:
      typeof raw.allowModeSwitch === "boolean" ? raw.allowModeSwitch : fallback.allowModeSwitch,
    allowPresetSwitch:
      typeof raw.allowPresetSwitch === "boolean"
        ? raw.allowPresetSwitch
        : fallback.allowPresetSwitch,
    allowSeedBuilder:
      typeof raw.allowSeedBuilder === "boolean" ? raw.allowSeedBuilder : fallback.allowSeedBuilder,
    allowTokenOverrides:
      typeof raw.allowTokenOverrides === "boolean"
        ? raw.allowTokenOverrides
        : fallback.allowTokenOverrides,
    allowWorkspaceRules:
      typeof raw.allowWorkspaceRules === "boolean"
        ? raw.allowWorkspaceRules
        : fallback.allowWorkspaceRules,
  };
}

export function sanitizeRuleList(raw: unknown, fallback: ThemeRule[]): ThemeRule[] {
  if (!Array.isArray(raw)) return fallback.map((r) => ({ ...r }));
  const valid: ThemeRule[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (
      typeof item.id === "string" &&
      typeof item.pattern === "string" &&
      typeof item.presetId === "string" &&
      (item.matchType === "workspace" || item.matchType === "prefix" || item.matchType === "exact")
    ) {
      valid.push({
        id: item.id,
        label: typeof item.label === "string" && item.label.trim() ? item.label : item.pattern,
        matchType: item.matchType,
        pattern: item.pattern,
        presetId: item.presetId,
        mode: "inherit",
        enabled: Boolean(item.enabled),
      });
    }
  }
  return valid;
}

export function sanitizePackage(
  scopeId: string,
  raw: unknown,
  fallback: TenantThemePackage,
  defaultIncludedBuiltInIds: string[]
): TenantThemePackage {
  if (!isRecord(raw)) return fallback;

  const builtInIdSet = new Set(defaultIncludedBuiltInIds);
  const includedBuiltInIds = Array.isArray(raw.includedBuiltInIds)
    ? raw.includedBuiltInIds.filter(
        (id): id is string => typeof id === "string" && builtInIdSet.has(id)
      )
    : fallback.includedBuiltInIds;

  const packagePresets = Array.isArray(raw.packagePresets)
    ? raw.packagePresets
        .map((p) => sanitizePreset(p))
        .filter((p): p is ThemePreset => p !== null)
    : [];

  return {
    scopeId,
    includedBuiltInIds,
    packagePresets,
    defaultPresetId:
      typeof raw.defaultPresetId === "string" && raw.defaultPresetId.trim()
        ? raw.defaultPresetId
        : null,
    defaultMode:
      raw.defaultMode === "light" || raw.defaultMode === "dark" ? raw.defaultMode : "auto",
    useWorkspaceRules:
      typeof raw.useWorkspaceRules === "boolean"
        ? raw.useWorkspaceRules
        : fallback.useWorkspaceRules,
    workspaceRules: Array.isArray(raw.workspaceRules)
      ? sanitizeRuleList(raw.workspaceRules, fallback.workspaceRules)
      : fallback.workspaceRules,
    featureAccessMode: raw.featureAccessMode === "custom" ? "custom" : fallback.featureAccessMode,
    grantType: raw.grantType === "temporary" ? "temporary" : "permanent",
    grantExpiresAt: typeof raw.grantExpiresAt === "string" ? raw.grantExpiresAt : "",
    grantNote: typeof raw.grantNote === "string" ? raw.grantNote : "",
    customFeatures: sanitizeFeatureFlags(raw.customFeatures, fallback.customFeatures),
  };
}

export function sanitizePersonalOverride(
  raw: unknown,
  fallback: PersonalThemeOverride
): PersonalThemeOverride {
  if (!isRecord(raw)) return fallback;

  const customPresets = Array.isArray(raw.customPresets)
    ? raw.customPresets
        .map((p) => sanitizePreset(p))
        .filter((p): p is ThemePreset => p !== null)
    : [];

  return {
    presetId: typeof raw.presetId === "string" && raw.presetId.trim() ? raw.presetId : null,
    customPresets,
    customRules: sanitizeRuleList(raw.customRules, []),
    useCustomRules: Boolean(raw.useCustomRules),
  };
}
