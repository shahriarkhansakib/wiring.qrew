import { describe, expect, it } from "vitest";
import { DataStore } from "../data-store";
import { DEFAULT_DATA } from "../seed-data";
import { getWorkspacePageTitle, routes } from "../routes";
import { QREW_THEME_CONFIG, QREW_WORKSPACE_PRESETS } from "../theme-config";
import {
  PLATFORM_SCOPE_ID,
  createDefaultThemePackage,
  getBundledPresetsForPackage,
  getDefaultAdminThemeConfig,
  getDefaultPersonalThemeOverride,
  getDefaultPersonalThemeStore,
  getEffectiveTenantFeatures,
  getPlanDefaultThemeFeatures,
  resolveActiveTenantIdFromRoute,
  resolveQrewThemeGovernance,
} from "../theme-governance";
import {
  BUILT_IN_PRESETS,
  auditPresetContrast,
  colorToAccentSeed,
  colorToNeutralSeed,
  contrastRatio,
  cssColorToNormalizedOklch,
  formatSeedFormats,
  generatePresetTokens,
  parseCssColor,
  resolveThemeForPath,
} from "@/theme";
import { SEED_IDS } from "@/lib/seed-ids";

function createTestStore() {
  return new DataStore({
    loadSync: () => structuredClone(DEFAULT_DATA),
    saveSync: () => {},
    resetSync: () => structuredClone(DEFAULT_DATA),
    loadAsync: async () => structuredClone(DEFAULT_DATA),
    saveAsync: async () => {},
  });
}

