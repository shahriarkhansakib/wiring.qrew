import { describe, expect, it } from "vitest";
import type { AccessSnapshotDto } from "@/contracts";
import { DataStore } from "../data-store";
import {
  resolveActiveOfficeIdFromRoute,
  resolveEffectiveOfficeTheme,
} from "../office-theme";
import { evaluateRoutePolicy, getRoutePolicy } from "../route-policies";
import { DEFAULT_DATA } from "../seed-data";
import { SEED_IDS } from "../seed-ids";
import { BUILT_IN_PRESETS } from "@/theme";
import {
  createDefaultThemePackage,
  getBundledPresetsForPackage,
  getDefaultAdminThemeConfig,
  getDefaultPersonalThemeOverride,
  getDefaultPersonalThemeStore,
  resolveQrewThemeGovernance,
} from "../theme-governance";

function createTestStore() {
  return new DataStore({
    loadSync: () => structuredClone(DEFAULT_DATA),
    saveSync: () => {},
    resetSync: () => structuredClone(DEFAULT_DATA),
    loadAsync: async () => structuredClone(DEFAULT_DATA),
    saveAsync: async () => {},
  });
}

function makeSnapshot(permissions: string[], officeId: string, tenantId: string): AccessSnapshotDto {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
  return {
    catalogVersion: "1",
    subject: {
      userId: SEED_IDS.user.nusrat,
      email: "nusrat@sst.example",
      name: "Nusrat",
    },
    grants: [
      {
        scope: { type: "office", tenantId, officeId },
        permissions,
      },
    ],
    entitlements: [{ tenantId, officeId, modules: ["office_config", "theme"] }],
    issuedAt: now.toISOString(),
    expiresAt,
  };
}

