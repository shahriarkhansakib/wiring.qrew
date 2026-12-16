import type { DataStore } from "./data-store";
import { terms } from "./terms";
import { QREW_ALL_BUILTIN_PRESETS, QREW_DEFAULT_RULES, QREW_THEME_CONFIG } from "./theme-config";
import type { Tenant, WorkspaceId } from "./types";
import {
  findMatchingRule,
  generatePresetTokens,
  saveThemeStore,
  sanitizePreset,
  type ColorModePreference,
  type SemanticTokens,
  type ThemeCapabilities,
  type ThemePreset,
  type ThemeRule,
  type ThemeStoreState,
} from "@/theme";

export const PLATFORM_SCOPE_ID = "__platform__";
export const ADMIN_THEME_CONFIG_STORAGE_KEY = "qrew_admin_theme_packages_v3";
export const PERSONAL_THEME_STORE_STORAGE_KEY = "qrew_personal_theme_overrides_v2";

export interface ThemeFeatureFlags {
  allowModeSwitch: boolean;
  allowPresetSwitch: boolean;
  allowSeedBuilder: boolean;
  allowTokenOverrides: boolean;
  allowWorkspaceRules: boolean;
}

export interface ThemeFeatureOptionMeta {
  key: keyof ThemeFeatureFlags;
  label: string;
  description: string;
}

export const THEME_FEATURE_OPTIONS: ThemeFeatureOptionMeta[] = [
  {
    key: "allowModeSwitch",
    label: "System / Light / Dark Mode",
    description: "Allow users to switch color mode in Topbar and Profile → Appearance.",
  },
  {
    key: "allowPresetSwitch",
    label: "Switch Bundled Presets",
    description: `Allow users to switch among presets bundled in this ${terms.tenant}'s Theme Package.`,
  },
  {
    key: "allowSeedBuilder",
    label: "OKLCH Seed Builder & Personal Presets",
    description: "Allow users to craft and save personal presets for their own view.",
  },
  {
    key: "allowTokenOverrides",
    label: "Raw Token Editor & JSON Import/Export",
    description: "Allow editing individual Tier 2 semantic CSS tokens and importing JSON.",
  },
  {
    key: "allowWorkspaceRules",
    label: "Personal Workspace / Route Rules",
    description: "Allow users to define personal per-workspace or route overrides.",
  },
];

export const FULL_THEME_FEATURES: ThemeFeatureFlags = {
  allowModeSwitch: true,
  allowPresetSwitch: true,
  allowSeedBuilder: true,
  allowTokenOverrides: true,
  allowWorkspaceRules: true,
};

export function getPlanDefaultThemeFeatures(plan?: string | null): ThemeFeatureFlags {
  const normalized = (plan || "").trim().toLowerCase();
  if (normalized === "enterprise") {
    return { ...FULL_THEME_FEATURES };
  }
  if (normalized === "professional" || normalized === "pro") {
    return {
      allowModeSwitch: true,
      allowPresetSwitch: true,
      allowSeedBuilder: true,
      allowTokenOverrides: false,
      allowWorkspaceRules: false,
    };
  }
  return {
    allowModeSwitch: true,
    allowPresetSwitch: true,
    allowSeedBuilder: false,
    allowTokenOverrides: false,
    allowWorkspaceRules: false,
  };
}

export interface TenantThemePackage {
  scopeId: string;
  /** Built-in preset IDs bundled into this tenant's deliverable package */
  includedBuiltInIds: string[];
  /** Custom presets crafted specifically for this tenant in Super Admin */
  packagePresets: ThemePreset[];
  /** null = use standard Qrew workspace preset mapping */
  defaultPresetId: string | null;
  /** Default color mode delivered with this tenant's package ("auto" = System, "light", or "dark") */
  defaultMode: ColorModePreference;
  /** Whether this package overrides per-workspace preset rules internally */
  useWorkspaceRules: boolean;
  workspaceRules: ThemeRule[];
  /** "plan-default" derives checkboxes from tenant.plan; "custom" uses customFeatures */
  featureAccessMode: "plan-default" | "custom";
  grantType: "permanent" | "temporary";
  /** YYYY-MM-DD or ISO date string when grantType === "temporary" */
  grantExpiresAt?: string;
  grantNote?: string;
  customFeatures: ThemeFeatureFlags;
}

