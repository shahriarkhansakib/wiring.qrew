"use client";

import {
  OFFICE_THEME_DEFAULTS_STORAGE_KEY,
  getDefaultOfficeThemeDefault,
  getDefaultOfficeThemeDefaultsStore,
  loadOfficeThemeDefaultsStore,
  saveOfficeThemeDefaultsStore,
  type OfficeThemeDefault,
  type OfficeThemeDefaultsStore,
} from "@/lib/office-theme";
import {
  ADMIN_THEME_CONFIG_STORAGE_KEY,
  PERSONAL_THEME_STORE_STORAGE_KEY,
  getDefaultAdminThemeConfig,
  getDefaultPersonalThemeOverride,
  getDefaultPersonalThemeStore,
  loadAdminThemeConfig,
  loadPersonalThemeStore,
  saveAdminThemeConfig,
  savePersonalThemeStore,
  type AdminThemeConfig,
  type PersonalThemeOverride,
  type PersonalThemeStore,
  type QrewThemeGovernanceResolution,
  type TenantThemePackage,
} from "@/lib/theme-governance";
import type { Tenant } from "@/lib/types";
import type { ColorModePreference, ThemePreset, ThemeRule } from "@/theme";
import type { ThemeContextValue } from "@/theme/ThemeProvider";

export interface QrewThemeContextValue {
  theme: ThemeContextValue;
  governance: QrewThemeGovernanceResolution;
  adminConfig: AdminThemeConfig;
  personalGlobalMode: ColorModePreference | null;
  personalOverride: PersonalThemeOverride;
  officeDefaultsStore: OfficeThemeDefaultsStore;
  tenants: Tenant[];

  setOfficeThemeDefault: (officeId: string, next: OfficeThemeDefault) => void;
  resetOfficeThemeDefault: (officeId: string) => void;

  setPersonalPreset: (presetId: string | null) => void;
  setPersonalMode: (mode: ColorModePreference | null) => void;
  togglePersonalMode: () => void;
  savePersonalPreset: (preset: ThemePreset) => void;
  deletePersonalPreset: (presetId: string) => void;
  upsertPersonalRule: (rule: ThemeRule) => void;
  deletePersonalRule: (ruleId: string) => void;
  togglePersonalRule: (ruleId: string) => void;
  setUsePersonalRules: (enabled: boolean) => void;
  resetPersonalOverrides: () => void;

  getPackage: (scopeId: string) => TenantThemePackage;
  updatePackage: (
    scopeId: string,
    updater: (prev: TenantThemePackage) => TenantThemePackage
  ) => void;
  resetPackage: (scopeId: string) => void;
  togglePackageBuiltIn: (scopeId: string, presetId: string) => void;
  savePackagePreset: (scopeId: string, preset: ThemePreset) => void;
  deletePackagePreset: (scopeId: string, presetId: string) => void;
  duplicatePackagePreset: (
    scopeId: string,
    presetId: string,
    customName?: string
  ) => ThemePreset | null;
  upsertPackageRule: (scopeId: string, rule: ThemeRule) => void;
  deletePackageRule: (scopeId: string, ruleId: string) => void;
  togglePackageRule: (scopeId: string, ruleId: string) => void;
  resetPackageRules: (scopeId: string) => void;
  resetAllPackages: () => void;
}

const ADMIN_SYNC_LISTENERS = new Set<() => void>();
const PERSONAL_SYNC_LISTENERS = new Set<() => void>();
const OFFICE_THEME_SYNC_LISTENERS = new Set<() => void>();

let adminSnapshotCache: { raw: string | null; value: AdminThemeConfig } | null = null;
let personalSnapshotCache: { raw: string | null; value: PersonalThemeStore } | null = null;
let officeDefaultsSnapshotCache: { raw: string | null; value: OfficeThemeDefaultsStore } | null =
  null;
export const SERVER_ADMIN_DEFAULT = getDefaultAdminThemeConfig();
export const SERVER_PERSONAL_DEFAULT = getDefaultPersonalThemeStore();
export const SERVER_OFFICE_DEFAULTS = getDefaultOfficeThemeDefaultsStore();

export function getAdminSnapshot(): AdminThemeConfig {
  if (typeof window === "undefined") return SERVER_ADMIN_DEFAULT;
  try {
    const raw = window.localStorage.getItem(ADMIN_THEME_CONFIG_STORAGE_KEY);
    if (!adminSnapshotCache || adminSnapshotCache.raw !== raw) {
      adminSnapshotCache = { raw, value: loadAdminThemeConfig() };
    }
    return adminSnapshotCache.value;
  } catch {
    return SERVER_ADMIN_DEFAULT;
  }
}

export function getPersonalSnapshot(): PersonalThemeStore {
  if (typeof window === "undefined") return SERVER_PERSONAL_DEFAULT;
  try {
    const raw = window.localStorage.getItem(PERSONAL_THEME_STORE_STORAGE_KEY);
    if (!personalSnapshotCache || personalSnapshotCache.raw !== raw) {
      personalSnapshotCache = { raw, value: loadPersonalThemeStore() };
    }
    return personalSnapshotCache.value;
  } catch {
    return SERVER_PERSONAL_DEFAULT;
  }
}