describe("Office Config Theme defaults", () => {
  describe("happy paths", () => {
    it("applies the office default preset and mode to that office without affecting other tenants", () => {
      const store = createTestStore();
      const sst = store.getTenantById(SEED_IDS.tenant.sst)!;
      const apex = store.getTenantById(SEED_IDS.tenant.apex)!;
      const sstOffice = store.getOfficesByTenant(sst.id)[0]!;
      const apexOffice = store.getOfficesByTenant(apex.id)[0]!;

      const adminConfig = getDefaultAdminThemeConfig();
      const sstPkg = createDefaultThemePackage(sst.id, sst.plan);
      sstPkg.includedBuiltInIds = ["qrew-office-teal", "emerald-canopy"];
      sstPkg.defaultPresetId = "qrew-office-teal";
      adminConfig.packages[sst.id] = sstPkg;

      const personalStore = getDefaultPersonalThemeStore();

      const sstGov = resolveQrewThemeGovernance({
        pathname: `/office/${sst.slug}/${sstOffice.slug}/dashboard`,
        activeTenant: sst,
        activeOfficeId: sstOffice.id,
        officeDefault: { presetId: "emerald-canopy", defaultMode: "dark" },
        adminConfig,
        personalStore,
      });

      expect(sstGov.controlledState.globalPresetId).toBe("emerald-canopy");
      expect(sstGov.controlledState.globalMode).toBe("dark");
      expect(sstGov.isOfficeDefaultApplied).toBe(true);
      expect(sstGov.hasOfficePresetOverride).toBe(true);

      // Another tenant's office is untouched
      const apexGov = resolveQrewThemeGovernance({
        pathname: `/office/${apex.slug}/${apexOffice.slug}/dashboard`,
        activeTenant: apex,
        activeOfficeId: apexOffice.id,
        officeDefault: null,
        adminConfig,
        personalStore,
      });

      expect(apexGov.controlledState.globalPresetId).toBe("qrew-office-teal");
      expect(apexGov.controlledState.globalMode).toBe("auto");
      expect(apexGov.isOfficeDefaultApplied).toBe(false);
    });

    it("lets personal overrides take precedence over the office default when allowed", () => {
      const store = createTestStore();
      const sst = store.getTenantById(SEED_IDS.tenant.sst)!;
      const sstOffice = store.getOfficesByTenant(sst.id)[0]!;
      const personalPresetId = BUILT_IN_PRESETS[1]!.id;

      const adminConfig = getDefaultAdminThemeConfig();
      const sstPkg = createDefaultThemePackage(sst.id, sst.plan);
      sstPkg.includedBuiltInIds = ["qrew-office-teal", "emerald-canopy", personalPresetId];
      sstPkg.defaultPresetId = "qrew-office-teal";
      adminConfig.packages[sst.id] = sstPkg;

      const personalStore = getDefaultPersonalThemeStore();
      personalStore.globalMode = "light";
      personalStore.byScope[sst.id] = {
        ...getDefaultPersonalThemeOverride(),
        presetId: personalPresetId,
      };

      const gov = resolveQrewThemeGovernance({
        pathname: `/office/${sst.slug}/${sstOffice.slug}/dashboard`,
        activeTenant: sst,
        activeOfficeId: sstOffice.id,
        officeDefault: { presetId: "emerald-canopy", defaultMode: "dark" },
        adminConfig,
        personalStore,
      });

      expect(gov.controlledState.globalPresetId).toBe(personalPresetId);
      expect(gov.controlledState.globalMode).toBe("light");
      expect(gov.isPersonalOverrideApplied).toBe(true);
      expect(gov.isOfficeDefaultApplied).toBe(false);
    });

    it("resolves active office ID from customer-facing routes", () => {
      const store = createTestStore();
      const sst = store.getTenantById(SEED_IDS.tenant.sst)!;
      const sstOffice = store.getOfficesByTenant(sst.id)[0]!;

      expect(
        resolveActiveOfficeIdFromRoute(
          `/office/${sst.slug}/${sstOffice.slug}/dashboard`,
          "",
          null,
          null,
          store
        )
      ).toBe(sstOffice.id);
      expect(
        resolveActiveOfficeIdFromRoute(
          `/office-admin/${sst.slug}/${sstOffice.slug}/overview`,
          "",
          null,
          null,
          store
        )
      ).toBe(sstOffice.id);
      expect(
        resolveActiveOfficeIdFromRoute(
          `/department/${SEED_IDS.department.chittagongOps}/overview`,
          "",
          null,
          null,
          store
        )
      ).toBe(sstOffice.id);
      expect(
        resolveActiveOfficeIdFromRoute(
          `/member/${SEED_IDS.user.nusrat}/overview`,
          "",
          null,
          null,
          store
        )
      ).toBe(sstOffice.id);
      expect(
        resolveActiveOfficeIdFromRoute(
          "/profile",
          `?tab=appearance&ws=office&officeId=${sstOffice.id}`,
          null,
          null,
          store
        )
      ).toBe(sstOffice.id);
    });
  });

  describe("edge cases", () => {
    it("handles a package with only one bundled preset", () => {
      const pkg = createDefaultThemePackage(SEED_IDS.tenant.sst);
      pkg.includedBuiltInIds = ["qrew-office-teal"];
      pkg.packagePresets = [];
      pkg.defaultPresetId = "qrew-office-teal";
      const bundled = getBundledPresetsForPackage(pkg);

      expect(bundled).toHaveLength(1);
      const selection = resolveEffectiveOfficeTheme({
        bundledPresets: bundled,
        packageDefaultPresetId: pkg.defaultPresetId,
        packageDefaultMode: "light",
        allowModeSwitch: true,
        officeDefault: { presetId: null, defaultMode: null },
      });
      expect(selection.effectivePresetId).toBe("qrew-office-teal");
      expect(selection.effectiveMode).toBe("light");
      expect(selection.isSelectedPresetMissing).toBe(false);
    });

    it("falls back to the package default when the office's saved preset is later removed", () => {
      const store = createTestStore();
      const sst = store.getTenantById(SEED_IDS.tenant.sst)!;
      const sstOffice = store.getOfficesByTenant(sst.id)[0]!;

      const pkg = createDefaultThemePackage(sst.id, sst.plan);
      pkg.includedBuiltInIds = ["qrew-office-teal", "emerald-canopy"];
      pkg.defaultPresetId = "emerald-canopy";
      pkg.defaultMode = "dark";
      const bundled = getBundledPresetsForPackage(pkg);

      const selection = resolveEffectiveOfficeTheme({
        bundledPresets: bundled,
        packageDefaultPresetId: pkg.defaultPresetId,
        packageDefaultMode: pkg.defaultMode,
        allowModeSwitch: true,
        officeDefault: { presetId: BUILT_IN_PRESETS[2].id, defaultMode: "light" },
      });

      expect(selection.isSelectedPresetMissing).toBe(true);
      expect(selection.effectivePresetId).toBe("emerald-canopy");
      expect(selection.effectiveMode).toBe("light");

      const adminConfig = getDefaultAdminThemeConfig();
      adminConfig.packages[sst.id] = pkg;
      const gov = resolveQrewThemeGovernance({
        pathname: `/office/${sst.slug}/${sstOffice.slug}/dashboard`,
        activeTenant: sst,
        activeOfficeId: sstOffice.id,
        officeDefault: { presetId: "removed-preset-id", defaultMode: null },
        adminConfig,
        personalStore: getDefaultPersonalThemeStore(),
      });
      expect(gov.controlledState.globalPresetId).toBe("emerald-canopy");
    });

    it("keeps /office-config excluded from office theme resolution so it stays Qrew plum", () => {
      const store = createTestStore();
      const sst = store.getTenantById(SEED_IDS.tenant.sst)!;
      const sstOffice = store.getOfficesByTenant(sst.id)[0]!;

      expect(
        resolveActiveOfficeIdFromRoute(
          `/office-config/${sst.slug}/${sstOffice.slug}/theme`,
          "",
          null,
          null,
          store
        )
      ).toBeNull();
    });

    it("ignores office color mode override when the package disables mode switching", () => {
      const pkg = createDefaultThemePackage(SEED_IDS.tenant.sst);
      pkg.includedBuiltInIds = ["qrew-office-teal"];
      pkg.defaultMode = "light";
      const bundled = getBundledPresetsForPackage(pkg);

      const selection = resolveEffectiveOfficeTheme({
        bundledPresets: bundled,
        packageDefaultPresetId: "qrew-office-teal",
        packageDefaultMode: pkg.defaultMode,
        allowModeSwitch: false,
        officeDefault: { presetId: "qrew-office-teal", defaultMode: "dark" },
      });

      expect(selection.effectiveMode).toBe("light");
      expect(selection.isModeOverridden).toBe(false);
    });
  });

  describe("error cases", () => {
    it("hides the theme page in http mode via the route policy", () => {
      expect(getRoutePolicy("office-config", "theme", false, "http")).toBeNull();
      expect(getRoutePolicy("office-config", "theme", false, "mock")).not.toBeNull();
    });

    it("denies users without office.settings.update or platform.office.manage", () => {
      const policy = getRoutePolicy("office-config", "theme", false, "mock");
      const snapshot = makeSnapshot(
        ["office.settings.read"],
        SEED_IDS.office.chittagong,
        SEED_IDS.tenant.sst
      );

      const denied = evaluateRoutePolicy(policy, snapshot, {
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.chittagong,
      });
      expect(denied.allowed).toBe(false);

      const adminSnapshot = makeSnapshot(
        ["office.settings.update"],
        SEED_IDS.office.chittagong,
        SEED_IDS.tenant.sst
      );
      const allowed = evaluateRoutePolicy(policy, adminSnapshot, {
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.chittagong,
      });
      expect(allowed.allowed).toBe(true);
    });
  });
});
