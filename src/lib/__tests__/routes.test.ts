import { describe, expect, it } from "vitest";
import { DataStore } from "../data-store";
import { getWorkspacePageTitle, mapHashToPath, parseRouteFromPathname, routes } from "../routes";
import { buildWorkspaceContext, getSidebarConfig } from "../workspace-config";

describe("App Router paths & legacy hash mapping", () => {
  it("parses workspace, context IDs, and view names from Next.js pathnames", () => {
    expect(parseRouteFromPathname("/")).toMatchObject({
      workspace: "landing",
      isLanding: true,
    });

    expect(parseRouteFromPathname("/tenant-landing/ten_apex")).toMatchObject({
      workspace: "tenant-landing",
      tenantId: "ten_apex",
      isLanding: true,
    });

    expect(parseRouteFromPathname("/office-config/ten_sst/off_ctg_port/invoice-templates")).toMatchObject({
      workspace: "office-config",
      tenantId: "ten_sst",
      officeId: "off_ctg_port",
      view: "invoice-templates",
    });

    expect(parseRouteFromPathname("/department/dept_ctg_ops/members")).toMatchObject({
      workspace: "department",
      deptId: "dept_ctg_ops",
      view: "members",
    });

    expect(parseRouteFromPathname("/ui-components")).toMatchObject({
      workspace: "ui-components",
      view: "design-system",
    });

    expect(parseRouteFromPathname("/ui-components/design-system")).toMatchObject({
      workspace: "ui-components",
      view: "design-system",
    });
  });

  it("maps legacy hash URLs to idiomatic App Router routes", () => {
    expect(mapHashToPath("#landing")).toBe(routes.landing());
    expect(mapHashToPath("#ui-components")).toBe(routes.uiComponents("design-system"));
    expect(mapHashToPath("#platform/tenants")).toBe(routes.platform("tenants"));
    expect(mapHashToPath("#permission-catalog")).toBe(
      routes.superAdmin("permission-catalog")
    );
    expect(mapHashToPath("#office-config/invoice-templates")).toBe(
      routes.officeConfig("ten_sst", "off_ctg_port", "invoice-templates")
    );
    expect(mapHashToPath("#office-config/workflows")).toBe(
      routes.officeConfig("ten_sst", "off_ctg_port", "workflows")
    );
    expect(getWorkspacePageTitle("office-config", "workflows")).toBeNull();
    expect(mapHashToPath("#profile?tab=security&ws=tenant")).toBe(
      routes.profile("security", "tenant")
    );
    expect(mapHashToPath("#profile?tab=profile&ws=office&tenantId=ten_apex&officeId=off_mgl_port")).toBe(
      routes.profile("profile", "office", {
        tenantId: "ten_apex",
        officeId: "off_mgl_port",
      })
    );
  });

  it("preserves entity context parameters on profile routes", () => {
    const url = routes.profile("security", "office-config", {
      tenantId: "ten_apex",
      officeId: "off_mgl_port",
      deptId: "dept_mgl",
      userId: "usr_karim",
    });
    const parsed = parseRouteFromPathname("/profile", new URLSearchParams(url.split("?")[1]));

    expect(parsed).toMatchObject({
      workspace: "office-config",
      isProfile: true,
      profileTab: "security",
      tenantId: "ten_apex",
      officeId: "off_mgl_port",
      deptId: "dept_mgl",
      userId: "usr_karim",
    });
  });

  it("mirrors office sidebar items into office-config and hides customize-fields and plans", () => {
    const store = new DataStore();

    const ecomCtx = buildWorkspaceContext(store, "office-config", "customers-config", {
      tenantId: "ten_sst",
      officeId: "off_ctg_port",
    });
    const ecomLabels = getSidebarConfig(ecomCtx).items.map((i) => i.label);
    expect(ecomLabels).toEqual([
      "Overview",
      "Workflows",
      "Invoice Templates",
      "Roles and Permissions",
      "Dashboard Config",
      "Customers Config",
      "Products Config",
      "Inventory Config",
      "Suppliers Config",
      "Orders Config",
      "Staffs Config",
    ]);
    expect(ecomLabels).not.toContain("Customize fields");
    expect(ecomLabels).not.toContain("Plans and Entitlement");

    const stdCtx = buildWorkspaceContext(store, "office-config", "clients-config", {
      tenantId: "ten_sst",
      officeId: "off_mgl_port",
    });
    const stdLabels = getSidebarConfig(stdCtx).items.map((i) => i.label);
    expect(stdLabels).toEqual([
      "Overview",
      "Workflows",
      "Invoice Templates",
      "Roles and Permissions",
      "Dashboard Config",
      "Clients Config",
      "Files Config",
      "Financials Config",
      "Staffs Config",
    ]);

    expect(getWorkspacePageTitle("office-config", "customers-config")).toBe("Customers Config");
    expect(getWorkspacePageTitle("office-config", "inventory-config")).toBe("Inventory Config");
    expect(getWorkspacePageTitle("office-config", "staffs-config")).toBe("Staffs Config");
  });
});