export interface AdminThemeConfig {
  version: 2;
  /** Keyed strictly by customer tenantId */
  packages: Record<string, TenantThemePackage>;
}

export interface PersonalThemeOverride {
  presetId: string | null;
  customPresets: ThemePreset[];
  customRules: ThemeRule[];
  useCustomRules: boolean;
}

export interface PersonalThemeStore {
  version: 2;
  /** Personal color mode override when set by the user (null = use active tenant/internal default) */
  globalMode: ColorModePreference | null;
  /** Per-scope (tenantId or "__platform__") preset & rule overrides */
  byScope: Record<string, PersonalThemeOverride>;
}

const DEFAULT_INCLUDED_BUILTIN_IDS = QREW_ALL_BUILTIN_PRESETS.map((p) => p.id);

const TENANT_RULE_PATTERNS = new Set([
  "tenant",
  "tenant-landing",
  "tenant-super-admin",
  "office",
  "office-admin",
  "department",
  "member",
]);

export function createDefaultThemePackage(
  scopeId: string,
  plan?: string | null
): TenantThemePackage {
  const isPlatform = scopeId === PLATFORM_SCOPE_ID;
  const scopedRules = QREW_DEFAULT_RULES.filter((r) =>
    isPlatform ? !TENANT_RULE_PATTERNS.has(r.pattern) : TENANT_RULE_PATTERNS.has(r.pattern)
  ).map((r) => ({ ...r, mode: "inherit" as const }));

  return {
    scopeId,
    includedBuiltInIds: [...DEFAULT_INCLUDED_BUILTIN_IDS],
    packagePresets: [],
    defaultPresetId: isPlatform ? "qrew-platform-blue" : null,
    defaultMode: "auto",
    useWorkspaceRules: isPlatform,
    workspaceRules: scopedRules,
    featureAccessMode: isPlatform ? "custom" : "plan-default",
    grantType: "permanent",
    grantExpiresAt: "",
    grantNote: "",
    customFeatures: isPlatform ? { ...FULL_THEME_FEATURES } : getPlanDefaultThemeFeatures(plan),
  };
}

export function getDefaultAdminThemeConfig(): AdminThemeConfig {
  return {
    version: 2,
    packages: {},
  };
}

export function getDefaultPersonalThemeOverride(): PersonalThemeOverride {
  return {
    presetId: null,
    customPresets: [],
    customRules: [],
    useCustomRules: false,
  };
}

export function getDefaultPersonalThemeStore(): PersonalThemeStore {
  return {
    version: 2,
    globalMode: null,
    byScope: {},
  };
}

export function getBundledPresetsForPackage(pkg: TenantThemePackage): ThemePreset[] {
  const includedSet = new Set(pkg.includedBuiltInIds);
  const builtIns = QREW_ALL_BUILTIN_PRESETS.filter((p) => includedSet.has(p.id));
  const combined = [...builtIns, ...pkg.packagePresets];
  return combined.length > 0 ? combined : [QREW_ALL_BUILTIN_PRESETS[0]];
}

export interface EffectiveTenantFeaturesResult {
  features: ThemeFeatureFlags;
  source:
    | "platform-unrestricted"
    | "plan-default"
    | "custom-permanent"
    | "custom-temporary"
    | "plan-fallback-expired";
  expired: boolean;
}