export function subscribeAdmin(listener: () => void): () => void {
  ADMIN_SYNC_LISTENERS.add(listener);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === ADMIN_THEME_CONFIG_STORAGE_KEY) {
        adminSnapshotCache = null;
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      ADMIN_SYNC_LISTENERS.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    ADMIN_SYNC_LISTENERS.delete(listener);
  };
}

export function subscribePersonal(listener: () => void): () => void {
  PERSONAL_SYNC_LISTENERS.add(listener);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === PERSONAL_THEME_STORE_STORAGE_KEY) {
        personalSnapshotCache = null;
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      PERSONAL_SYNC_LISTENERS.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    PERSONAL_SYNC_LISTENERS.delete(listener);
  };
}

export function writeAdminSnapshot(updater: (prev: AdminThemeConfig) => AdminThemeConfig): void {
  const next = updater(getAdminSnapshot());
  saveAdminThemeConfig(next);
  adminSnapshotCache = { raw: JSON.stringify(next), value: next };
  for (const listener of ADMIN_SYNC_LISTENERS) listener();
}

export function writePersonalGlobalMode(mode: ColorModePreference | null): void {
  const prevStore = getPersonalSnapshot();
  const next: PersonalThemeStore = { ...prevStore, globalMode: mode };
  savePersonalThemeStore(next);
  personalSnapshotCache = { raw: JSON.stringify(next), value: next };
  for (const listener of PERSONAL_SYNC_LISTENERS) listener();
}

export function writePersonalScope(
  scopeId: string,
  updater: (prev: PersonalThemeOverride) => PersonalThemeOverride
): void {
  const prevStore = getPersonalSnapshot();
  const prevScope = prevStore.byScope[scopeId] ?? getDefaultPersonalThemeOverride();
  const nextScope = updater(prevScope);
  const next: PersonalThemeStore = {
    ...prevStore,
    byScope: { ...prevStore.byScope, [scopeId]: nextScope },
  };
  savePersonalThemeStore(next);
  personalSnapshotCache = { raw: JSON.stringify(next), value: next };
  for (const listener of PERSONAL_SYNC_LISTENERS) listener();
}

export function getOfficeDefaultsSnapshot(): OfficeThemeDefaultsStore {
  if (typeof window === "undefined") return SERVER_OFFICE_DEFAULTS;
  try {
    const raw = window.localStorage.getItem(OFFICE_THEME_DEFAULTS_STORAGE_KEY);
    if (!officeDefaultsSnapshotCache || officeDefaultsSnapshotCache.raw !== raw) {
      officeDefaultsSnapshotCache = { raw, value: loadOfficeThemeDefaultsStore() };
    }
    return officeDefaultsSnapshotCache.value;
  } catch {
    return SERVER_OFFICE_DEFAULTS;
  }
}

export function subscribeOfficeDefaults(listener: () => void): () => void {
  OFFICE_THEME_SYNC_LISTENERS.add(listener);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === OFFICE_THEME_DEFAULTS_STORAGE_KEY) {
        officeDefaultsSnapshotCache = null;
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      OFFICE_THEME_SYNC_LISTENERS.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    OFFICE_THEME_SYNC_LISTENERS.delete(listener);
  };
}

export function writeOfficeDefault(
  officeId: string,
  updater: (prev: OfficeThemeDefault) => OfficeThemeDefault | null
): void {
  const prevStore = getOfficeDefaultsSnapshot();
  const prevEntry = prevStore.byOfficeId[officeId] ?? getDefaultOfficeThemeDefault();
  const nextEntry = updater(prevEntry);
  const nextByOfficeId = { ...prevStore.byOfficeId };
  if (!nextEntry || (!nextEntry.presetId && !nextEntry.defaultMode)) {
    delete nextByOfficeId[officeId];
  } else {
    nextByOfficeId[officeId] = nextEntry;
  }
  const next: OfficeThemeDefaultsStore = {
    version: 1,
    byOfficeId: nextByOfficeId,
  };
  saveOfficeThemeDefaultsStore(next);
  officeDefaultsSnapshotCache = { raw: JSON.stringify(next), value: next };
  for (const listener of OFFICE_THEME_SYNC_LISTENERS) listener();
}

export function subscribeSessionNoop() {
  return () => {};
}

export function readSessionWorkspaceClient(): string | null {
  try {
    return window.sessionStorage.getItem("qrew_active_workspace") || null;
  } catch {
    return null;
  }
}

export function readSessionContextClient(): string {
  try {
    return window.sessionStorage.getItem("qrew_active_context") || "{}";
  } catch {
    return "{}";
  }
}

let cachedClientReferenceDate: Date | null = null;
export function getClientReferenceDate(): Date | null {
  if (!cachedClientReferenceDate) {
    cachedClientReferenceDate = new Date();
  }
  return cachedClientReferenceDate;
}

export function getServerReferenceDate(): Date | null {
  return null;
}
