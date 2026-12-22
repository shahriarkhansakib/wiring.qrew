import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApiError, officeKeys } from "@/api";
import { AccessProvider } from "@/components/providers/AccessProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import { checkRouteGuardAccess, RouteGuard } from "@/components/shell/RouteGuard";
import { WorkspaceSwitcherPills } from "@/components/shell/WorkspaceSwitcherPills";
import { filterSidebarItems } from "@/components/shell/sidebar-authz";
import { AccessDenied } from "@/components/ui";
import {
  ACTIVE_OFFICE_MODULE_KEYS,
  RESERVED_OFFICE_MODULE_KEYS,
  type AccessScope,
  type AccessSnapshotDto,
  type OfficeModuleKey,
  type OfficeModulesDto,
  type PermissionKey,
} from "@/contracts";
import { can as evaluateCan, type CanOptions } from "@/lib/access";
import { getRoutePolicy } from "@/lib/route-policies";
import { SEED_IDS } from "@/lib/seed-ids";
import { buildTerms } from "@/lib/terms";
import { OfficeModulesView } from "../OfficeModulesView";
import {
  formatModuleEnabledMeta,
  getEnabledDependents,
  getMissingDependencies,
  getModulesPageDescription,
  getOfficeModuleCatalog,
  getReservedModuleCatalog,
  groupModulesByGrant,
} from "../office-modules-helpers";

const TENANT_ID = "019a0000-0000-7000-8000-000000000001";
const OFFICE_ID = "019a0000-0000-7000-8000-000000000002";

let activeSnapshot: AccessSnapshotDto | null = null;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/office-config/sst/chittagong-port-hub/modules",
}));

vi.mock("@/components/providers/AccessProvider", () => ({
  AccessProvider: ({ children }: { children: React.ReactNode }) => children,
  useAccess: () => ({
    snapshot: activeSnapshot,
    isLoading: false,
    isError: false,
    error: null,
    can: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
      evaluateCan(activeSnapshot, permission, scope, undefined, options),
    canAny: () => false,
    refetch: vi.fn(),
    signInTenantSlug: undefined,
  }),
  useCan: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
    evaluateCan(activeSnapshot, permission, scope, undefined, options),
  Can: ({
    permission,
    scope,
    children,
    fallback = null,
  }: {
    permission: PermissionKey;
    scope: AccessScope;
    children?: React.ReactNode;
    fallback?: React.ReactNode;
  }) =>
    evaluateCan(activeSnapshot, permission, scope).allowed ? children : fallback,
}));

function makeSnapshot(
  permissions: readonly PermissionKey[],
  modules: readonly string[] = [...ACTIVE_OFFICE_MODULE_KEYS]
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
        scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
        permissions: [...permissions],
      },
    ],
    entitlements: [
      {
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        modules: [...modules],
      },
    ],
  };
}

const ENABLED_AT = "2026-03-01T10:00:00.000Z";

/** The tenant-side response: every active key, with plan grant and enabled state. */
function makeModulesDto(
  options: {
    granted?: readonly OfficeModuleKey[];
    enabled?: readonly OfficeModuleKey[];
    allowModuleToggle?: boolean;
  } = {}
): OfficeModulesDto {
  const granted = new Set(options.granted ?? ACTIVE_OFFICE_MODULE_KEYS);
  const enabled = new Set(options.enabled ?? []);
  return {
    allowModuleToggle: options.allowModuleToggle ?? true,
    officeAdminRoleManagement: false,
    modules: ACTIVE_OFFICE_MODULE_KEYS.map((moduleKey) => ({
      moduleKey,
      granted: granted.has(moduleKey),
      enabled: enabled.has(moduleKey),
      enabledAt: enabled.has(moduleKey) ? ENABLED_AT : null,
      enabledBy: null,
    })),
  };
}

async function renderModulesView(
  permissions: readonly PermissionKey[],
  seedModules?: OfficeModulesDto,
  queryError?: ApiError
): Promise<string> {
  activeSnapshot = makeSnapshot(permissions);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false, staleTime: Infinity } },
  });
  if (seedModules) {
    qc.setQueryData(officeKeys.modules.all(TENANT_ID, OFFICE_ID), seedModules);
  }
  if (queryError) {
    await qc
      .fetchQuery({
        queryKey: officeKeys.modules.all(TENANT_ID, OFFICE_ID),
        queryFn: () => Promise.reject(queryError),
      })
      .catch(() => {});
  }

  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(
        AccessProvider,
        null,
        React.createElement(
          UiFeedbackProvider,
          null,
          React.createElement(OfficeModulesView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
        )
      )
    )
  );
}

