import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createQueryClient, queryKeys } from "@/api";
import { AccessProvider } from "@/components/providers/AccessProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type {
  AccessScope,
  AccessSnapshotDto,
  OfficeModuleKey,
  PaginatedPlatformTenantOfficesResponse,
  PaginatedPlatformTenantsResponse,
  PermissionKey,
  PlatformOfficeModulesDto,
  PlatformTenantModulesDto,
} from "@/contracts";
import { can as evaluateCan, type CanOptions } from "@/lib/access";
import { SEED_IDS } from "@/lib/seed-ids";
import { buildTerms } from "@/lib/terms";
import { PlatformOfficeConfigView } from "../PlatformOfficeConfigView";
import { PlatformOfficeModuleConfigView } from "../PlatformOfficeModuleConfigView";
import { PlatformTenantConfigView } from "../PlatformTenantConfigView";
import {
  collectTransitiveDependents,
  collectTransitiveMissingDependencies,
  formatPlatformModuleApiError,
  getPlatformModuleCatalog,
} from "../platform-module-catalog";
import {
  diffTenantLabelsAndTerms,
  toStructureTermsPayload,
  validateStructureTermsDraft,
} from "../platform-tenant-labels-helpers";

let activeSnapshot: AccessSnapshotDto | null = null;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/platform/tenants/sst/config",
}));

vi.mock("@/components/providers/AccessProvider", () => ({
  AccessProvider: ({ children }: { children: React.ReactNode }) => children,
  useCan: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
    evaluateCan(activeSnapshot, permission, scope, undefined, options),
}));

const TENANT_ID = SEED_IDS.tenant.sst;
const OFFICE_ID = SEED_IDS.office.chittagong;

const SAMPLE_TENANTS: PaginatedPlatformTenantsResponse = {
  items: [
    {
      id: TENANT_ID,
      name: "SST Logistics",
      slug: "sst",
      status: "active",
      memberCount: 4,
      officeCount: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      ownerName: "Rafiqul Islam",
      planKey: "enterprise",
      lifecycleStatus: "active",
    },
  ],
  meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
};

const SAMPLE_OFFICES: PaginatedPlatformTenantOfficesResponse = {
  items: [
    {
      id: OFFICE_ID,
      tenantId: TENANT_ID,
      name: "Chittagong Port Hub",
      slug: "chittagong-port-hub",
      status: "active",
      createdAt: "2026-01-02T00:00:00.000Z",
      location: "Chittagong",
      staffCount: 4,
      lifecycleStatus: "active",
    },
  ],
  meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
};

function makePlatformSnapshot(permissions: readonly PermissionKey[]): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "3.0.0",
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
    subject: {
      userId: SEED_IDS.user.sakib,
      email: "admin@qrew.io",
      name: "Platform Admin",
    },
    grants: [{ scope: { type: "platform" }, permissions: [...permissions] }],
    entitlements: [],
  };
}

function renderView(
  element: React.ReactElement,
  permissions: readonly PermissionKey[],
  seedFn?: (client: QueryClient) => void
): string {
  activeSnapshot = makePlatformSnapshot(permissions);
  const client = createQueryClient();
  client.setQueryData(queryKeys.platform.tenants.list(), SAMPLE_TENANTS);
  client.setQueryData(queryKeys.platform.tenants.offices(TENANT_ID), SAMPLE_OFFICES);
  seedFn?.(client);

  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        AccessProvider,
        null,
        React.createElement(UiFeedbackProvider, null, element)
      )
    )
  );
}

