import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApiError, officeKeys } from "@/api";
import { AccessProvider } from "@/components/providers/AccessProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import { checkRouteGuardAccess } from "@/components/shell/RouteGuard";
import { filterSidebarItems } from "@/components/shell/sidebar-authz";
import { AccessDenied } from "@/components/ui";
import type {
  AccessScope,
  AccessSnapshotDto,
  OfficeModuleDto,
  PermissionKey,
} from "@/contracts";
import { can as evaluateCan, type CanOptions } from "@/lib/access";
import { getRoutePolicy } from "@/lib/route-policies";
import { OfficeModulesView } from "../OfficeModulesView";
import { formatModuleEnabledMeta, getOfficeModuleCatalog } from "../office-modules-helpers";
import { buildTerms } from "@/lib/terms";

const TENANT_ID = "019a0000-0000-7000-8000-000000000001";
const OFFICE_ID = "019a0000-0000-7000-8000-000000000002";

let activeSnapshot: AccessSnapshotDto | null = null;

vi.mock("@/components/providers/AccessProvider", () => ({
  AccessProvider: ({ children }: { children: React.ReactNode }) => children,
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
  modules: readonly "commerce"[] = ["commerce"]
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
        scope: { type: "tenant", tenantId: TENANT_ID },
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

async function renderModulesView(
  permissions: readonly PermissionKey[],
  seedModules?: readonly OfficeModuleDto[],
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

describe("OfficeModulesView & module route gating", () => {
  describe("happy paths", () => {
    it("renders enabled commerce module row with switch and audit metadata", async () => {
      const seeded: OfficeModuleDto[] = [
        {
          moduleKey: "commerce",
          enabledAt: "2026-03-01T10:00:00.000Z",
          enabledBy: "019a0000-0000-7000-8000-000000000010",
        },
      ];

      const html = await renderModulesView(
        ["office.module.read", "office.module.enable", "office.module.disable"],
        seeded
      );

      expect(html).toContain("Office Modules");
      expect(html).toContain("E-Commerce");
      expect(html).toContain("Enabled");
      expect(html).toContain(formatModuleEnabledMeta(seeded[0]!));
      expect(html).not.toContain("019a0000-0000-7000-8000-000000000010");
      expect(formatModuleEnabledMeta({ ...seeded[0]!, enabledAt: "", enabledBy: null })).toBe(
        "Enabled"
      );
      expect(html).toContain('aria-checked="true"');
      expect(html).not.toContain("Read-only access");
    });

    it("hides E-commerce nav items and shows not-available state when commerce is disabled", () => {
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

      const enabledSnap = makeSnapshot(
        ["office.commerce.product.read", "office.commerce.order.read", "office.member.read"],
        ["commerce"]
      );
      const visibleWhenEnabled = filterSidebarItems(
        navItems,
        enabledSnap,
        {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          userId: "019a0000-0000-7000-8000-000000000009",
          deptId: "",
        },
        "ecommerce"
      );
      expect(visibleWhenEnabled.map((i) => i.label)).toEqual(["Products", "Orders", "Staffs"]);

      const disabledSnap = makeSnapshot(
        ["office.commerce.product.read", "office.commerce.order.read", "office.member.read"],
        []
      );
      const visibleWhenDisabled = filterSidebarItems(
        navItems,
        disabledSnap,
        {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          userId: "019a0000-0000-7000-8000-000000000009",
          deptId: "",
        },
        "ecommerce"
      );
      expect(visibleWhenDisabled.map((i) => i.label)).toEqual(["Staffs"]);

      const guardResult = checkRouteGuardAccess(disabledSnap, "office", "products", {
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
      const html = await renderModulesView(["office.module.read"], [
        {
          moduleKey: "commerce",
          enabledAt: "2026-03-01T10:00:00.000Z",
          enabledBy: null,
        },
      ]);

      expect(html).toContain("Read-only access");
      expect(html).toContain("E-Commerce");
      expect(html).toContain("disabled");
    });

    it("renders disabled state and impact copy when no modules are enabled", async () => {
      const catalog = getOfficeModuleCatalog(buildTerms());
      expect(catalog[0]?.disableImpact).toContain("hides Products, Inventory, Orders, and Customers");

      const html = await renderModulesView(
        ["office.module.read", "office.module.enable", "office.module.disable"],
        []
      );
      expect(html).toContain("Disabled");
      expect(html).toContain('aria-checked="false"');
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
  });
});
