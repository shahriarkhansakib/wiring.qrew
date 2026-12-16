import React from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createQueryClient, queryKeys } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { PlatformTenantListItemDto, TenantThemePackageDto } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { SuperAdminThemeSettingsView } from "../SuperAdminThemeSettingsView";

vi.mock("@/components/theme/ThemeCustomizer", () => ({
  ThemeCustomizer: () => React.createElement("div", { "data-testid": "theme-customizer" }),
}));

const SAMPLE_TENANT: PlatformTenantListItemDto = {
  id: SEED_IDS.tenant.sst,
  name: "SST Logistics",
  slug: "sst",
  status: "active",
  memberCount: 4,
  officeCount: 2,
  createdAt: "2026-01-01T00:00:00.000Z",
  ownerName: "Rafiqul Islam",
  planKey: "Enterprise",
  lifecycleStatus: "active",
};

const SAMPLE_PACKAGE: TenantThemePackageDto = {
  tenantId: SEED_IDS.tenant.sst,
  includedBuiltInIds: ["qrew-platform-blue"],
  packagePresets: [],
  defaultPresetId: "qrew-platform-blue",
  defaultMode: "auto",
  useWorkspaceRules: false,
  workspaceRules: [],
  featureAccessMode: "custom",
  grantType: "temporary",
  grantExpiresAt: "2020-01-01",
  grantNote: "Expired promo",
  customFeatures: {
    allowModeSwitch: true,
    allowPresetSwitch: true,
    allowSeedBuilder: false,
    allowTokenOverrides: false,
    allowWorkspaceRules: false,
  },
  effectiveFeatures: {
    allowModeSwitch: true,
    allowPresetSwitch: true,
    allowSeedBuilder: true,
    allowTokenOverrides: true,
    allowWorkspaceRules: true,
  },
  overrideExpired: true,
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function renderWithQueryData(
  tenants?: PlatformTenantListItemDto[],
  pkg?: TenantThemePackageDto
): string {
  const client = createQueryClient();
  if (tenants !== undefined) {
    client.setQueryData(queryKeys.platform.tenants.list(), {
      items: tenants,
      meta: {
        page: 1,
        pageSize: 100,
        totalItems: tenants.length,
        totalPages: Math.ceil(tenants.length / 100),
      },
    });
  }
  if (pkg !== undefined) {
    client.setQueryData(queryKeys.superAdmin.themePackages.detail(pkg.tenantId), pkg);
  }
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        UiFeedbackProvider,
        null,
        React.createElement(SuperAdminThemeSettingsView)
      )
    )
  );
}

describe("SuperAdminThemeSettingsView", () => {
  describe("happy paths", () => {
    it("renders tenant package controls, bundled presets, and feature permissions", () => {
      const html = renderWithQueryData([SAMPLE_TENANT], {
        ...SAMPLE_PACKAGE,
        overrideExpired: false,
        grantType: "permanent",
      });
      expect(html).toContain("Theme Settings");
      expect(html).toContain("Target Tenant &amp; Defaults");
      expect(html).toContain("Bundled Built-in Presets");
      expect(html).toContain("Profile Appearance Permissions");
      expect(html).toContain("SST Logistics");
    });
  });

  describe("edge cases", () => {
    it("renders empty state when no tenants exist and expired warning when override expired", () => {
      const emptyHtml = renderWithQueryData([]);
      expect(emptyHtml).toContain("No customer tenants found");

      const expiredHtml = renderWithQueryData([SAMPLE_TENANT], SAMPLE_PACKAGE);
      expect(expiredHtml).toContain("Temporary override expired");
    });
  });

  describe("error cases", () => {
    it("renders loading skeleton cleanly when query data has not arrived yet", () => {
      expect(() => renderWithQueryData()).not.toThrow();
    });
  });
});
