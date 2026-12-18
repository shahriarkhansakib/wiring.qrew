"use client";

import React, {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { QREW_ALL_BUILTIN_PRESETS, QREW_THEME_CONFIG } from "@/lib/theme-config";
import {
  resolveActiveOfficeIdFromRoute,
  type OfficeThemeDefault,
  type OfficeThemeDefaultsStore,
} from "@/lib/office-theme";
import {
  getDefaultPersonalThemeOverride,
  resolveActiveTenantIdFromRoute,
  resolveQrewThemeGovernance,
  syncPrepaintThemeMirror,
  type AdminThemeConfig,
  type PersonalThemeOverride,
  type QrewThemeGovernanceResolution,
} from "@/lib/theme-governance";
import type { Tenant } from "@/lib/types";
import type { ColorModePreference } from "@/theme";
import { NextThemeProvider, useTheme } from "@/theme/next";
import { useQrewThemeActions } from "./qrew-theme-actions";
import {
  SERVER_ADMIN_DEFAULT,
  SERVER_OFFICE_DEFAULTS,
  SERVER_PERSONAL_DEFAULT,
  getAdminSnapshot,
  getClientReferenceDate,
  getOfficeDefaultsSnapshot,
  getPersonalSnapshot,
  getServerReferenceDate,
  readSessionContextClient,
  readSessionWorkspaceClient,
  subscribeAdmin,
  subscribeOfficeDefaults,
  subscribePersonal,
  subscribeSessionNoop,
  writeAdminSnapshot,
  writeOfficeDefault,
  writePersonalGlobalMode,
  writePersonalScope,
  type QrewThemeContextValue,
} from "./qrew-theme-sync";

export type { QrewThemeContextValue };

const QrewThemeContext = createContext<QrewThemeContextValue | null>(null);

function SearchSync({ onSearch }: { onSearch: (qs: string) => void }) {
  const searchParams = useSearchParams();
  const qs = searchParams.toString();

  useEffect(() => {
    onSearch(qs ? `?${qs}` : "");
  }, [qs, onSearch]);

  return null;
}

function QrewThemeInner({
  children,
  governance,
  adminConfig,
  personalGlobalMode,
  personalOverride,
  officeDefaultsStore,
  tenants,
  commitAdmin,
  commitPersonalGlobalMode,
  commitPersonalScope,
  commitOfficeDefault,
}: {
  children: React.ReactNode;
  governance: QrewThemeGovernanceResolution;
  adminConfig: AdminThemeConfig;
  personalGlobalMode: ColorModePreference | null;
  personalOverride: PersonalThemeOverride;
  officeDefaultsStore: OfficeThemeDefaultsStore;
  tenants: Tenant[];
  commitAdmin: (updater: (prev: AdminThemeConfig) => AdminThemeConfig) => void;
  commitPersonalGlobalMode: (mode: ColorModePreference | null) => void;
  commitPersonalScope: (
    scopeId: string,
    updater: (prev: PersonalThemeOverride) => PersonalThemeOverride
  ) => void;
  commitOfficeDefault: (
    officeId: string,
    updater: (prev: OfficeThemeDefault) => OfficeThemeDefault | null
  ) => void;
}) {
  const theme = useTheme();
  const { clearStudioPreview, pathname: activePathname } = theme;

  useEffect(() => {
    clearStudioPreview();
  }, [activePathname, clearStudioPreview]);

  const actions = useQrewThemeActions({
    theme,
    governance,
    adminConfig,
    tenants,
    commitAdmin,
    commitPersonalGlobalMode,
    commitPersonalScope,
    commitOfficeDefault,
  });

  const value = useMemo<QrewThemeContextValue>(
    () => ({
      theme,
      governance,
      adminConfig,
      personalGlobalMode,
      personalOverride,
      officeDefaultsStore,
      tenants,
      ...actions,
    }),
    [
      theme,
      governance,
      adminConfig,
      personalGlobalMode,
      personalOverride,
      officeDefaultsStore,
      tenants,
      actions,
    ]
  );

  return <QrewThemeContext.Provider value={value}>{children}</QrewThemeContext.Provider>;
}

export function QrewThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const [search, setSearch] = useState("");
  const { store, version } = useQrewStore();

  const adminConfig = useSyncExternalStore(
    subscribeAdmin,
    getAdminSnapshot,
    () => SERVER_ADMIN_DEFAULT
  );
  const personalStore = useSyncExternalStore(
    subscribePersonal,
    getPersonalSnapshot,
    () => SERVER_PERSONAL_DEFAULT
  );
  const officeDefaultsStore = useSyncExternalStore(
    subscribeOfficeDefaults,
    getOfficeDefaultsSnapshot,
    () => SERVER_OFFICE_DEFAULTS
  );

  const sessionWorkspace = useSyncExternalStore(
    subscribeSessionNoop,
    readSessionWorkspaceClient,
    () => null
  );
  const sessionContextJson = useSyncExternalStore(
    subscribeSessionNoop,
    readSessionContextClient,
    () => "{}"
  );

  const sessionContext = useMemo(() => {
    try {
      return JSON.parse(sessionContextJson) as {
        tenantId?: string;
        officeId?: string;
        deptId?: string;
        userId?: string;
      };
    } catch {
      return {};
    }
  }, [sessionContextJson]);

  const tenants = useMemo(() => {
    void version;
    return store.getTenants();
  }, [store, version]);

  const offices = useMemo(() => {
    void version;
    return store.data.offices;
  }, [store, version]);

  const activeTenant = useMemo(() => {
    void version;
    const tid = resolveActiveTenantIdFromRoute(
      pathname,
      search,
      sessionWorkspace,
      sessionContext,
      store
    );
    return tid ? store.getTenantById(tid) ?? null : null;
  }, [pathname, search, sessionWorkspace, sessionContext, store, version]);

  const activeOfficeId = useMemo(() => {
    void version;
    return resolveActiveOfficeIdFromRoute(
      pathname,
      search,
      sessionWorkspace,
      sessionContext,
      store
    );
  }, [pathname, search, sessionWorkspace, sessionContext, store, version]);

  const activeOfficeDefault = activeOfficeId
    ? officeDefaultsStore.byOfficeId[activeOfficeId] ?? null
    : null;

  const referenceDate = useSyncExternalStore(
    subscribeSessionNoop,
    getClientReferenceDate,
    getServerReferenceDate
  );

  const governance = useMemo(
    () =>
      resolveQrewThemeGovernance({
        pathname,
        search,
        sessionWorkspace,
        activeTenant,
        activeOfficeId,
        officeDefault: activeOfficeDefault,
        adminConfig,
        personalStore,
        referenceDate,
      }),
    [
      pathname,
      search,
      sessionWorkspace,
      activeTenant,
      activeOfficeId,
      activeOfficeDefault,
      adminConfig,
      personalStore,
      referenceDate,
    ]
  );

  const activePersonalOverride = useMemo(
    () => personalStore.byScope[governance.scopeId] ?? getDefaultPersonalThemeOverride(),
    [personalStore.byScope, governance.scopeId]
  );

  const commitAdmin = useCallback(
    (updater: (prev: AdminThemeConfig) => AdminThemeConfig) => writeAdminSnapshot(updater),
    []
  );
  const commitPersonalGlobalMode = useCallback(
    (mode: ColorModePreference | null) => writePersonalGlobalMode(mode),
    []
  );
  const commitPersonalScope = useCallback(
    (scopeId: string, updater: (prev: PersonalThemeOverride) => PersonalThemeOverride) =>
      writePersonalScope(scopeId, updater),
    []
  );
  const commitOfficeDefault = useCallback(
    (officeId: string, updater: (prev: OfficeThemeDefault) => OfficeThemeDefault | null) =>
      writeOfficeDefault(officeId, updater),
    []
  );

  useEffect(() => {
    syncPrepaintThemeMirror({ adminConfig, personalStore, officeDefaultsStore, tenants, offices });
  }, [adminConfig, personalStore, officeDefaultsStore, tenants, offices]);

  const resolverCapabilities = useMemo(
    () =>
      governance.hasPersonalPresetOrRuleOverride || governance.hasOfficePresetOverride
        ? { ...governance.capabilitiesOverride, canSwitchPreset: true }
        : { ...governance.capabilitiesOverride, canSwitchPreset: true, canManageRules: true },
    [
      governance.hasPersonalPresetOrRuleOverride,
      governance.hasOfficePresetOverride,
      governance.capabilitiesOverride,
    ]
  );

  const resolverProvisionedPresets = useMemo(
    () =>
      governance.hasPersonalPresetOrRuleOverride || governance.hasOfficePresetOverride
        ? governance.bundledPresets
        : QREW_ALL_BUILTIN_PRESETS,
    [
      governance.hasPersonalPresetOrRuleOverride,
      governance.hasOfficePresetOverride,
      governance.bundledPresets,
    ]
  );

  return (
    <>
      <Suspense fallback={null}>
        <SearchSync onSearch={setSearch} />
      </Suspense>
      <NextThemeProvider
        config={QREW_THEME_CONFIG}
        controlledState={governance.controlledState}
        capabilitiesOverride={resolverCapabilities}
        provisionedPresetsOverride={resolverProvisionedPresets}
        defaultPresetIdOverride={governance.inheritedPresetId}
        defaultModeOverride={governance.inheritedMode}
      >
        <QrewThemeInner
          governance={governance}
          adminConfig={adminConfig}
          personalGlobalMode={personalStore.globalMode}
          personalOverride={activePersonalOverride}
          officeDefaultsStore={officeDefaultsStore}
          tenants={tenants}
          commitAdmin={commitAdmin}
          commitPersonalGlobalMode={commitPersonalGlobalMode}
          commitPersonalScope={commitPersonalScope}
          commitOfficeDefault={commitOfficeDefault}
        >
          {children}
        </QrewThemeInner>
      </NextThemeProvider>
    </>
  );
}

export function useQrewTheme(): QrewThemeContextValue {
  const ctx = useContext(QrewThemeContext);
  if (!ctx) {
    throw new Error("useQrewTheme must be used inside QrewThemeProvider.");
  }
  return ctx;
}
