import { describe, expect, it } from "vitest";
import { DataStore } from "../data-store";
import { getWorkspacePageTitle, mapHashToPath, parseRouteFromPathname, routes, SEED_SLUGS } from "../routes";
import { SEED_IDS } from "../seed-ids";
import { buildWorkspaceContext, getSidebarConfig } from "../workspace-config";

describe("App Router paths & legacy hash mapping", () => {
  it("parses workspace, context IDs, and view names from Next.js pathnames", () => {
    expect(parseRouteFromPathname("/")).toMatchObject({
      workspace: "landing",
      isLanding: true,
    });

    expect(parseRouteFromPathname("/tenant-landing/apex")).toMatchObject({
      workspace: "tenant-landing",
      tenantSlug: "apex",
      isLanding: true,
    });

    expect(parseRouteFromPathname("/office-config/sst/chittagong-store/invoice-templates")).toMatchObject({
      workspace: "office-config",
      tenantSlug: "sst",
      officeSlug: "chittagong-store",
      view: "invoice-templates",
    });

    expect(parseRouteFromPathname(`/department/${SEED_IDS.department.chittagongOps}/members`)).toMatchObject({
      workspace: "department",
      deptId: SEED_IDS.department.chittagongOps,
      view: "members",
    });

    expect(parseRouteFromPathname("/docs")).toMatchObject({
      workspace: "docs",
      view: "ui-components/design-system",
    });

    expect(parseRouteFromPathname("/docs/ui-components/design-system")).toMatchObject({
      workspace: "docs",
      view: "ui-components/design-system",
    });

    expect(parseRouteFromPathname("/docs/api-contracts")).toMatchObject({
      workspace: "docs",
      view: "api-contracts",
    });

    expect(parseRouteFromPathname("/docs/database-schema")).toMatchObject({
      workspace: "docs",
      view: "database-schema",
    });

    expect(parseRouteFromPathname("/ui-components")).toMatchObject({
      workspace: "docs",
      view: "ui-components/design-system",
    });

    expect(parseRouteFromPathname("/ui-components/table")).toMatchObject({
      workspace: "docs",
      view: "ui-components/table",
    });
  });

  it("maps legacy hash URLs to idiomatic App Router routes", () => {
    expect(mapHashToPath("#landing")).toBe(routes.landing());
    expect(mapHashToPath("#docs")).toBe(routes.docs("ui-components/design-system"));
    expect(mapHashToPath("#docs/api-contracts")).toBe(routes.docs("api-contracts"));
    expect(mapHashToPath("#ui-components")).toBe(routes.docs("ui-components/design-system"));
    expect(mapHashToPath("#ui-components/table")).toBe(routes.docs("ui-components/table"));
    expect(mapHashToPath("#platform/tenants")).toBe(routes.platform("tenants"));
    expect(mapHashToPath("#permission-catalog")).toBe(
      routes.superAdmin("permission-catalog")
    );
    expect(mapHashToPath("#office-config/invoice-templates")).toBe(
      routes.officeConfig(SEED_SLUGS.tenant.sst, SEED_SLUGS.office.chittagong, "invoice-templates")
    );
    expect(mapHashToPath("#office-config/workflows")).toBe(
      routes.officeConfig(SEED_SLUGS.tenant.sst, SEED_SLUGS.office.chittagong, "workflows")
    );
    expect(getWorkspacePageTitle("office-config", "workflows")).toBeNull();
    expect(mapHashToPath("#profile?tab=security&ws=tenant")).toBe(
      routes.profile("security", "tenant")
    );
    expect(mapHashToPath(`#profile?tab=profile&ws=office&tenantId=${SEED_IDS.tenant.apex}&officeId=${SEED_IDS.office.mongla}`)).toBe(
      routes.profile("profile", "office", {
        tenantId: SEED_IDS.tenant.apex,
        officeId: SEED_IDS.office.mongla,
      })
    );
  });

  it("preserves entity context parameters on profile routes", () => {
    const url = routes.profile("security", "office-config", {
      tenantId: SEED_IDS.tenant.apex,
      officeId: SEED_IDS.office.mongla,
      deptId: "dept_mgl",
      userId: "usr_karim",
    });
    const parsed = parseRouteFromPathname("/profile", new URLSearchParams(url.split("?")[1]));

    expect(parsed).toMatchObject({
      workspace: "office-config",
      isProfile: true,
      profileTab: "security",
      tenantId: SEED_IDS.tenant.apex,
      officeId: SEED_IDS.office.mongla,
      deptId: "dept_mgl",
      userId: "usr_karim",
    });
  });

  it("mirrors office sidebar items into office-config and hides customize-fields and plans", () => {
    const store = new DataStore();

    const ecomCtx = buildWorkspaceContext(store, "office-config", "customers-config", {
      tenantId: SEED_IDS.tenant.sst,
      officeId: SEED_IDS.office.chittagong,
    });
    const ecomLabels = getSidebarConfig(ecomCtx).items.map((i) => i.label);
    expect(ecomLabels).toEqual([
      "Overview",
      "Workflows",
      "Invoice Templates",
      "Roles and Permissions",
      "Fields",
      "Modules",
      "Theme",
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
      tenantId: SEED_IDS.tenant.sst,
      officeId: SEED_IDS.office.mongla,
    });
    const stdLabels = getSidebarConfig(stdCtx).items.map((i) => i.label);
    expect(stdLabels).toEqual([
      "Overview",
      "Workflows",
      "Invoice Templates",
      "Roles and Permissions",
      "Fields",
      "Modules",
      "Theme",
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

  it("builds the unified /docs sidebar with Design System, DataTable, API Contracts, and Database Schema", () => {
    const store = new DataStore();
    const docsCtx = buildWorkspaceContext(store, "docs", "api-contracts", {});
    const sidebar = getSidebarConfig(docsCtx);
    expect(sidebar.brandBadge).toBe("Docs");
    expect(sidebar.items.map((item) => ({ label: item.label, href: item.href, active: item.active }))).toEqual([
      { label: "Design System", href: "/docs/ui-components/design-system", active: false },
      { label: "DataTable", href: "/docs/ui-components/table", active: false },
      { label: "API Contracts", href: "/docs/api-contracts", active: true },
      { label: "Database Schema", href: "/docs/database-schema", active: false },
    ]);
  });
});