describe("PlatformTenantConfigView & PlatformOfficeConfigView", () => {
  describe("happy paths", () => {
    it("renders Tenant Config with granted modules, toggle switch, and dependency hints", () => {
      const tenantModules: PlatformTenantModulesDto = {
        tenantId: TENANT_ID,
        allowModuleToggle: true,
        granted: ["products", "inventory", "clients"],
      };

      const html = renderView(
        React.createElement(PlatformTenantConfigView, { tenantSlug: "sst" }),
        ["platform.tenant.module.read", "platform.tenant.module.update"],
        (qc) => qc.setQueryData(queryKeys.platform.tenants.modules(TENANT_ID), tenantModules)
      );

      expect(html).toContain("SST Logistics");
      expect(html).toContain("Allow tenant to toggle modules");
      expect(html).toContain("3 of 19 modules granted");
      expect(html).toContain('data-testid="platform-tenant-module-office_config"');
      expect(html).toContain("Admin page");
      expect(html).toContain(
        "Required by: Roles &amp; Permissions, Custom Fields, Theme, Invoice Templates, Dashboard Config"
      );
      expect(html).toContain("Requires: Products, Inventory, Clients");
      expect(html).toContain('href="/platform/tenants"');
    });

    it("renders Office Config limited to tenant-granted modules with Granted and Enabled status", () => {
      const officeModules: PlatformOfficeModulesDto = {
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        tenantGranted: ["products", "inventory", "clients", "office_config"],
        granted: ["products", "inventory", "office_config"],
        enabled: ["products", "inventory", "office_config"],
      };

      const html = renderView(
        React.createElement(PlatformOfficeConfigView, {
          tenantSlug: "sst",
          officeSlug: "chittagong-port-hub",
        }),
        ["platform.office.module.read", "platform.office.module.update"],
        (qc) =>
          qc.setQueryData(
            queryKeys.platform.tenants.officeModules(TENANT_ID, OFFICE_ID),
            officeModules
          )
      );

      expect(html).toContain("Chittagong Port Hub");
      expect(html).toContain("3 of 4 tenant-granted modules assigned");
      expect(html).toContain("Products");
      expect(html).toContain("Inventory");
      expect(html).toContain("Clients");
      expect(html).toContain('data-testid="platform-office-module-office_config"');
      expect(html).toContain("Admin page");
      expect(html).toContain(
        "Required by: Roles &amp; Permissions, Custom Fields, Theme, Invoice Templates, Dashboard Config"
      );
      expect(html).not.toContain('data-testid="platform-office-module-channels"');
      expect(html).toContain('href="/platform/tenants/sst/config"');
    });

    it("computes transitive dependencies and dependents accurately", () => {
      expect(collectTransitiveMissingDependencies("orders", new Set())).toEqual([
        "products",
        "inventory",
        "clients",
      ]);
      expect(
        collectTransitiveDependents("products", new Set(["products", "inventory", "orders"]))
      ).toEqual(["inventory", "orders"]);
    });
  });

  describe("edge cases", () => {
    it("shows empty-grants banner on Tenant Config when a tenant has no modules granted", () => {
      const html = renderView(
        React.createElement(PlatformTenantConfigView, { tenantSlug: "sst" }),
        ["platform.tenant.module.read"],
        (qc) =>
          qc.setQueryData(queryKeys.platform.tenants.modules(TENANT_ID), {
            tenantId: TENANT_ID,
            allowModuleToggle: false,
            granted: [],
          })
      );

      expect(html).toContain("No modules granted yet");
      expect(html).toContain("Read-only access");
      expect(html).toContain("0 of 19 modules granted");
    });

    it("shows Tenant Config link on Office Config when the tenant has zero granted modules", () => {
      const html = renderView(
        React.createElement(PlatformOfficeConfigView, {
          tenantSlug: "sst",
          officeSlug: "chittagong-port-hub",
        }),
        ["platform.office.module.read"],
        (qc) =>
          qc.setQueryData(queryKeys.platform.tenants.officeModules(TENANT_ID, OFFICE_ID), {
            tenantId: TENANT_ID,
            officeId: OFFICE_ID,
            tenantGranted: [],
            granted: [],
            enabled: [],
          })
      );

      expect(html).toContain("No modules granted to SST Logistics");
      expect(html).toContain("Open Tenant Config");
    });
  });

  describe("error cases", () => {
    it("renders Access denied on both pages when the caller lacks read permission", () => {
      const tenantHtml = renderView(
        React.createElement(PlatformTenantConfigView, { tenantSlug: "sst" }),
        []
      );
      const officeHtml = renderView(
        React.createElement(PlatformOfficeConfigView, {
          tenantSlug: "sst",
          officeSlug: "chittagong-port-hub",
        }),
        []
      );

      expect(tenantHtml).toContain("Access denied");
      expect(officeHtml).toContain("Access denied");
    });

    it("lists wallets, expenses and finances in the module catalog with their dependencies", () => {
      const deps = new Map(
        getPlatformModuleCatalog(buildTerms()).map((item) => [item.moduleKey, item.dependsOn])
      );
      expect(deps.get("wallets")).toEqual([]);
      expect(deps.get("expenses")).toEqual(["wallets"]);
      expect(deps.get("finances")).toEqual(["clients"]);
    });

    it("formats 409 missingDependencies and dependents errors into readable messages", () => {
      const catalog = getPlatformModuleCatalog(buildTerms());
      const nameByKey = new Map<OfficeModuleKey, string>(
        catalog.map((item) => [item.moduleKey, item.name])
      );

      const missingErr = new ApiError({
        status: 409,
        code: "MODULE_DEPENDENCY_MISSING",
        message: "Missing dependencies",
        details: [
          { field: "missingDependencies", message: "products" },
          { field: "missingDependencies", message: "inventory" },
        ],
      });
      expect(formatPlatformModuleApiError(missingErr, nameByKey, "Fallback")).toBe(
        "Missing required dependencies: Products, Inventory."
      );

      const dependentsErr = new ApiError({
        status: 409,
        code: "MODULE_HAS_DEPENDENTS",
        message: "Has dependents",
        details: [
          { field: "dependents", message: "roles" },
          { field: "dependents", message: "custom_fields" },
        ],
      });
      expect(formatPlatformModuleApiError(dependentsErr, nameByKey, "Fallback")).toBe(
        "Still required by enabled modules: Roles & Permissions, Custom Fields."
      );

      const officeConfigMissingErr = new ApiError({
        status: 409,
        code: "MODULE_DEPENDENCY_MISSING",
        message: "Missing dependencies",
        details: [{ field: "missingDependencies", message: "office_config" }],
      });
      expect(formatPlatformModuleApiError(officeConfigMissingErr, nameByKey, "Fallback")).toBe(
        "Missing required dependencies: Office Config."
      );
    });

    it("renders Tenant Labels, Plan & Quota panel, and Office Config module links regardless of office_config", () => {
      const perms: PermissionKey[] = [
        "platform.tenant.module.read",
        "platform.tenant.module.update",
        "platform.office.module.read",
        "platform.office.module.update",
      ];

      const tenantHtml = renderView(
        React.createElement(PlatformTenantConfigView, { tenantSlug: "sst" }),
        perms,
        (qc) => {
          qc.setQueryData(queryKeys.platform.tenants.modules(TENANT_ID), {
            tenantId: TENANT_ID,
            allowModuleToggle: true,
            granted: ["orders", "clients"],
          } satisfies PlatformTenantModulesDto);
          qc.setQueryData(queryKeys.platform.tenants.labels(TENANT_ID), {
            tenantId: TENANT_ID,
            labels: { clients: { nav: "Partners", singular: "Partner", plural: "Partners" } },
            terms: { office: { singular: "Branch", plural: "Branches" } },
            version: 0,
            updatedAt: null,
            updatedBy: null,
          });
        }
      );
      expect(tenantHtml).toContain("Plan &amp; Quota");
      expect(tenantHtml).toContain("Tenant Labels &amp; Structure Words");
      expect(tenantHtml).toContain("Structure Words");
      expect(tenantHtml).toContain("Branch");
      expect(tenantHtml).toContain("Save Labels");

      expect(
        validateStructureTermsDraft({
          tenant: { singular: "", plural: "" },
          office: { singular: "Branch", plural: "" },
          member: { singular: "", plural: "" },
        })
      ).toEqual({
        "terms.office.plural": "Enter both singular and plural, or clear both to use defaults",
      });

      expect(
        toStructureTermsPayload({
          tenant: { singular: "", plural: "" },
          office: { singular: " Branch ", plural: " Branches " },
          member: { singular: "", plural: "" },
        })
      ).toEqual({
        office: { singular: "Branch", plural: "Branches" },
      });

      expect(
        diffTenantLabelsAndTerms(
          {
            tenantId: TENANT_ID,
            labels: {},
            terms: {},
            version: 0,
            updatedAt: null,
            updatedBy: null,
          },
          {
            tenantId: TENANT_ID,
            labels: {},
            terms: { office: { singular: "Branch", plural: "Branches" } },
            version: 1,
            updatedAt: null,
            updatedBy: null,
          }
        )
      ).toEqual(["Office (Branch/Branches)"]);

      const officeHtml = renderView(
        React.createElement(PlatformOfficeConfigView, {
          tenantSlug: "sst",
          officeSlug: "chittagong-port-hub",
        }),
        perms,
        (qc) => {
          qc.setQueryData(queryKeys.platform.tenants.officeModules(TENANT_ID, OFFICE_ID), {
            tenantId: TENANT_ID,
            officeId: OFFICE_ID,
            tenantGranted: ["orders", "clients"],
            granted: ["orders"],
            enabled: ["orders"],
          } satisfies PlatformOfficeModulesDto);
        }
      );
      expect(officeHtml).toContain(
        "/platform/tenants/sst/offices/chittagong-port-hub/config/orders"
      );

      const modulePageHtml = renderView(
        React.createElement(PlatformOfficeModuleConfigView, {
          tenantSlug: "sst",
          officeSlug: "chittagong-port-hub",
          moduleKey: "orders",
        }),
        perms,
        (qc) => {
          qc.setQueryData(
            queryKeys.platform.tenants.officeModuleConfig(TENANT_ID, OFFICE_ID, "orders"),
            {
              tenantId: TENANT_ID,
              officeId: OFFICE_ID,
              moduleKey: "orders",
              config: { numbering: { prefix: "ORD-" }, defaultDeliveryFeeMinor: 5000 },
              version: 0,
              updatedAt: null,
              updatedBy: null,
            }
          );
        }
      );
      expect(modulePageHtml).toContain("Orders Configuration");
    });
  });
});
