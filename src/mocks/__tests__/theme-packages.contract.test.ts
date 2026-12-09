import { describe, expect, it } from "vitest";
import { api } from "@/api";
import { ApiErrorSchema, TenantThemePackageDtoSchema } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

setupMockApi();

const SST_UUID = SEED_IDS.tenant.sst;
const APEX_UUID = SEED_IDS.tenant.apex;
const UNKNOWN_UUID = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";

describe("Theme Packages MSW contract", () => {
  describe("happy paths", () => {
    it("gets default theme package for a tenant, updates it, and resets it", async () => {
      const initial = TenantThemePackageDtoSchema.parse(
        await api.superAdmin.themePackages.get(SST_UUID)
      );
      expect(initial.tenantId).toBe(SST_UUID);
      expect(initial.includedBuiltInIds.length).toBeGreaterThan(0);

      const firstPresetId = initial.includedBuiltInIds[0];
      const updated = TenantThemePackageDtoSchema.parse(
        await api.superAdmin.themePackages.update(SST_UUID, {
          includedBuiltInIds: [firstPresetId],
          packagePresets: [],
          defaultPresetId: firstPresetId,
          defaultMode: "dark",
          useWorkspaceRules: false,
          workspaceRules: [],
          featureAccessMode: "custom",
          grantType: "permanent",
          grantExpiresAt: null,
          grantNote: "Custom enterprise rollout",
          customFeatures: {
            allowModeSwitch: true,
            allowPresetSwitch: false,
            allowSeedBuilder: false,
            allowTokenOverrides: false,
            allowWorkspaceRules: false,
          },
        })
      );
      expect(updated.defaultPresetId).toBe(firstPresetId);
      expect(updated.defaultMode).toBe("dark");
      expect(updated.effectiveFeatures.allowPresetSwitch).toBe(false);

      const reset = TenantThemePackageDtoSchema.parse(
        await api.superAdmin.themePackages.reset(SST_UUID)
      );
      expect(reset.defaultMode).toBe("auto");
      expect(reset.featureAccessMode).toBe("plan-default");
    });
  });

  describe("edge cases", () => {
    it("falls back to plan default when a temporary override is expired", async () => {
      const initial = await api.superAdmin.themePackages.get(APEX_UUID);
      const updated = await api.superAdmin.themePackages.update(APEX_UUID, {
        includedBuiltInIds: initial.includedBuiltInIds,
        packagePresets: [],
        defaultPresetId: null,
        defaultMode: "auto",
        useWorkspaceRules: false,
        workspaceRules: [],
        featureAccessMode: "custom",
        grantType: "temporary",
        grantExpiresAt: "2020-01-01",
        grantNote: "Expired promo",
        customFeatures: {
          allowModeSwitch: false,
          allowPresetSwitch: false,
          allowSeedBuilder: false,
          allowTokenOverrides: true,
          allowWorkspaceRules: true,
        },
      });
      expect(updated.overrideExpired).toBe(true);
      expect(updated.effectiveFeatures.allowModeSwitch).toBe(true);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR when defaultPresetId is not in the bundle or bundle is empty", async () => {
      const initial = await api.superAdmin.themePackages.get(SST_UUID);
      const badDefault = await rawRequest(`/super-admin/tenants/${SST_UUID}/theme-package`, {
        method: "PUT",
        body: {
          includedBuiltInIds: [initial.includedBuiltInIds[0]],
          packagePresets: [],
          defaultPresetId: "not-in-bundle",
          defaultMode: "auto",
          useWorkspaceRules: false,
          workspaceRules: [],
          featureAccessMode: "plan-default",
          grantType: "permanent",
          customFeatures: initial.customFeatures,
        },
      });
      expect(badDefault.status).toBe(422);
      expect(ApiErrorSchema.parse(badDefault.body).error.code).toBe("VALIDATION_ERROR");

      const emptyBundle = await rawRequest(`/super-admin/tenants/${SST_UUID}/theme-package`, {
        method: "PUT",
        body: {
          includedBuiltInIds: [],
          packagePresets: [],
          defaultPresetId: null,
          defaultMode: "auto",
          useWorkspaceRules: false,
          workspaceRules: [],
          featureAccessMode: "plan-default",
          grantType: "permanent",
          customFeatures: initial.customFeatures,
        },
      });
      expect(emptyBundle.status).toBe(422);
      expect(ApiErrorSchema.parse(emptyBundle.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 422 for malformed tenantId and 404 TENANT_NOT_FOUND for unknown tenant", async () => {
      const malformed = await rawRequest("/super-admin/tenants/not-a-uuid/theme-package");
      expect(malformed.status).toBe(422);
      expect(ApiErrorSchema.parse(malformed.body).error.code).toBe("VALIDATION_ERROR");

      const missing = await rawRequest(`/super-admin/tenants/${UNKNOWN_UUID}/theme-package`);
      expect(missing.status).toBe(404);
      expect(ApiErrorSchema.parse(missing.body).error.code).toBe("TENANT_NOT_FOUND");
    });
  });
});
