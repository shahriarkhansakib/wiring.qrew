import type { DataStore } from "./data-store";
import type { Office, Tenant } from "./types";
import type { ColorModePreference, ThemePreset, ThemeRule } from "@/theme";

export const OFFICE_THEME_DEFAULTS_STORAGE_KEY = "qrew_office_theme_defaults_v1";

export interface OfficeThemeDefault {
  /** Preset ID selected from the tenant's delivered Theme Package; null = inherit package default. */
  presetId: string | null;
  /** Default color mode for the office ("auto" | "light" | "dark"); null = inherit package default. */
  defaultMode: ColorModePreference | null;
}

export interface OfficeThemeDefaultsStore {
  version: 1;
  /** Keyed strictly by officeId. */
  byOfficeId: Record<string, OfficeThemeDefault>;
}

export function getDefaultOfficeThemeDefault(): OfficeThemeDefault {
  return {
    presetId: null,
    defaultMode: null,
  };
}

export function getDefaultOfficeThemeDefaultsStore(): OfficeThemeDefaultsStore {
  return {
    version: 1,
    byOfficeId: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeColorMode(raw: unknown): ColorModePreference | null {
  if (raw === "auto" || raw === "light" || raw === "dark") return raw;
  if (raw === "system") return "auto";
  return null;
}

function sanitizeOfficeThemeDefault(raw: unknown): OfficeThemeDefault {
  if (!isRecord(raw)) return getDefaultOfficeThemeDefault();
  return {
    presetId:
      typeof raw.presetId === "string" && raw.presetId.trim() ? raw.presetId.trim() : null,
    defaultMode: sanitizeColorMode(raw.defaultMode),
  };
}

export function loadOfficeThemeDefaultsStore(): OfficeThemeDefaultsStore {
  const defaults = getDefaultOfficeThemeDefaultsStore();
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(OFFICE_THEME_DEFAULTS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.byOfficeId)) return defaults;

    const byOfficeId: Record<string, OfficeThemeDefault> = {};
    for (const [officeId, entry] of Object.entries(parsed.byOfficeId)) {
      const cleanedId = officeId.trim();
      if (!cleanedId) continue;
      byOfficeId[cleanedId] = sanitizeOfficeThemeDefault(entry);
    }

    return {
      version: 1,
      byOfficeId,
    };
  } catch {
    return defaults;
  }
}