export function isTemporaryGrantExpired(
  grantExpiresAt?: string,
  referenceDate?: Date | null
): boolean {
  if (!referenceDate || !grantExpiresAt || !grantExpiresAt.trim()) return false;
  const trimmed = grantExpiresAt.trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T23:59:59.999Z`)
    : new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getTime() < referenceDate.getTime();
}

export function getEffectiveTenantFeatures(
  tenant: Pick<Tenant, "id" | "plan"> | null | undefined,
  pkg?: TenantThemePackage | null,
  referenceDate?: Date | null
): EffectiveTenantFeaturesResult {
  if (!tenant) {
    return {
      features: { ...FULL_THEME_FEATURES },
      source: "platform-unrestricted",
      expired: false,
    };
  }

  const planDefaults = getPlanDefaultThemeFeatures(tenant.plan);
  if (!pkg || pkg.featureAccessMode !== "custom") {
    return {
      features: planDefaults,
      source: "plan-default",
      expired: false,
    };
  }

  if (
    pkg.grantType === "temporary" &&
    isTemporaryGrantExpired(pkg.grantExpiresAt, referenceDate)
  ) {
    return {
      features: planDefaults,
      source: "plan-fallback-expired",
      expired: true,
    };
  }

  return {
    features: { ...pkg.customFeatures },
    source: pkg.grantType === "temporary" ? "custom-temporary" : "custom-permanent",
    expired: false,
  };
}

export function featureFlagsToCapabilities(
  flags: ThemeFeatureFlags,
  maxCustomPresets = 50
): Partial<ThemeCapabilities> {
  return {
    canSwitchMode: flags.allowModeSwitch,
    canSwitchPreset: flags.allowPresetSwitch || flags.allowSeedBuilder,
    canUseSeedBuilder: flags.allowSeedBuilder,
    canEditRawTokens: flags.allowSeedBuilder && flags.allowTokenOverrides,
    canManageRules: flags.allowWorkspaceRules,
    maxCustomPresets: flags.allowSeedBuilder ? maxCustomPresets : 0,
  };
}

export interface RouteTenantLookupContext {
  workspace?: WorkspaceId | string | null;
  tenantId?: string | null;
  deptId?: string | null;
  userId?: string | null;
}

export function resolveActiveTenantIdFromRoute(
  pathname: string,
  search: string,
  sessionWorkspace: string | null,
  sessionContext: RouteTenantLookupContext | null,
  store: Pick<DataStore, "getDepartmentById" | "getOfficeById" | "data">
): string | null {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const segments = cleanPath === "/" ? [] : cleanPath.slice(1).split("/").map(decodeURIComponent);
  if (segments.length === 0) return null;

  const root = segments[0];

  if (
    root === "tenant" ||
    root === "tenant-landing" ||
    root === "tenant-super-admin" ||
    root === "office" ||
    root === "office-admin"
  ) {
    // These routes carry the tenant slug; packages are keyed by tenant id.
    return store.data.tenants.find((t) => t.slug === segments[1])?.id ?? null;
  }

  if (root === "department" && segments[1]) {
    const dept = store.getDepartmentById(segments[1]);
    const office = dept ? store.getOfficeById(dept.officeId) : null;
    return office?.tenantId ?? null;
  }

  if (root === "member" && segments[1]) {
    const staff = (store.data.officeStaff || []).find((os) => os.userId === segments[1]);
    return staff?.tenantId ?? null;
  }

  if (root === "profile") {
    const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    const ws = (sp.get("ws") ||
      sp.get("workspace") ||
      sp.get("from") ||
      sessionWorkspace ||
      "") as WorkspaceId;
    if (!ws || !TENANT_RULE_PATTERNS.has(ws)) {
      return null;
    }
    const qpTenant = sp.get("tenantId");
    if (qpTenant) return qpTenant;

    const qpDept = sp.get("deptId") || sessionContext?.deptId;
    if (ws === "department" && qpDept) {
      const dept = store.getDepartmentById(qpDept);
      const office = dept ? store.getOfficeById(dept.officeId) : null;
      if (office?.tenantId) return office.tenantId;
    }

    const qpUser = sp.get("userId") || sp.get("memberId") || sessionContext?.userId;
    if (ws === "member" && qpUser) {
      const staff = (store.data.officeStaff || []).find((os) => os.userId === qpUser);
      if (staff?.tenantId) return staff.tenantId;
    }

    return sessionContext?.tenantId || null;
  }

  return null;
}

export interface QrewThemeGovernanceResolution {
  scopeId: string;
  activeTenant: Tenant | null;
  activePackage: TenantThemePackage;
  bundledPresets: ThemePreset[];
  effectiveFeatures: ThemeFeatureFlags;
  featureSource: EffectiveTenantFeaturesResult["source"];
  grantExpired: boolean;
  inheritedPresetId: string;
  inheritedMode: ColorModePreference;
  inheritedSourceLabel: string;
  hasPersonalOverride: boolean;
  isPersonalOverrideApplied: boolean;
  hasPersonalPresetOrRuleOverride: boolean;
  controlledState: ThemeStoreState;
  capabilitiesOverride: Partial<ThemeCapabilities>;
}

export function resolveQrewThemeGovernance(params: {
  pathname: string;
  search?: string;
  sessionWorkspace?: string | null;
  activeTenant: Tenant | null;
  adminConfig: AdminThemeConfig;
  personalStore: PersonalThemeStore;
  referenceDate?: Date | null;
}): QrewThemeGovernanceResolution {
  const {
    pathname,
    search = "",
    sessionWorkspace = null,
    activeTenant,
    adminConfig,
    personalStore,
    referenceDate = null,
  } = params;

  const scopeId = activeTenant ? activeTenant.id : PLATFORM_SCOPE_ID;
  // Qrew Internal is never a customer tenant and stays strictly isolated from adminConfig.packages
  const activePackage = activeTenant
    ? adminConfig.packages[scopeId] ?? createDefaultThemePackage(scopeId, activeTenant.plan)
    : createDefaultThemePackage(PLATFORM_SCOPE_ID);

  const personalOverride =
    personalStore.byScope[scopeId] ?? getDefaultPersonalThemeOverride();

  const bundledPresets = getBundledPresetsForPackage(activePackage);
  const bundledIds = new Set(bundledPresets.map((p) => p.id));

  const featureEval = getEffectiveTenantFeatures(activeTenant, activePackage, referenceDate);
  const features = featureEval.features;

  const defaultMatchedRule = findMatchingRule(
    QREW_DEFAULT_RULES,
    pathname,
    QREW_THEME_CONFIG.workspaceMatching,
    search,
    sessionWorkspace
  );

  // Live Qrew workspaces always keep their own signature Qrew workspace themes;
  // Super Admin Theme Settings configures deliverable packages & Profile Appearance permissions only.
  const inheritedPresetId = defaultMatchedRule?.presetId ?? "qrew-platform-blue";
  const inheritedMode: ColorModePreference = "auto";

  const inheritedSourceLabel = activeTenant
    ? `${activeTenant.name} (Workspace Default)`
    : defaultMatchedRule
    ? `Qrew Internal · ${defaultMatchedRule.label}`
    : "Qrew Internal";

  // Apply scoped personal overrides (strictly within bundledPresets + personal presets + tenant checkboxes)
  const canPersonalPreset = features.allowPresetSwitch || features.allowSeedBuilder;
  const allowedPersonalPresets = features.allowSeedBuilder ? personalOverride.customPresets : [];
  const personalPresetIds = new Set(allowedPersonalPresets.map((p) => p.id));

  const validPersonalPresetId =
    canPersonalPreset &&
    personalOverride.presetId &&
    (bundledIds.has(personalOverride.presetId) || personalPresetIds.has(personalOverride.presetId))
      ? personalOverride.presetId
      : null;

  const effectivePersonalMode =
    features.allowModeSwitch && personalStore.globalMode ? personalStore.globalMode : null;

  const effectivePersonalRules =
    features.allowWorkspaceRules && personalOverride.useCustomRules
      ? personalOverride.customRules
      : null;

  let rulesForResolver: ThemeRule[];
  if (effectivePersonalRules) {
    rulesForResolver = effectivePersonalRules.map((r) => ({ ...r, mode: "inherit" as const }));
  } else if (validPersonalPresetId) {
    rulesForResolver = [];
  } else {
    rulesForResolver = QREW_DEFAULT_RULES.map((r) => ({
      ...r,
      mode: "inherit" as const,
    }));
  }

  const controlledState: ThemeStoreState = {
    version: 1,
    globalPresetId: validPersonalPresetId ?? inheritedPresetId,
    globalMode: effectivePersonalMode ?? inheritedMode,
    customPresets: allowedPersonalPresets,
    rules: rulesForResolver,
  };

  const hasPersonalOverride = Boolean(
    personalStore.globalMode !== null ||
      personalOverride.presetId ||
      personalOverride.useCustomRules
  );

  const hasPersonalPresetOrRuleOverride = Boolean(validPersonalPresetId || effectivePersonalRules);

  const isPersonalOverrideApplied = Boolean(
    validPersonalPresetId || effectivePersonalMode !== null || effectivePersonalRules
  );

  return {
    scopeId,
    activeTenant,
    activePackage,
    bundledPresets,
    effectiveFeatures: features,
    featureSource: featureEval.source,
    grantExpired: featureEval.expired,
    inheritedPresetId,
    inheritedMode,
    inheritedSourceLabel,
    hasPersonalOverride,
    isPersonalOverrideApplied,
    hasPersonalPresetOrRuleOverride,
    controlledState,
    capabilitiesOverride: featureFlagsToCapabilities(features),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeFeatureFlags(raw: unknown, fallback: ThemeFeatureFlags): ThemeFeatureFlags {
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

function sanitizeRuleList(raw: unknown, fallback: ThemeRule[]): ThemeRule[] {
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

function sanitizePackage(scopeId: string, raw: unknown): TenantThemePackage {
  const fallback = createDefaultThemePackage(scopeId);
  if (!isRecord(raw)) return fallback;

  const builtInIdSet = new Set(DEFAULT_INCLUDED_BUILTIN_IDS);
  const includedBuiltInIds = Array.isArray(raw.includedBuiltInIds)
    ? raw.includedBuiltInIds.filter((id): id is string => typeof id === "string" && builtInIdSet.has(id))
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

export function loadAdminThemeConfig(): AdminThemeConfig {
  const defaults = getDefaultAdminThemeConfig();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(ADMIN_THEME_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.packages)) return defaults;

    const packages: Record<string, TenantThemePackage> = {};
    for (const [scopeId, rawPkg] of Object.entries(parsed.packages)) {
      if (scopeId === PLATFORM_SCOPE_ID) continue;
      packages[scopeId] = sanitizePackage(scopeId, rawPkg);
    }

    return {
      version: 2,
      packages,
    };
  } catch {
    return defaults;
  }
}

export function saveAdminThemeConfig(config: AdminThemeConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ADMIN_THEME_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

function sanitizePersonalOverride(raw: unknown): PersonalThemeOverride {
  const fallback = getDefaultPersonalThemeOverride();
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

export function loadPersonalThemeStore(): PersonalThemeStore {
  const defaults = getDefaultPersonalThemeStore();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(PERSONAL_THEME_STORE_STORAGE_KEY);
    if (!raw) {
      // Seed globalMode from legacy qrew_ui_theme if present
      const legacyTheme = window.localStorage.getItem("qrew_ui_theme");
      if (legacyTheme === "light" || legacyTheme === "dark") {
        return { ...defaults, globalMode: legacyTheme };
      }
      if (legacyTheme === "system") {
        return { ...defaults, globalMode: "auto" };
      }
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.byScope)) return defaults;

    let globalMode: ColorModePreference | null =
      parsed.globalMode === "auto" || parsed.globalMode === "light" || parsed.globalMode === "dark"
        ? parsed.globalMode
        : parsed.globalMode === "system"
        ? "auto"
        : null;

    const byScope: Record<string, PersonalThemeOverride> = {};
    for (const [scopeId, rawOverride] of Object.entries(parsed.byScope)) {
      if (
        !globalMode &&
        isRecord(rawOverride) &&
        (rawOverride.mode === "auto" || rawOverride.mode === "light" || rawOverride.mode === "dark")
      ) {
        globalMode = rawOverride.mode;
      }
      byScope[scopeId] = sanitizePersonalOverride(rawOverride);
    }
    return {
      version: 2,
      globalMode,
      byScope,
    };
  } catch {
    return defaults;
  }
}

export function savePersonalThemeStore(store: PersonalThemeStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PERSONAL_THEME_STORE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Mirrors active package rules + personal preferences into `qrew_theme_store_v1`
 * and `qrew_tokens_cache_v2` so `getBlockingThemeInitScript` prevents FOUC on reload.
 */
export function syncPrepaintThemeMirror(params: {
  adminConfig: AdminThemeConfig;
  personalStore: PersonalThemeStore;
  tenants: Tenant[];
}): void {
  if (typeof window === "undefined") return;
  const { adminConfig, personalStore, tenants } = params;

  try {
    const platformPersonal =
      personalStore.byScope[PLATFORM_SCOPE_ID] ?? getDefaultPersonalThemeOverride();

    const allCustomPresets: ThemePreset[] = [];
    const tenantRules: ThemeRule[] = [];

    for (const [scopeId, pkg] of Object.entries(adminConfig.packages)) {
      if (scopeId === PLATFORM_SCOPE_ID) continue;
      allCustomPresets.push(...pkg.packagePresets);
    }
    for (const ov of Object.values(personalStore.byScope)) {
      allCustomPresets.push(...ov.customPresets);
    }

    for (const tenant of tenants) {
      const pkg =
        adminConfig.packages[tenant.id] ?? createDefaultThemePackage(tenant.id, tenant.plan);
      const ov = personalStore.byScope[tenant.id] ?? getDefaultPersonalThemeOverride();
      const feat = getEffectiveTenantFeatures(tenant, pkg).features;
      const bundled = getBundledPresetsForPackage(pkg);
      const bundledIds = new Set(bundled.map((p) => p.id));
      const personalPresetIds = new Set(ov.customPresets.map((p) => p.id));

      const effectivePreset =
        (feat.allowPresetSwitch || feat.allowSeedBuilder) &&
        ov.presetId &&
        (bundledIds.has(ov.presetId) || personalPresetIds.has(ov.presetId))
          ? ov.presetId
          : null;

      if (!effectivePreset) {
        continue;
      }

      const prefixes = [
        `/tenant/${encodeURIComponent(tenant.slug)}`,
        `/tenant-landing/${encodeURIComponent(tenant.slug)}`,
        `/tenant-super-admin/${encodeURIComponent(tenant.slug)}`,
        `/office/${encodeURIComponent(tenant.slug)}`,
        `/office-admin/${encodeURIComponent(tenant.slug)}`,
      ];

      for (const prefix of prefixes) {
        tenantRules.push({
          id: `tenant-prepaint-${tenant.id}-${prefix}`,
          label: `${tenant.name} Personal Override`,
          matchType: "prefix",
          pattern: prefix,
          presetId: effectivePreset,
          mode: "inherit",
          enabled: true,
        });
      }
    }

    const baseWorkspaceRules = QREW_DEFAULT_RULES.map((r) => ({
      ...r,
      mode: "inherit" as const,
    }));

    const effectiveRules: ThemeRule[] = (
      platformPersonal.useCustomRules
        ? platformPersonal.customRules.map((r) => ({ ...r, mode: "inherit" as const }))
        : [...baseWorkspaceRules, ...tenantRules]
    );

    const mirrorStore: ThemeStoreState = {
      version: 1,
      globalPresetId: platformPersonal.presetId ?? "qrew-platform-blue",
      globalMode: personalStore.globalMode ?? "auto",
      customPresets: allCustomPresets,
      rules: effectiveRules,
    };

    saveThemeStore(mirrorStore, QREW_THEME_CONFIG.defaultProfileId, QREW_THEME_CONFIG);

    const tokenCache: Record<string, { light: SemanticTokens; dark: SemanticTokens }> = {};
    for (const preset of [...QREW_ALL_BUILTIN_PRESETS, ...allCustomPresets]) {
      tokenCache[preset.id] = generatePresetTokens(preset);
    }
    window.localStorage.setItem("qrew_tokens_cache_v2", JSON.stringify(tokenCache));
  } catch {
    // Ignore storage errors
  }
}