describe("Theme governance: per-tenant Theme Packages & personal override isolation", () => {
  it("resolves plan-default checkboxes and Super Admin permanent/temporary overrides", () => {
    const enterprise = { id: SEED_IDS.tenant.sst, plan: "Enterprise" };
    const professional = { id: SEED_IDS.tenant.apex, plan: "Professional" };
    const starter = { id: "ten_basic", plan: "Starter" };

    expect(getPlanDefaultThemeFeatures(enterprise.plan)).toMatchObject({
      allowModeSwitch: true,
      allowPresetSwitch: true,
      allowSeedBuilder: true,
      allowTokenOverrides: true,
      allowWorkspaceRules: true,
    });

    expect(getPlanDefaultThemeFeatures(professional.plan)).toMatchObject({
      allowModeSwitch: true,
      allowPresetSwitch: true,
      allowSeedBuilder: true,
      allowTokenOverrides: false,
      allowWorkspaceRules: false,
    });

    expect(getPlanDefaultThemeFeatures(starter.plan)).toMatchObject({
      allowModeSwitch: true,
      allowPresetSwitch: true,
      allowSeedBuilder: false,
      allowTokenOverrides: false,
      allowWorkspaceRules: false,
    });

    const pkg = createDefaultThemePackage(starter.id, starter.plan);
    pkg.featureAccessMode = "custom";
    pkg.grantType = "temporary";
    pkg.grantExpiresAt = "2026-12-10";
    pkg.customFeatures.allowSeedBuilder = true;
    pkg.customFeatures.allowTokenOverrides = true;

    const activeGrant = getEffectiveTenantFeatures(
      starter,
      pkg,
      new Date("2026-12-02T12:00:00Z")
    );
    expect(activeGrant.source).toBe("custom-temporary");
    expect(activeGrant.expired).toBe(false);
    expect(activeGrant.features.allowSeedBuilder).toBe(true);
    expect(activeGrant.features.allowTokenOverrides).toBe(true);

    const expiredGrant = getEffectiveTenantFeatures(
      starter,
      pkg,
      new Date("2026-12-15T12:00:00Z")
    );
    expect(expiredGrant.source).toBe("plan-fallback-expired");
    expect(expiredGrant.expired).toBe(true);
    expect(expiredGrant.features.allowSeedBuilder).toBe(false);
    expect(expiredGrant.features.allowTokenOverrides).toBe(false);
  });

  it("isolates delivered Theme Packages between tenants and Qrew Internal", () => {
    const store = createTestStore();
    const sst = store.getTenantById(SEED_IDS.tenant.sst)!;
    const apex = store.getTenantById(SEED_IDS.tenant.apex)!;
    const adminConfig = getDefaultAdminThemeConfig();

    const sstCraftedPreset = {
      ...structuredClone(BUILT_IN_PRESETS[0]),
      id: "pkg-sst-maritime",
      name: "SST Maritime Custom",
      isBuiltIn: false,
    };

    const sstPkg = createDefaultThemePackage(sst.id, sst.plan);
    sstPkg.includedBuiltInIds = ["qrew-office-teal", "emerald-canopy"];
    sstPkg.packagePresets = [sstCraftedPreset];
    sstPkg.defaultPresetId = sstCraftedPreset.id;
    sstPkg.defaultMode = "dark";
    adminConfig.packages[sst.id] = sstPkg;

    // Even if stale storage contained a __platform__ package, Qrew Internal ignores it
    const staleInternalPkg = createDefaultThemePackage(PLATFORM_SCOPE_ID);
    staleInternalPkg.defaultMode = "dark";
    staleInternalPkg.defaultPresetId = "emerald-canopy";
    adminConfig.packages[PLATFORM_SCOPE_ID] = staleInternalPkg;

    const personalStore = getDefaultPersonalThemeStore();

    // SST package bundles ONLY its selected presets, while live Qrew workspaces keep their own colors
    const sstGov = resolveQrewThemeGovernance({
      pathname: "/office/sst/chittagong-store/dashboard",
      activeTenant: sst,
      adminConfig,
      personalStore,
    });
    expect(sstGov.bundledPresets.map((p) => p.id)).toEqual([
      "qrew-office-teal",
      "emerald-canopy",
      "pkg-sst-maritime",
    ]);
    expect(sstGov.inheritedPresetId).toBe("qrew-office-teal");
    expect(sstGov.inheritedMode).toBe("auto");

    // Tenant and Office Admin routes under SST also retain their own Qrew workspace colors
    const sstTenantGov = resolveQrewThemeGovernance({
      pathname: "/tenant/sst/overview",
      activeTenant: sst,
      adminConfig,
      personalStore,
    });
    expect(sstTenantGov.inheritedPresetId).toBe("qrew-tenant-purple");
    expect(sstTenantGov.inheritedMode).toBe("auto");

    const sstOfficeAdminGov = resolveQrewThemeGovernance({
      pathname: "/office-admin/sst/chittagong-store/overview",
      activeTenant: sst,
      adminConfig,
      personalStore,
    });
    expect(sstOfficeAdminGov.inheritedPresetId).toBe("qrew-config-orange");
    expect(sstOfficeAdminGov.inheritedMode).toBe("auto");

    // Apex Logistics does NOT see SST's crafted preset or SST's dark default
    const apexGov = resolveQrewThemeGovernance({
      pathname: "/tenant/apex/overview",
      activeTenant: apex,
      adminConfig,
      personalStore,
    });
    expect(apexGov.bundledPresets.some((p) => p.id === "pkg-sst-maritime")).toBe(false);
    expect(apexGov.inheritedPresetId).toBe("qrew-tenant-purple");
    expect(apexGov.inheritedMode).toBe("auto");

    // Super Admin / Platform does NOT inherit SST's package or treat Qrew Internal as a tenant
    const platformGov = resolveQrewThemeGovernance({
      pathname: "/super-admin/theme-settings",
      activeTenant: null,
      adminConfig,
      personalStore,
    });
    expect(platformGov.scopeId).toBe(PLATFORM_SCOPE_ID);
    expect(platformGov.bundledPresets.some((p) => p.id === "pkg-sst-maritime")).toBe(false);
    expect(platformGov.inheritedPresetId).toBe("qrew-platform-blue");
    expect(platformGov.inheritedMode).toBe("auto");

    // Office Config stays isolated on Qrew Internal's Plum preset even for SST routes
    const officeConfigGov = resolveQrewThemeGovernance({
      pathname: "/office-config/sst/chittagong-store/overview",
      activeTenant: null,
      adminConfig,
      personalStore,
    });
    expect(officeConfigGov.scopeId).toBe(PLATFORM_SCOPE_ID);
    expect(officeConfigGov.bundledPresets.some((p) => p.id === "pkg-sst-maritime")).toBe(false);
    expect(officeConfigGov.inheritedPresetId).toBe("qrew-office-config");
    expect(officeConfigGov.inheritedMode).toBe("auto");
  });

  it("isolates personal overrides per tenant and enforces package feature checkboxes", () => {
    const store = createTestStore();
    const sst = store.getTenantById(SEED_IDS.tenant.sst)!;
    const apex = store.getTenantById(SEED_IDS.tenant.apex)!;
    const adminConfig = getDefaultAdminThemeConfig();

    const sstPkg = createDefaultThemePackage(sst.id, sst.plan);
    sstPkg.includedBuiltInIds = ["qrew-office-teal", "emerald-canopy", "nordic-slate"];
    sstPkg.defaultPresetId = "emerald-canopy";
    adminConfig.packages[sst.id] = sstPkg;

    const personalStore = getDefaultPersonalThemeStore();
    personalStore.globalMode = "light";
    const sstOverride = getDefaultPersonalThemeOverride();
    sstOverride.presetId = "nordic-slate";
    personalStore.byScope[sst.id] = sstOverride;

    // 1. Personal override applies inside SST when SST checkboxes allow it
    const sstPersonalGov = resolveQrewThemeGovernance({
      pathname: "/office/sst/chittagong-store/dashboard",
      activeTenant: sst,
      adminConfig,
      personalStore,
    });
    expect(sstPersonalGov.isPersonalOverrideApplied).toBe(true);
    const resolvedSstPersonal = resolveThemeForPath({
      pathname: "/office/sst/chittagong-store/dashboard",
      state: sstPersonalGov.controlledState,
      systemPrefersDark: false,
      provisionedPresetsOverride: sstPersonalGov.bundledPresets,
      defaultPresetIdOverride: sstPersonalGov.inheritedPresetId,
      defaultModeOverride: sstPersonalGov.inheritedMode,
      workspaceMatching: QREW_THEME_CONFIG.workspaceMatching,
      capabilitiesOverride: sstPersonalGov.capabilitiesOverride,
    });
    expect(resolvedSstPersonal.preset.id).toBe("nordic-slate");
    expect(resolvedSstPersonal.resolvedMode).toBe("light");

    // 2. SST personal preset override does NOT leak into Apex or Super Admin
    //    (while personal globalMode stays synced across all routes)
    const apexGov = resolveQrewThemeGovernance({
      pathname: "/tenant/apex/overview",
      activeTenant: apex,
      adminConfig,
      personalStore,
    });
    expect(apexGov.controlledState.globalPresetId).toBe("qrew-tenant-purple");
    expect(apexGov.controlledState.globalMode).toBe("light");

    const superAdminGov = resolveQrewThemeGovernance({
      pathname: "/super-admin/theme-settings",
      activeTenant: null,
      adminConfig,
      personalStore,
    });
    expect(superAdminGov.controlledState.globalPresetId).toBe("qrew-platform-blue");
    expect(superAdminGov.controlledState.globalMode).toBe("light");

    // 3. When Super Admin unchecks preset switching in SST's package, personal preset override is blocked
    sstPkg.featureAccessMode = "custom";
    sstPkg.customFeatures = {
      ...sstPkg.customFeatures,
      allowPresetSwitch: false,
      allowSeedBuilder: false,
    };

    const sstLockedGov = resolveQrewThemeGovernance({
      pathname: "/office/sst/chittagong-store/dashboard",
      activeTenant: sst,
      adminConfig,
      personalStore,
    });
    expect(sstLockedGov.hasPersonalPresetOrRuleOverride).toBe(false);
    const resolvedLocked = resolveThemeForPath({
      pathname: "/office/sst/chittagong-store/dashboard",
      state: sstLockedGov.controlledState,
      systemPrefersDark: false,
      provisionedPresetsOverride: sstLockedGov.bundledPresets,
      defaultPresetIdOverride: sstLockedGov.inheritedPresetId,
      defaultModeOverride: sstLockedGov.inheritedMode,
      workspaceMatching: QREW_THEME_CONFIG.workspaceMatching,
      capabilitiesOverride: {
        ...sstLockedGov.capabilitiesOverride,
        canSwitchPreset: true,
        canManageRules: true,
      },
    });
    expect(resolvedLocked.preset.id).toBe("qrew-office-teal");
    expect(resolvedLocked.resolvedMode).toBe("light"); // allowModeSwitch remains true
  });

  it("resolves active tenant ID and Super Admin route metadata", () => {
    const store = createTestStore();

    expect(
      resolveActiveTenantIdFromRoute("/super-admin/theme-settings", "", null, null, store)
    ).toBeNull();
    expect(
      resolveActiveTenantIdFromRoute("/office-config/sst/chittagong-store/overview", "", null, null, store)
    ).toBeNull();
    expect(
      resolveActiveTenantIdFromRoute("/profile", `?tab=appearance&ws=office-config&tenantId=${SEED_IDS.tenant.sst}`, null, null, store)
    ).toBeNull();
    expect(
      resolveActiveTenantIdFromRoute("/tenant/apex/overview", "", null, null, store)
    ).toBe(SEED_IDS.tenant.apex);
    expect(
      resolveActiveTenantIdFromRoute(`/department/${SEED_IDS.department.chittagongOps}/overview`, "", null, null, store)
    ).toBe(SEED_IDS.tenant.sst);
    expect(
      resolveActiveTenantIdFromRoute(`/member/${SEED_IDS.user.nusrat}/overview`, "", null, null, store)
    ).toBe(SEED_IDS.tenant.sst);
    expect(
      resolveActiveTenantIdFromRoute(
        "/profile",
        `?tab=appearance&ws=tenant&tenantId=${SEED_IDS.tenant.apex}`,
        null,
        null,
        store
      )
    ).toBe(SEED_IDS.tenant.apex);

    expect(getBundledPresetsForPackage(createDefaultThemePackage(SEED_IDS.tenant.sst)).length).toBeGreaterThan(0);
    expect(getWorkspacePageTitle("super-admin", "theme-settings")).toBeNull();
    expect(routes.superAdmin("theme-settings")).toBe("/super-admin/theme-settings");
  });

  it("enforces uniform System / Light / Dark mode across all routes regardless of workspace rules", () => {
    const store = createTestStore();
    const sst = store.getTenantById(SEED_IDS.tenant.sst)!;
    const adminConfig = getDefaultAdminThemeConfig();
    const personalStore = getDefaultPersonalThemeStore();

    // Even if legacy package or personal rules still carry a rule-level mode, uniform globalMode wins
    const sstPkg = createDefaultThemePackage(sst.id, sst.plan);
    sstPkg.useWorkspaceRules = true;
    sstPkg.workspaceRules = sstPkg.workspaceRules.map((r) => ({ ...r, mode: "dark" }));
    adminConfig.packages[sst.id] = sstPkg;
    personalStore.byScope[sst.id] = {
      ...getDefaultPersonalThemeOverride(),
      useCustomRules: true,
      customRules: [
        {
          id: "legacy-office-rule",
          label: "Office Dark",
          matchType: "workspace",
          pattern: "office",
          presetId: "qrew-office-teal",
          mode: "dark",
          enabled: true,
        },
      ],
    };

    const routesToCheck: Array<{ pathname: string; tenant: typeof sst | null }> = [
      { pathname: "/", tenant: null },
      { pathname: "/platform/overview", tenant: null },
      { pathname: "/super-admin/theme-settings", tenant: null },
      { pathname: "/tenant-landing/sst", tenant: sst },
      { pathname: "/tenant/sst/overview", tenant: sst },
      { pathname: "/office/sst/chittagong-store/dashboard", tenant: sst },
      { pathname: "/office-config/sst/chittagong-store/overview", tenant: null },
    ];

    // System ("auto") follows OS preference on every route
    personalStore.globalMode = "auto";
    for (const entry of routesToCheck) {
      const gov = resolveQrewThemeGovernance({
        pathname: entry.pathname,
        activeTenant: entry.tenant,
        adminConfig,
        personalStore,
      });
      const resolvedWhenOsDark = resolveThemeForPath({
        pathname: entry.pathname,
        state: gov.controlledState,
        systemPrefersDark: true,
        provisionedPresetsOverride: gov.bundledPresets,
        defaultPresetIdOverride: gov.inheritedPresetId,
        defaultModeOverride: gov.inheritedMode,
        workspaceMatching: QREW_THEME_CONFIG.workspaceMatching,
        capabilitiesOverride: gov.capabilitiesOverride,
      });
      expect(resolvedWhenOsDark.resolvedMode).toBe("dark");

      const resolvedWhenOsLight = resolveThemeForPath({
        pathname: entry.pathname,
        state: gov.controlledState,
        systemPrefersDark: false,
        provisionedPresetsOverride: gov.bundledPresets,
        defaultPresetIdOverride: gov.inheritedPresetId,
        defaultModeOverride: gov.inheritedMode,
        workspaceMatching: QREW_THEME_CONFIG.workspaceMatching,
        capabilitiesOverride: gov.capabilitiesOverride,
      });
      expect(resolvedWhenOsLight.resolvedMode).toBe("light");
    }

    personalStore.globalMode = "dark";
    for (const entry of routesToCheck) {
      const gov = resolveQrewThemeGovernance({
        pathname: entry.pathname,
        activeTenant: entry.tenant,
        adminConfig,
        personalStore,
      });
      const resolved = resolveThemeForPath({
        pathname: entry.pathname,
        state: gov.controlledState,
        systemPrefersDark: false,
        provisionedPresetsOverride: gov.bundledPresets,
        defaultPresetIdOverride: gov.inheritedPresetId,
        defaultModeOverride: gov.inheritedMode,
        workspaceMatching: QREW_THEME_CONFIG.workspaceMatching,
        capabilitiesOverride: gov.capabilitiesOverride,
      });
      expect(resolved.resolvedMode, `Expected dark mode on ${entry.pathname}`).toBe("dark");
    }

    personalStore.globalMode = "light";
    for (const entry of routesToCheck) {
      const gov = resolveQrewThemeGovernance({
        pathname: entry.pathname,
        activeTenant: entry.tenant,
        adminConfig,
        personalStore,
      });
      const resolved = resolveThemeForPath({
        pathname: entry.pathname,
        state: gov.controlledState,
        systemPrefersDark: true,
        provisionedPresetsOverride: gov.bundledPresets,
        defaultPresetIdOverride: gov.inheritedPresetId,
        defaultModeOverride: gov.inheritedMode,
        workspaceMatching: QREW_THEME_CONFIG.workspaceMatching,
        capabilitiesOverride: gov.capabilitiesOverride,
      });
      expect(resolved.resolvedMode, `Expected light mode on ${entry.pathname}`).toBe("light");
    }
  });

  it("enforces WCAG contrast and crisp white button ink on dark-mode Qrew accents", () => {
    for (const preset of BUILT_IN_PRESETS) {
      const pair = generatePresetTokens(preset);
      for (const mode of ["light", "dark"] as const) {
        const audit = auditPresetContrast(pair[mode]);
        for (const item of audit) {
          expect(
            item.pass,
            `${preset.id} (${mode}) failed "${item.label}": ${item.ratio}:1 < ${item.target}:1`
          ).toBe(true);
        }
      }
    }

    for (const qrewPreset of QREW_WORKSPACE_PRESETS) {
      const pair = generatePresetTokens(qrewPreset);
      expect(pair.dark["--text-on-accent"]).toBe("#FFFFFF");
      expect(
        contrastRatio(pair.dark["--text-on-accent"], pair.dark["--accent-default"])
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(pair.dark["--accent-default"], pair.dark["--bg-surface"])
      ).toBeGreaterThanOrEqual(3.0);
      expect(
        contrastRatio(pair.dark["--text-link"], pair.dark["--bg-surface"])
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("parses HEX, RGB, HSL, HWB, OKLAB, and OKLCH inputs into accent and neutral seeds", () => {
    expect(parseCssColor("#2563EB")).toMatchObject({ r: 37, g: 99, b: 235 });
    expect(parseCssColor("2563eb")).toMatchObject({ r: 37, g: 99, b: 235 });
    expect(parseCssColor("rgb(37, 99, 235)")).toMatchObject({ r: 37, g: 99, b: 235 });
    expect(parseCssColor("hsl(221, 83%, 53%)")).toMatchObject({ r: 36, g: 99, b: 235 });
    expect(parseCssColor("hsl(0.6turn 83% 53% / 0.8)")).toMatchObject({ r: 36, g: 115, b: 235, alpha: 0.8 });
    expect(parseCssColor("hwb(221 14% 8%)")).toBeTruthy();
    expect(parseCssColor("oklch(0.55 0.18 255)")).toBeTruthy();
    expect(parseCssColor("oklab(0.55 -0.05 -0.17)")).toBeTruthy();
    expect(parseCssColor("not-a-color")).toBeNull();

    const hslAccent = colorToAccentSeed("hsl(221deg 83% 53%)");
    expect(hslAccent).toBeTruthy();
    expect(hslAccent!.hue).toBeGreaterThan(245);
    expect(hslAccent!.hue).toBeLessThan(275);
    expect(hslAccent!.chroma).toBeGreaterThan(0.15);

    const oklchAccent = colorToAccentSeed("oklch(0.62 0.19 0.5turn)");
    expect(oklchAccent).toEqual({ hue: 180, chroma: 0.19 });

    const slateNeutral = colorToNeutralSeed("hsl(215, 25%, 27%)");
    expect(slateNeutral).toBeTruthy();
    expect(slateNeutral!.chroma).toBeGreaterThan(0.01);
    expect(slateNeutral!.chroma).toBeLessThanOrEqual(0.06);

    expect(colorToNeutralSeed("#737373")).toEqual({ hue: 0, chroma: 0 });
    expect(formatSeedFormats(255, 0.18, 0.55)).toMatchObject({
      hex: expect.stringMatching(/^#[0-9A-F]{6}$/),
      hsl: expect.stringMatching(/^hsl\(\d+, \d+%, \d+%\)$/),
      oklch: "oklch(0.55 0.180 255)",
    });

    expect(cssColorToNormalizedOklch("#2563EB")).toMatch(/^oklch\(/);
    expect(cssColorToNormalizedOklch("2563eb")).toBe(cssColorToNormalizedOklch("#2563EB"));
    expect(cssColorToNormalizedOklch("rgb(37, 99, 235)")).toBe(
      cssColorToNormalizedOklch("#2563EB")
    );
    expect(cssColorToNormalizedOklch("hsl(221, 83%, 53%)")).toMatch(/^oklch\(/);
    expect(cssColorToNormalizedOklch("hsl(221 83% 53% / 0.5)")).toMatch(/^oklch\(.+ \/ 0\.5\)$/);
    expect(cssColorToNormalizedOklch("hwb(221 14% 8%)")).toMatch(/^oklch\(/);
    expect(cssColorToNormalizedOklch("oklab(0.55 -0.05 -0.17)")).toMatch(/^oklch\(/);
    expect(cssColorToNormalizedOklch("oklch(0.55 0.18 255)")).toBe("oklch(0.55 0.18 255)");
    expect(cssColorToNormalizedOklch("#2563EB", 0.45)).toMatch(/^oklch\(.+ \/ 0\.45\)$/);
    expect(cssColorToNormalizedOklch("not-a-color")).toBeNull();
  });
});