export function saveOfficeThemeDefaultsStore(store: OfficeThemeDefaultsStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OFFICE_THEME_DEFAULTS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

export interface OfficeThemeLookupContext {
  officeId?: string | null;
  deptId?: string | null;
  userId?: string | null;
}

/**
 * Resolves the active customer-facing office ID for office theme defaults.
 * Deliberately excludes `/office-config` so the Configuration Centre keeps its own Qrew plum theme.
 */
export function resolveActiveOfficeIdFromRoute(
  pathname: string,
  search: string,
  sessionWorkspace: string | null,
  sessionContext: OfficeThemeLookupContext | null,
  store: Pick<DataStore, "getDepartmentById" | "data">
): string | null {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const segments = cleanPath === "/" ? [] : cleanPath.slice(1).split("/").map(decodeURIComponent);
  if (segments.length === 0) return null;

  const root = segments[0];

  if ((root === "office" || root === "office-admin") && segments[1] && segments[2]) {
    const tenant = store.data.tenants.find((t) => t.slug === segments[1]);
    if (!tenant) return null;
    const office = store.data.offices.find(
      (o) => o.tenantId === tenant.id && o.slug === segments[2]
    );
    return office?.id ?? null;
  }

  if (root === "department" && segments[1]) {
    const dept = store.getDepartmentById(segments[1]);
    return dept?.officeId ?? null;
  }

  if (root === "member" && segments[1]) {
    const staff = (store.data.officeStaff || []).find((os) => os.userId === segments[1]);
    return staff?.officeId ?? null;
  }

  if (root === "profile") {
    const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    const ws = sp.get("ws") || sp.get("workspace") || sp.get("from") || sessionWorkspace || "";
    if (ws !== "office" && ws !== "office-admin" && ws !== "department" && ws !== "member") {
      return null;
    }
    const qpOffice = sp.get("officeId");
    if (qpOffice) return qpOffice;

    const qpDept = sp.get("deptId") || sessionContext?.deptId;
    if (ws === "department" && qpDept) {
      const dept = store.getDepartmentById(qpDept);
      if (dept?.officeId) return dept.officeId;
    }

    const qpUser = sp.get("userId") || sp.get("memberId") || sessionContext?.userId;
    if (ws === "member" && qpUser) {
      const staff = (store.data.officeStaff || []).find((os) => os.userId === qpUser);
      if (staff?.officeId) return staff.officeId;
    }

    return sessionContext?.officeId || null;
  }

  return null;
}

export interface EffectiveOfficeThemeSelection {
  packageDefaultPresetId: string | null;
  effectivePackagePresetId: string;
  selectedPresetId: string | null;
  isSelectedPresetMissing: boolean;
  effectivePresetId: string;
  effectiveMode: ColorModePreference;
  isPresetOverridden: boolean;
  isModeOverridden: boolean;
}

/**
 * Computes the effective office theme selection inside a tenant's delivered Theme Package.
 * If the office's saved preset was later removed from the package, it falls back cleanly
 * to the package default (or the first bundled preset).
 */
export function resolveEffectiveOfficeTheme(params: {
  bundledPresets: ThemePreset[];
  packageDefaultPresetId: string | null;
  packageDefaultMode: ColorModePreference;
  allowModeSwitch: boolean;
  officeDefault: OfficeThemeDefault | null | undefined;
}): EffectiveOfficeThemeSelection {
  const {
    bundledPresets,
    packageDefaultPresetId,
    packageDefaultMode,
    allowModeSwitch,
    officeDefault,
  } = params;

  const bundledIds = new Set(bundledPresets.map((p) => p.id));
  const fallbackPresetId = bundledPresets[0]?.id ?? "qrew-office-teal";
  const resolvedPkgDefaultId =
    packageDefaultPresetId && bundledIds.has(packageDefaultPresetId)
      ? packageDefaultPresetId
      : null;
  const effectivePackagePresetId = resolvedPkgDefaultId ?? fallbackPresetId;

  const rawSelectedPresetId = officeDefault?.presetId ?? null;
  const isSelectedPresetMissing = Boolean(
    rawSelectedPresetId && !bundledIds.has(rawSelectedPresetId)
  );
  const validOfficePresetId =
    rawSelectedPresetId && bundledIds.has(rawSelectedPresetId) ? rawSelectedPresetId : null;

  const validOfficeMode =
    allowModeSwitch && officeDefault?.defaultMode ? officeDefault.defaultMode : null;

  return {
    packageDefaultPresetId: resolvedPkgDefaultId,
    effectivePackagePresetId,
    selectedPresetId: rawSelectedPresetId,
    isSelectedPresetMissing,
    effectivePresetId: validOfficePresetId ?? effectivePackagePresetId,
    effectiveMode: validOfficeMode ?? packageDefaultMode,
    isPresetOverridden: Boolean(validOfficePresetId),
    isModeOverridden: Boolean(validOfficeMode),
  };
}

/**
 * Resolves the office-level fallback preset and mode used by `resolveQrewThemeGovernance`.
 */
export function resolveOfficeThemeFallback(params: {
  activeTenant: Tenant | null;
  activeOfficeId: string | null;
  officeDefault: OfficeThemeDefault | null;
  bundledIds: Set<string>;
  packageDefaultPresetId: string | null;
  allowModeSwitch: boolean;
  basePresetId: string;
}): {
  validOfficePresetId: string | null;
  validOfficeMode: ColorModePreference | null;
  hasOfficePresetOverride: boolean;
  inheritedPresetId: string;
  inheritedMode: ColorModePreference;
} {
  const {
    activeTenant,
    activeOfficeId,
    officeDefault,
    bundledIds,
    packageDefaultPresetId,
    allowModeSwitch,
    basePresetId,
  } = params;

  const validOfficePresetId =
    activeTenant &&
    activeOfficeId &&
    officeDefault?.presetId &&
    bundledIds.has(officeDefault.presetId)
      ? officeDefault.presetId
      : null;

  const validOfficeMode =
    activeTenant && activeOfficeId && allowModeSwitch && officeDefault?.defaultMode
      ? officeDefault.defaultMode
      : null;

  const isStaleOfficePreset = Boolean(
    activeTenant &&
      activeOfficeId &&
      officeDefault?.presetId &&
      !bundledIds.has(officeDefault.presetId)
  );
  const validPackageDefaultId =
    packageDefaultPresetId && bundledIds.has(packageDefaultPresetId)
      ? packageDefaultPresetId
      : null;

  return {
    validOfficePresetId,
    validOfficeMode,
    hasOfficePresetOverride: Boolean(validOfficePresetId || (isStaleOfficePreset && validPackageDefaultId)),
    inheritedPresetId:
      validOfficePresetId ??
      (isStaleOfficePreset ? validPackageDefaultId ?? basePresetId : basePresetId),
    inheritedMode: validOfficeMode ?? "auto",
  };
}

/**
 * Builds pre-paint theme rules for offices with a saved office default preset.
 */
export function buildOfficePrepaintRules(params: {
  tenant: Tenant;
  offices: Office[];
  officeDefaultsStore: OfficeThemeDefaultsStore | undefined;
  bundledIds: Set<string>;
  packageDefaultPresetId: string | null;
}): ThemeRule[] {
  const { tenant, offices, officeDefaultsStore, bundledIds, packageDefaultPresetId } = params;
  if (!officeDefaultsStore) return [];

  const rules: ThemeRule[] = [];
  const pkgDefaultId =
    packageDefaultPresetId && bundledIds.has(packageDefaultPresetId)
      ? packageDefaultPresetId
      : null;

  for (const office of offices) {
    if (office.tenantId !== tenant.id) continue;
    const officeDef = officeDefaultsStore.byOfficeId[office.id];
    if (!officeDef?.presetId) continue;
    const resolvedPreset = bundledIds.has(officeDef.presetId) ? officeDef.presetId : pkgDefaultId;
    if (!resolvedPreset) continue;
    for (const prefix of [
      `/office/${encodeURIComponent(tenant.slug)}/${encodeURIComponent(office.slug)}`,
      `/office-admin/${encodeURIComponent(tenant.slug)}/${encodeURIComponent(office.slug)}`,
    ]) {
      rules.push({
        id: `office-prepaint-${office.id}-${prefix}`,
        label: `${office.name} Office Default`,
        matchType: "prefix",
        pattern: prefix,
        presetId: resolvedPreset,
        mode: "inherit",
        enabled: true,
      });
    }
  }

  return rules;
}
