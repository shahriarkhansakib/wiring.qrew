import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AccessProvider } from "@/components/providers/AccessProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { AccessScope, AccessSnapshotDto, PermissionKey } from "@/contracts";
import { can as evaluateCan, type CanOptions } from "@/lib/access";
import {
  getDefaultOfficeThemeDefaultsStore,
  type OfficeThemeDefaultsStore,
} from "@/lib/office-theme";
import {
  createDefaultThemePackage,
  getDefaultAdminThemeConfig,
  type AdminThemeConfig,
  type TenantThemePackage,
} from "@/lib/theme-governance";
import type { Tenant } from "@/lib/types";
import { OfficeThemeView } from "../OfficeThemeView";

const TENANT_ID = "019a0000-0000-7000-8000-000000000001";
const OFFICE_ID = "019a0000-0000-7000-8000-000000000002";

let activeSnapshot: AccessSnapshotDto | null = null;
let activeAdminConfig: AdminThemeConfig = getDefaultAdminThemeConfig();
let activeOfficeDefaultsStore: OfficeThemeDefaultsStore = getDefaultOfficeThemeDefaultsStore();

const TEST_TENANT: Tenant = {
  id: TENANT_ID,
  slug: "sst" as Tenant["slug"],
  name: "SST",
  ownerName: "Admin",
  ownerEmail: "admin@qrew.io",
  plan: "Enterprise",
  status: "Active",
  createdAt: "2026-01-01T00:00:00.000Z",
};

vi.mock("@/components/providers/AccessProvider", () => ({
  AccessProvider: ({ children }: { children: React.ReactNode }) => children,
  useCan: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
    evaluateCan(activeSnapshot, permission, scope, undefined, options),
}));

vi.mock("@/components/providers/QrewThemeProvider", () => ({
  useQrewTheme: () => ({
    theme: { resolvedMode: "light" },
    adminConfig: activeAdminConfig,
    tenants: [TEST_TENANT],
    officeDefaultsStore: activeOfficeDefaultsStore,
    setOfficeThemeDefault: vi.fn(),
    resetOfficeThemeDefault: vi.fn(),
  }),
}));

function makeSnapshot(
  permissions: readonly PermissionKey[],
  scopeType: "office" | "platform" = "office"
): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "1.0.0",
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
    subject: {
      userId: "019a0000-0000-7000-8000-000000000009",
      email: "admin@qrew.io",
      name: "Admin",
    },
    grants: [
      {
        scope:
          scopeType === "platform"
            ? { type: "platform" }
            : { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
        permissions: [...permissions],
      },
    ],
    entitlements: [
      {
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        modules: [],
      },
    ],
  };
}

function makeAdminConfig(pkgOverrides?: Partial<TenantThemePackage>): AdminThemeConfig {
  const basePkg = createDefaultThemePackage(TENANT_ID, "Enterprise");
  return {
    ...getDefaultAdminThemeConfig(),
    packages: {
      [TENANT_ID]: {
        ...basePkg,
        ...pkgOverrides,
      },
    },
  };
}

function renderThemeView(options: {
  permissions: readonly PermissionKey[];
  scopeType?: "office" | "platform";
  pkgOverrides?: Partial<TenantThemePackage>;
  officeDefaultsStore?: OfficeThemeDefaultsStore;
}): string {
  activeSnapshot = makeSnapshot(options.permissions, options.scopeType ?? "office");
  activeAdminConfig = makeAdminConfig(options.pkgOverrides);
  activeOfficeDefaultsStore =
    options.officeDefaultsStore ?? getDefaultOfficeThemeDefaultsStore();

  return renderToStaticMarkup(
    React.createElement(
      AccessProvider,
      null,
      React.createElement(
        UiFeedbackProvider,
        null,
        React.createElement(OfficeThemeView, {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          officeName: "Chittagong",
        })
      )
    )
  );
}

describe("OfficeThemeView", () => {
  describe("happy paths", () => {
    it("renders the theme picker when office.settings.update is granted", () => {
      const html = renderThemeView({
        permissions: ["office.settings.update"],
      });

      expect(html).toContain("Theme");
      expect(html).toContain("Bundled presets");
      expect(html).toContain("Default color mode");
      expect(html).toContain("Save");
      expect(html).not.toContain("Access Denied");
    });

    it("renders the theme picker when platform.office.manage is granted without office.settings.update", () => {
      const html = renderThemeView({
        permissions: ["platform.office.manage"],
        scopeType: "platform",
      });

      expect(html).toContain("Theme");
      expect(html).toContain("Bundled presets");
      expect(html).toContain("Save");
      expect(html).not.toContain("Access Denied");
    });
  });

  describe("edge cases", () => {
    it("renders Reset to package default only when a custom office default is saved", () => {
      const defaultHtml = renderThemeView({
        permissions: ["office.settings.update"],
      });
      expect(defaultHtml).not.toContain("Reset to package default");

      const customHtml = renderThemeView({
        permissions: ["office.settings.update"],
        officeDefaultsStore: {
          version: 1,
          byOfficeId: {
            [OFFICE_ID]: {
              presetId: "qrew-ocean",
              defaultMode: "dark",
            },
          },
        },
      });
      expect(customHtml).toContain("Reset to package default");
    });

    it("shows single-preset info notice when only one preset is bundled", () => {
      const defaultPkg = createDefaultThemePackage(TENANT_ID, "Enterprise");
      const firstPresetId = defaultPkg.includedBuiltInIds[0]!;

      const html = renderThemeView({
        permissions: ["office.settings.update"],
        pkgOverrides: {
          includedBuiltInIds: [firstPresetId],
          packagePresets: [],
          defaultPresetId: firstPresetId,
        },
      });

      expect(html).toContain("Only one preset is bundled");
    });
  });

  describe("error cases", () => {
    it("renders AccessDenied and no Save or Reset button when neither permission is granted", () => {
      const html = renderThemeView({
        permissions: ["office.settings.read"],
        officeDefaultsStore: {
          version: 1,
          byOfficeId: {
            [OFFICE_ID]: {
              presetId: "qrew-ocean",
              defaultMode: "dark",
            },
          },
        },
      });

      expect(html).toContain('data-testid="access-denied"');
      expect(html).toContain("403 · Access Denied");
      expect(html).not.toContain("Bundled presets");
      expect(html).not.toContain("Save");
      expect(html).not.toContain("Reset to package default");
    });
  });
});