describe("OfficeModulesView & atomic module route gating", () => {
  describe("happy paths", () => {
    it("renders all 19 atomic modules with dependency hints and audit metadata", async () => {
      const seeded = makeModulesDto({ enabled: ["products", "orders"] });
      const products = seeded.modules.find((m) => m.moduleKey === "products")!;
      products.enabledBy = "019a0000-0000-7000-8000-000000000010";

      const html = await renderModulesView(
        ["office.module.read", "office.module.enable", "office.module.disable"],
        seeded
      );

      expect(html).toContain("Office Modules");
      expect(html).toContain("Products");
      expect(html).toContain("Orders");
      expect(html).toContain("Requires Products, Inventory, Clients.");
      expect(html).toContain("Enabled");
      expect(html).toContain(formatModuleEnabledMeta(products));
      expect(html).not.toContain("019a0000-0000-7000-8000-000000000010");
      expect(formatModuleEnabledMeta({ enabledAt: "" })).toBe("Enabled");
      expect(formatModuleEnabledMeta({ enabledAt: null })).toBe("Enabled");
      expect(html).toContain('aria-checked="true"');
      expect(html).not.toContain("Read-only access");
      expect(html).not.toContain("Not in your plan");
      expect(html).not.toContain("Your Qrew plan manages these modules");
      expect(html).toContain("Turn subscribed modules on or off");
    });

    it("lists granted modules first and groups the rest as Not in your plan without a switch", async () => {
      const html = await renderModulesView(
        ["office.module.read", "office.module.enable", "office.module.disable"],
        makeModulesDto({ granted: ["products", "clients"], enabled: ["products"] })
      );

      const plan = html.indexOf("Not in your plan");
      expect(plan).toBeGreaterThan(html.indexOf('data-testid="office-module-row-products"'));
      expect(plan).toBeGreaterThan(html.indexOf('data-testid="office-module-row-customers"'));
      // Two granted rows have a switch; the thirteen others do not.
      expect(html.match(/role="switch"/g)).toHaveLength(2);
      const notGrantedRow = html.slice(html.indexOf('data-testid="office-module-row-orders"'));
      expect(notGrantedRow).toContain("Not in your plan");
      expect(html).not.toContain("Disabled — Orders");
    });

    it("keeps the switch working for a granted module when the tenant may toggle", async () => {
      const html = await renderModulesView(
        ["office.module.read", "office.module.enable", "office.module.disable"],
        makeModulesDto({ granted: ["products"], enabled: [] })
      );
      const row = html.slice(
        html.indexOf('data-testid="office-module-row-products"'),
        html.indexOf("Not in your plan")
      );
      expect(row).toContain('role="switch"');
      expect(row).not.toContain("disabled=");
    });

    it("gates each sidebar item and route on its own atomic module key", () => {
      const navItems = [
        {
          label: "Products",
          href: "/office/sst/chittagong/products",
          icon: "layers" as const,
          active: false,
          policy: getRoutePolicy("office", "products"),
        },
        {
          label: "Orders",
          href: "/office/sst/chittagong/orders",
          icon: "invoice" as const,
          active: false,
          policy: getRoutePolicy("office", "orders"),
        },
        {
          label: "Staffs",
          href: "/office/sst/chittagong/staffs",
          icon: "users" as const,
          active: false,
          policy: getRoutePolicy("office", "staffs"),
        },
      ];

      const partialSnap = makeSnapshot(
        ["office.commerce.product.read", "office.commerce.order.read", "office.member.read"],
        ["products"]
      );
      const visibleWhenProductsOnly = filterSidebarItems(
        navItems,
        partialSnap,
        {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          userId: "019a0000-0000-7000-8000-000000000009",
          deptId: "",
        },
        "ecommerce"
      );
      expect(visibleWhenProductsOnly.map((i) => i.label)).toEqual(["Products", "Staffs"]);

      const guardResult = checkRouteGuardAccess(partialSnap, "office", "orders", {
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
      });
      expect(guardResult).toEqual({ allowed: false, reason: "not-entitled" });

      const deniedHtml = renderToStaticMarkup(
        React.createElement(AccessDenied, { reason: "not-entitled" })
      );
      expect(deniedHtml).toContain("This feature is not enabled for this office");
    });
  });

  describe("edge cases", () => {
    it("renders read-only mode when user has office.module.read without enable/disable", async () => {
      const html = await renderModulesView(
        ["office.module.read"],
        makeModulesDto({ enabled: ["products"] })
      );

      expect(html).toContain("Read-only access");
      expect(html).toContain("Products");
      expect(html).toContain("disabled");
    });

    it("computes missing dependencies and active dependents for the 16-module catalog", async () => {
      const catalog = getOfficeModuleCatalog(buildTerms());
      expect(catalog).toHaveLength(ACTIVE_OFFICE_MODULE_KEYS.length);

      expect(getMissingDependencies("orders", new Set(["products"]))).toEqual([
        "inventory",
        "clients",
      ]);
      expect(getEnabledDependents("products", new Set(["products", "inventory", "suppliers"]))).toEqual([
        "inventory",
        "suppliers",
      ]);
      expect(
        getEnabledDependents(
          "office_config",
          new Set(["office_config", "roles", "custom_fields", "theme", "invoice_templates", "dashboard_config"])
        )
      ).toEqual(["roles", "custom_fields", "theme", "invoice_templates", "dashboard_config"]);

      const html = await renderModulesView(
        ["office.module.read", "office.module.enable", "office.module.disable"],
        makeModulesDto()
      );
      expect(html).toContain("Disabled");
      expect(html).toContain('aria-checked="false"');
    });

    it("refuses the Modules page with AccessDenied when allowModuleToggle is false", async () => {
      const html = await renderModulesView(
        ["office.module.read", "office.module.enable", "office.module.disable"],
        makeModulesDto({ enabled: ["office_config", "products"], allowModuleToggle: false })
      );

      expect(html).toContain('data-testid="access-denied"');
      expect(html).toContain('data-reason="not-entitled"');
      expect(html).not.toContain('role="switch"');
    });

    it("hides Office Config in WorkspaceSwitcherPills without office_config", () => {
      activeSnapshot = {
        ...makeSnapshot(["office.settings.update"], ["office_config"]),
        entitlements: [
          {
            tenantId: SEED_IDS.tenant.sst,
            officeId: SEED_IDS.office.chittagong,
            modules: ["office_config"],
          },
        ],
        grants: [
          {
            scope: { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong },
            permissions: ["office.settings.update"],
          },
        ],
      };
      const switcherWithConfig = renderToStaticMarkup(React.createElement(WorkspaceSwitcherPills));
      expect(switcherWithConfig).toContain("/office-config/");

      activeSnapshot = {
        ...activeSnapshot,
        entitlements: [
          {
            tenantId: SEED_IDS.tenant.sst,
            officeId: SEED_IDS.office.chittagong,
            modules: ["products"],
          },
        ],
      };
      const switcherWithoutConfig = renderToStaticMarkup(React.createElement(WorkspaceSwitcherPills));
      expect(switcherWithoutConfig).not.toContain("/office-config/");
    });

    it("shows an empty plan state when no module is granted", async () => {
      const html = await renderModulesView(
        ["office.module.read"],
        makeModulesDto({ granted: [] })
      );
      expect(html).toContain("No modules in your plan yet");
      expect(html.match(/Not in your plan/g)?.length).toBeGreaterThanOrEqual(
        ACTIVE_OFFICE_MODULE_KEYS.length
      );
      expect(html).not.toContain('role="switch"');
    });

    it("groups the catalog by plan grant in catalog order", () => {
      const catalog = getOfficeModuleCatalog(buildTerms());
      const groups = groupModulesByGrant(
        catalog,
        makeModulesDto({ granted: ["orders", "products"] }).modules
      );
      expect(groups.granted.map((e) => e.moduleKey)).toEqual(["products", "orders"]);
      expect(groups.notGranted).toHaveLength(ACTIVE_OFFICE_MODULE_KEYS.length - 2);
      // A module the API omits counts as not granted.
      expect(groupModulesByGrant(catalog, []).granted).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("shows Access denied when user lacks office.module.read", async () => {
      const html = await renderModulesView([]);
      expect(html).toContain("Access denied");
      expect(html).not.toContain("Available Modules");
    });

    it("shows Retry error alert when modules query fails", async () => {
      const html = await renderModulesView(
        ["office.module.read"],
        undefined,
        new ApiError({ status: 500, code: "INTERNAL_ERROR", message: "Server unavailable" })
      );
      expect(html).toContain("Unable to load modules");
      expect(html).toContain("Server unavailable");
      expect(html).toContain("Retry");
    });

    it("never shows the plan message when the modules failed to load", async () => {
      const html = await renderModulesView(
        ["office.module.read"],
        undefined,
        new ApiError({ status: 500, code: "INTERNAL_ERROR", message: "Server unavailable" })
      );
      expect(html).not.toContain("Your Qrew plan manages these modules");
      expect(html).not.toContain("Not in your plan");
    });

    it("words the subtitle for a plan-managed office without the toggle sentence", () => {
      const text = getModulesPageDescription(buildTerms(), false);
      expect(text).not.toContain("Turn subscribed modules on or off");
      expect(getModulesPageDescription(buildTerms(), true)).toContain(
        "Turn subscribed modules on or off"
      );
    });

    it("refuses direct office-config URLs in RouteGuard without office_config or when allowModuleToggle is false", () => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
      });

      const RouteGuardEl = RouteGuard as React.ComponentType<
        Omit<React.ComponentProps<typeof RouteGuard>, "children">
      >;

      activeSnapshot = makeSnapshot(["office.settings.update", "office.module.read"], []);
      const overviewDeniedHtml = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(
            RouteGuardEl,
            {
              workspace: "office-config",
              view: "overview",
              tenantId: TENANT_ID,
              officeId: OFFICE_ID,
            },
            React.createElement("div", null, "Overview content")
          )
        )
      );
      expect(overviewDeniedHtml).toContain('data-testid="access-denied"');
      expect(overviewDeniedHtml).toContain('data-reason="not-entitled"');
      expect(overviewDeniedHtml).not.toContain("Overview content");

      activeSnapshot = makeSnapshot(["office.module.read"], ["office_config"]);
      qc.setQueryData(
        officeKeys.modules.all(TENANT_ID, OFFICE_ID),
        makeModulesDto({ enabled: ["office_config"], allowModuleToggle: false })
      );
      const modulesDeniedHtml = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(
            RouteGuardEl,
            {
              workspace: "office-config",
              view: "modules",
              tenantId: TENANT_ID,
              officeId: OFFICE_ID,
            },
            React.createElement("div", null, "Modules content")
          )
        )
      );
      expect(modulesDeniedHtml).toContain('data-testid="access-denied"');
      expect(modulesDeniedHtml).toContain('data-reason="not-entitled"');
      expect(modulesDeniedHtml).not.toContain("Modules content");

      qc.setQueryData(
        officeKeys.modules.all(TENANT_ID, OFFICE_ID),
        makeModulesDto({ enabled: ["office_config"], allowModuleToggle: true })
      );
      const modulesAllowedHtml = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(
            RouteGuardEl,
            {
              workspace: "office-config",
              view: "modules",
              tenantId: TENANT_ID,
              officeId: OFFICE_ID,
            },
            React.createElement("div", null, "Modules content")
          )
        )
      );
      expect(modulesAllowedHtml).toContain("Modules content");
    });

    it("renders reserved modules under Coming later with no switches", () => {
      activeSnapshot = makeSnapshot(["office.module.read"]);
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      qc.setQueryData(
        officeKeys.modules.all(TENANT_ID, OFFICE_ID),
        makeModulesDto({ enabled: ["office_config"], allowModuleToggle: true })
      );

      const html = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(
            AccessProvider,
            null,
            React.createElement(
              UiFeedbackProvider,
              null,
              React.createElement(OfficeModulesView, {
                tenantId: TENANT_ID,
                officeId: OFFICE_ID,
              })
            )
          )
        )
      );

      expect(html).toContain("Coming later");
      const reserved = getReservedModuleCatalog(buildTerms());
      expect(reserved.map((r) => r.moduleKey)).toEqual([...RESERVED_OFFICE_MODULE_KEYS]);
      for (const entry of reserved) {
        expect(html).toContain(`data-testid="office-module-reserved-${entry.moduleKey}"`);
      }
    });
  });
});
