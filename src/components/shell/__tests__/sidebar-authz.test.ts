import { describe, expect, it } from "vitest";
import type { AccessSnapshotDto } from "@/contracts";
import { getRoutePolicy } from "@/lib/route-policies";
import { filterSidebarFooterAction, filterSidebarItems } from "../sidebar-authz";

const TENANT_ID = "019a0000-0000-7000-8000-000000000001";
const OFFICE_ID = "019a0000-0000-7000-8000-000000000002";
const USER_ID = "019a0000-0000-7000-8000-000000000009";

function makeSnapshot(overrides: Partial<AccessSnapshotDto> = {}): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "1.0.0",
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
    subject: { userId: USER_ID, email: "admin@qrew.io", name: "Admin" },
    grants: [
      {
        scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
        permissions: ["office.commerce.product.read", "office.member.read"],
      },
    ],
    entitlements: [{ tenantId: TENANT_ID, officeId: OFFICE_ID, modules: ["products", "future_module"] }],
    ...overrides,
  };
}

describe("sidebar-authz filterSidebarItems", () => {
  const items = [
    {
      label: "Products",
      href: "/office/sst/chittagong/products",
      icon: "layers" as const,
      active: false,
      policy: getRoutePolicy("office", "products"),
    },
    {
      label: "Staffs",
      href: "/office/sst/chittagong/staffs",
      icon: "users" as const,
      active: false,
      policy: getRoutePolicy("office", "staffs"),
    },
  ];
  const ctx = { tenantId: TENANT_ID, officeId: OFFICE_ID, userId: USER_ID, deptId: "" };

  it("hides not-entitled and no-grant items and marks expired items disabled", () => {
    const notEntitled = filterSidebarItems(
      items,
      makeSnapshot({ entitlements: [{ tenantId: TENANT_ID, officeId: OFFICE_ID, modules: [] }] }),
      ctx,
      "ecommerce"
    );
    expect(notEntitled.map((i) => i.label)).toEqual(["Staffs"]);

    const noGrant = filterSidebarItems(
      items,
      makeSnapshot({ grants: [{ scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID }, permissions: [] }] }),
      ctx,
      "ecommerce"
    );
    expect(noGrant).toEqual([]);

    const expired = filterSidebarItems(
      items,
      makeSnapshot({ expiresAt: new Date(Date.now() - 60_000).toISOString() }),
      ctx,
      "ecommerce"
    );
    expect(expired.map((i) => ({ label: i.label, disabledReason: i.disabledReason }))).toEqual([
      { label: "Products", disabledReason: "expired" },
      { label: "Staffs", disabledReason: "expired" },
    ]);
  });
});

describe("sidebar-authz filterSidebarFooterAction", () => {
  const ctx = { tenantId: TENANT_ID, officeId: OFFICE_ID, userId: USER_ID, deptId: "" };
  const adminAction = {
    label: "Office Admin Panel →",
    tooltip: "Office Admin",
    icon: "settings" as const,
    href: "/office-admin/sst/chittagong/overview",
    policy: getRoutePolicy("office-admin", "overview"),
  };

  it("shows Admin Panel to allowed users, hides for unauthorized users, and hides when snapshot is missing", () => {
    const allowed = filterSidebarFooterAction(
      adminAction,
      makeSnapshot({
        grants: [
          {
            scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
            permissions: ["office.settings.update"],
          },
        ],
      }),
      ctx
    );
    expect(allowed?.label).toBe("Office Admin Panel →");

    const denied = filterSidebarFooterAction(
      adminAction,
      makeSnapshot({
        grants: [
          {
            scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
            permissions: ["office.commerce.product.read"],
          },
        ],
      }),
      ctx
    );
    expect(denied).toBeNull();

    const missing = filterSidebarFooterAction(adminAction, null, ctx);
    expect(missing).toBeNull();
  });
});

describe("sidebar-authz office-config & Modules gating", () => {
  const ctx = { tenantId: TENANT_ID, officeId: OFFICE_ID, userId: USER_ID, deptId: "" };
  const configItems = [
    {
      label: "Overview",
      href: "/office-config/sst/chittagong/overview",
      icon: "overview" as const,
      active: true,
      policy: getRoutePolicy("office-config", "overview"),
    },
    {
      label: "Modules",
      href: "/office-config/sst/chittagong/modules",
      icon: "layers" as const,
      active: false,
      policy: getRoutePolicy("office-config", "modules"),
    },
  ];

  it("hides all office-config items without office_config and hides Modules when allowModuleToggle is false", () => {
    const withAll = makeSnapshot({
      grants: [
        {
          scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
          permissions: ["office.settings.update", "office.module.read"],
        },
      ],
      entitlements: [{ tenantId: TENANT_ID, officeId: OFFICE_ID, modules: ["office_config"] }],
    });

    expect(
      filterSidebarItems(configItems, withAll, ctx, "ecommerce", { allowModuleToggle: true }).map((i) => i.label)
    ).toEqual(["Overview", "Modules"]);

    expect(
      filterSidebarItems(configItems, withAll, ctx, "ecommerce", { allowModuleToggle: false }).map((i) => i.label)
    ).toEqual(["Overview"]);

    const withoutOfficeConfig = makeSnapshot({
      grants: [
        {
          scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
          permissions: ["office.settings.update", "office.module.read"],
        },
      ],
      entitlements: [{ tenantId: TENANT_ID, officeId: OFFICE_ID, modules: ["roles"] }],
    });
    expect(
      filterSidebarItems(configItems, withoutOfficeConfig, ctx, "ecommerce", { allowModuleToggle: true })
    ).toEqual([]);
  });
});
