import { defaultOfficeView } from "./http-route-availability";
import { SEED_IDS } from "./seed-ids";
import type { OfficeSlug, TenantSlug } from "./slugs";
import { terms } from "./terms";
import type { WorkspaceId } from "./types";

/** The demo context used when a screen is opened without one. */
export const DEFAULT_CONTEXT_IDS = {
  tenantId: SEED_IDS.tenant.sst,
  officeId: SEED_IDS.office.chittagong,
  deptId: SEED_IDS.department.chittagongOps,
  memberId: SEED_IDS.user.nusrat,
} as const;

/** Route slugs of the seed tenants and offices. */
export const SEED_SLUGS = {
  tenant: {
    sst: "sst" as TenantSlug,
    apex: "apex" as TenantSlug,
    meridian: "meridian-group" as TenantSlug,
  },
  office: {
    chittagong: "chittagong-store" as OfficeSlug,
    mongla: "mongla-office" as OfficeSlug,
    dhaka: "dhaka-corporate-office" as OfficeSlug,
    sylhet: "sylhet-regional-depot" as OfficeSlug,
  },
} as const;

export const DEFAULT_CONTEXT_SLUGS = {
  tenant: SEED_SLUGS.tenant.sst,
  office: SEED_SLUGS.office.chittagong,
} as const;

/** The seed offices with their tenant, for `generateStaticParams`. */
export const SEED_OFFICE_ROUTES = [
  { tenantSlug: SEED_SLUGS.tenant.sst, officeSlug: SEED_SLUGS.office.chittagong },
  { tenantSlug: SEED_SLUGS.tenant.sst, officeSlug: SEED_SLUGS.office.mongla },
  { tenantSlug: SEED_SLUGS.tenant.apex, officeSlug: SEED_SLUGS.office.dhaka },
  { tenantSlug: SEED_SLUGS.tenant.apex, officeSlug: SEED_SLUGS.office.sylhet },
];

export const WORKSPACE_BLANK_TITLES: Record<string, Record<string, string>> = {
  platform: {
    overview: "Platform Dashboard",
    "platform-access": "Platform Access",
    "permission-access": "Permission Access",
    "template-defaults": "Template & Defaults",
    "templates-defaults": "Template & Defaults",
    "usage-analytics": "Usage & Analytics",
    "audit-log": "Audit log",
    "audit-logs": "Audit log",
    "support-access": "Support Access",
    "system-health": "System Health and Incidents",
  },
  "super-admin": {
    overview: "Overview",
  },
  "tenant-super-admin": {
    overview: "Overview",
    "plan-and-entitlement": "Plan and Entitlement",
    "qrew-profile": "Qrew Profile",
    setting: "Setting",
    settings: "Setting",
    "domain-config": "Domain Config",
    "company-profile": `${terms.Tenant} Profile`,
  },
  "office-config": {
    overview: "Overview",
    "roles-permissions": "Roles and Permissions",
    roles: "Roles and Permissions",
    "dashboard-config": "Dashboard Config",
    "customers-config": "Customers Config",
    "clients-config": "Clients Config",
    "products-config": "Products Config",
    "inventory-config": "Inventory Config",
    "suppliers-config": "Suppliers Config",
    "orders-config": "Orders Config",
    "finances-config": "Finances Config",
    "invoices-config": "Invoices Config",
    "channels-config": "Channels Config",
    "ops-files-config": "Operations Files Config",
    "files-config": "Files Config",
    "workspace-tasks-config": "Workspace Tasks Config",
    "wallets-config": "Wallets Config", "expenses-config": "Expenses Config",
    "financials-config": "Financials Config",
    "staffs-config": "Staffs Config",
    theme: "Theme",
  },
  office: {
    dashboard: "Dashboard",
    overview: "Dashboard",
    clients: "Clients",
    files: "Files",
    finances: "Finances",
    invoices: "Invoices",
    financials: "Financials", wallets: "Wallets", requisitions: "Requisitions", expenses: "Expenses",
    staffs: "Staffs",
    staff: "Staffs",
    orders: "Orders",
    products: "Products",
    inventory: "Inventory",
    suppliers: "Suppliers",
  },
  "office-admin": {
    overview: "Overview",
    roles: "Roles",
    "roles-permissions": "Roles",
    "delivery-settings": "Delivery Settings",
    "payment-settings": "Payment Settings",
    "staffs-management": "Staffs Management",
    staff: "Staffs Management",
    "invoice-templates": "Invoice Templates",
  },
};

/**
 * Returns the exact page heading for placeholder routes across workspaces,
 * or null when the route renders a rich custom feature component.
 */
export function getWorkspacePageTitle(workspace: WorkspaceId, view: string): string | null {
  const map = WORKSPACE_BLANK_TITLES[workspace];
  if (!map) return null;
  if (view in map) return map[view];
  if (
    workspace === "platform" &&
    view !== "tenants" &&
    view !== "archive" &&
    view !== "plans-entitlements" &&
    view !== "coverage"
  ) {
    return "Platform Dashboard";
  }
  if (workspace === "office") {
    return "Dashboard";
  }
  if (workspace === "office-admin") {
    return "Overview";
  }
  if (
    workspace === "office-config" &&
    view !== "workflows" &&
    view !== "qrewflow"
  ) {
    return "Overview";
  }
  if (workspace === "tenant-super-admin") {
    return "Overview";
  }
  if (
    workspace === "super-admin" &&
    view !== "platform-access" &&
    view !== "permission-catalog" &&
    view !== "platform-settings" &&
    view !== "platform-setting" &&
    view !== "theme-settings" &&
    view !== "theme-customization"
  ) {
    return "Overview";
  }
  return null;
}

export interface ProfileRouteContext {
  tenantId?: string;
  officeId?: string;
  deptId?: string;
  userId?: string;
}

export const routes = {
  landing: () => "/",
  signIn: () => "/sign-in",
  signUp: () => "/sign-up",
  forgotPassword: () => "/forgot-password",
  resetPassword: (token?: string) =>
    token ? `/reset-password?token=${encodeURIComponent(token)}` : "/reset-password",
  account: (view: string = "hub") => `/account/${encodeURIComponent(view)}`,
  tenantPortal: (slug: TenantSlug) => `/t/${encodeURIComponent(slug)}`,
  tenantSignIn: (slug: TenantSlug | string) => `/t/${encodeURIComponent(slug)}/sign-in`,
  /** Sends a tenant session to a workspace it can open, or says it has none yet. */
  tenantWorkspace: (slug: TenantSlug | string) => `/t/${encodeURIComponent(slug)}/workspace`,
  tenantForgotPassword: (slug: TenantSlug | string) =>
    `/t/${encodeURIComponent(slug)}/forgot-password`,
  tenantResetPassword: (slug: TenantSlug | string, token?: string) =>
    token
      ? `/t/${encodeURIComponent(slug)}/reset-password?token=${encodeURIComponent(token)}`
      : `/t/${encodeURIComponent(slug)}/reset-password`,
  tenantInvitationAccept: (slug: TenantSlug | string, token?: string) =>
    token
      ? `/t/${encodeURIComponent(slug)}/invitations/accept?token=${encodeURIComponent(token)}`
      : `/t/${encodeURIComponent(slug)}/invitations/accept`,
  tenantLanding: (tenantSlug: TenantSlug = DEFAULT_CONTEXT_SLUGS.tenant) =>
    `/tenant-landing/${encodeURIComponent(tenantSlug)}`,
  platform: (view: string = "overview") => `/platform/${encodeURIComponent(view)}`,
  platformTenantConfig: (tenantSlug: TenantSlug = DEFAULT_CONTEXT_SLUGS.tenant) =>
    `/platform/tenants/${encodeURIComponent(tenantSlug)}/config`,
  platformOfficeConfig: (
    tenantSlug: TenantSlug = DEFAULT_CONTEXT_SLUGS.tenant,
    officeSlug: OfficeSlug = DEFAULT_CONTEXT_SLUGS.office
  ) =>
    `/platform/tenants/${encodeURIComponent(tenantSlug)}/offices/${encodeURIComponent(
      officeSlug
    )}/config`,
  platformOfficeModuleConfig: (tenantSlug: TenantSlug = DEFAULT_CONTEXT_SLUGS.tenant, officeSlug: OfficeSlug = DEFAULT_CONTEXT_SLUGS.office, moduleKey: string = "orders") => `/platform/tenants/${encodeURIComponent(tenantSlug)}/offices/${encodeURIComponent(officeSlug)}/config/${encodeURIComponent(moduleKey)}`,
  superAdmin: (view: string = "overview") => `/super-admin/${encodeURIComponent(view)}`,
  tenant: (tenantSlug: TenantSlug = DEFAULT_CONTEXT_SLUGS.tenant, view: string = "overview") =>
    `/tenant/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(view)}`,
  tenantSuperAdmin: (
    tenantSlug: TenantSlug = DEFAULT_CONTEXT_SLUGS.tenant,
    view: string = "overview"
  ) => `/tenant-super-admin/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(view)}`,
  officeConfig: (
    tenantSlug: TenantSlug = DEFAULT_CONTEXT_SLUGS.tenant,
    officeSlug: OfficeSlug = DEFAULT_CONTEXT_SLUGS.office,
    view: string = "overview"
  ) =>
    `/office-config/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(
      officeSlug
    )}/${encodeURIComponent(view)}`,
  office: (
    tenantSlug: TenantSlug = DEFAULT_CONTEXT_SLUGS.tenant,
    officeSlug: OfficeSlug = DEFAULT_CONTEXT_SLUGS.office,
    view: string = defaultOfficeView()
  ) =>
    `/office/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(
      officeSlug
    )}/${encodeURIComponent(view)}`,
  officeFile: (t: string, o: string, fileId: string) =>
    `/office/${encodeURIComponent(t)}/${encodeURIComponent(o)}/files/${encodeURIComponent(fileId)}`,
  officeInvoice: (t: string, o: string, invoiceId: string) =>
    `/office/${encodeURIComponent(t)}/${encodeURIComponent(o)}/invoices/${encodeURIComponent(invoiceId)}`,
  officeAdmin: (
    tenantSlug: TenantSlug = DEFAULT_CONTEXT_SLUGS.tenant,
    officeSlug: OfficeSlug = DEFAULT_CONTEXT_SLUGS.office,
    view: string = "overview"
  ) =>
    `/office-admin/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(
      officeSlug
    )}/${encodeURIComponent(view)}`,
  department: (deptId: string = DEFAULT_CONTEXT_IDS.deptId, view: string = "overview") =>
    `/department/${encodeURIComponent(deptId)}/${encodeURIComponent(view)}`,
  member: (userId: string = DEFAULT_CONTEXT_IDS.memberId, view: string = "overview") =>
    `/member/${encodeURIComponent(userId)}/${encodeURIComponent(view)}`,
  docs: (view: string = "ui-components/design-system") =>
    `/docs/${view.split("/").map(encodeURIComponent).join("/")}`,
  profile: (tab?: string, ws?: string, context?: ProfileRouteContext) => {
    const params = new URLSearchParams();
    if (tab) params.set("tab", tab);
    if (ws) params.set("ws", ws);
    if (context?.tenantId) params.set("tenantId", context.tenantId);
    if (context?.officeId) params.set("officeId", context.officeId);
    if (context?.deptId) params.set("deptId", context.deptId);
    if (context?.userId) params.set("userId", context.userId);
    const qs = params.toString();
    return qs ? `/profile?${qs}` : "/profile";
  },
};

export interface ParsedAppRoute {
  workspace: WorkspaceId;
  view: string;
  /** Tenant and office routes carry slugs; resolve them with route-resolver.ts. */
  tenantSlug?: TenantSlug;
  officeSlug?: OfficeSlug;
  /** Only from the /profile query string. */
  tenantId?: string;
  officeId?: string;
  deptId?: string;
  userId?: string;
  profileTab?: string;
  isLanding: boolean;
  isProfile: boolean;
}

export function parseRouteFromPathname(
  pathname: string,
  searchParams?: URLSearchParams | null,
  fallbackWorkspace: WorkspaceId = "platform"
): ParsedAppRoute {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const segments = cleanPath === "/" ? [] : cleanPath.slice(1).split("/").map(decodeURIComponent);

  if (segments.length === 0) {
    return {
      workspace: "landing",
      view: "landing",
      isLanding: true,
      isProfile: false,
    };
  }

  const root = segments[0];

  if (root === "sign-in" || root === "sign-up") {
    return {
      workspace: "landing",
      view: root,
      isLanding: true,
      isProfile: false,
    };
  }

  if (root === "account") {
    return {
      workspace: "qrew-account",
      view: segments[1] || "hub",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "t") {
    return {
      workspace: "tenant",
      tenantSlug: (segments[1] as TenantSlug | undefined) || DEFAULT_CONTEXT_SLUGS.tenant,
      view: "overview",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "tenant-landing") {
    return {
      workspace: "tenant-landing",
      view: "landing",
      tenantSlug:
        ((segments[1] || searchParams?.get("id")) as TenantSlug | undefined) ||
        DEFAULT_CONTEXT_SLUGS.tenant,
      isLanding: true,
      isProfile: false,
    };
  }

  if (root === "profile") {
    const paramWs =
      (searchParams?.get("ws") ||
        searchParams?.get("workspace") ||
        searchParams?.get("from")) as WorkspaceId | null;
    const profileTab = searchParams?.get("tab") || "profile";
    return {
      workspace: paramWs || fallbackWorkspace,
      view: "profile",
      tenantId: searchParams?.get("tenantId") || undefined,
      officeId: searchParams?.get("officeId") || undefined,
      deptId: searchParams?.get("deptId") || undefined,
      userId: searchParams?.get("userId") || searchParams?.get("memberId") || undefined,
      profileTab,
      isLanding: false,
      isProfile: true,
    };
  }

  if (root === "platform") {
    if (segments[1] === "tenants" && segments[2]) {
      if (segments[3] === "config") {
        return {
          workspace: "platform",
          view: "tenant-config",
          tenantSlug: segments[2] as TenantSlug,
          isLanding: false,
          isProfile: false,
        };
      }
      if (segments[3] === "offices" && segments[4] && segments[5] === "config") {
        return {
          workspace: "platform",
          view: segments[6] ? "office-module-config" : "office-config",
          tenantSlug: segments[2] as TenantSlug,
          officeSlug: segments[4] as OfficeSlug,
          isLanding: false,
          isProfile: false,
        };
      }
    }
    return {
      workspace: "platform",
      view: segments[1] || "overview",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "super-admin") {
    return {
      workspace: "super-admin",
      view: segments[1] || "overview",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "tenant") {
    return {
      workspace: "tenant",
      tenantSlug: (segments[1] as TenantSlug | undefined) || DEFAULT_CONTEXT_SLUGS.tenant,
      view: segments[2] || "overview",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "tenant-super-admin") {
    return {
      workspace: "tenant-super-admin",
      tenantSlug: (segments[1] as TenantSlug | undefined) || DEFAULT_CONTEXT_SLUGS.tenant,
      view: segments[2] || "overview",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "office-config") {
    return {
      workspace: "office-config",
      tenantSlug: (segments[1] as TenantSlug | undefined) || DEFAULT_CONTEXT_SLUGS.tenant,
      officeSlug: (segments[2] as OfficeSlug | undefined) || DEFAULT_CONTEXT_SLUGS.office,
      view: segments[3] || "overview",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "office") {
    return {
      workspace: "office",
      tenantSlug: (segments[1] as TenantSlug | undefined) || DEFAULT_CONTEXT_SLUGS.tenant,
      officeSlug: (segments[2] as OfficeSlug | undefined) || DEFAULT_CONTEXT_SLUGS.office,
      view: segments[3] || defaultOfficeView(),
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "office-admin") {
    return {
      workspace: "office-admin",
      tenantSlug: (segments[1] as TenantSlug | undefined) || DEFAULT_CONTEXT_SLUGS.tenant,
      officeSlug: (segments[2] as OfficeSlug | undefined) || DEFAULT_CONTEXT_SLUGS.office,
      view: segments[3] || "overview",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "department") {
    return {
      workspace: "department",
      deptId: segments[1] || DEFAULT_CONTEXT_IDS.deptId,
      view: segments[2] || "overview",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "member") {
    return {
      workspace: "member",
      userId: segments[1] || DEFAULT_CONTEXT_IDS.memberId,
      view: segments[2] || "overview",
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "docs") {
    const rawSubPath = segments.slice(1).join("/") || "ui-components/design-system";
    const normalizedView =
      rawSubPath === "ui-components" || rawSubPath === "ui-components/overview"
        ? "ui-components/design-system"
        : rawSubPath;
    return {
      workspace: "docs",
      view: normalizedView,
      isLanding: false,
      isProfile: false,
    };
  }

  if (root === "ui-components" || root === "ui-component") {
    const rawView = segments[1] || "design-system";
    const normalized = rawView === "overview" ? "design-system" : rawView;
    return {
      workspace: "docs",
      view: `ui-components/${normalized}`,
      isLanding: false,
      isProfile: false,
    };
  }

  return {
    workspace: "platform",
    view: "overview",
    isLanding: false,
    isProfile: false,
  };
}

export function mapHashToPath(
  rawHash: string,
  defaults: {
    tenantSlug?: TenantSlug;
    officeSlug?: OfficeSlug;
    deptId?: string;
    userId?: string;
  } = {}
): string {
  const trimmed = rawHash.replace(/^#/, "").trim();
  if (!trimmed || trimmed === "landing") {
    return routes.landing();
  }

  const [pathPart, queryString] = trimmed.split("?");
  const params = new URLSearchParams(queryString || "");

  // A value from an old hash link goes into the route as written; unknown ones show "not found".
  const tenantSlug = ((params.get("tenantId") || params.get("id")) as TenantSlug | null) ||
    defaults.tenantSlug ||
    DEFAULT_CONTEXT_SLUGS.tenant;
  const officeSlug = (params.get("officeId") as OfficeSlug | null) ||
    defaults.officeSlug ||
    DEFAULT_CONTEXT_SLUGS.office;
  const deptId = params.get("deptId") || defaults.deptId || DEFAULT_CONTEXT_IDS.deptId;
  const userId =
    params.get("userId") || params.get("memberId") || defaults.userId || DEFAULT_CONTEXT_IDS.memberId;

  if (pathPart === "sign-in") {
    return routes.signIn();
  }

  if (pathPart === "sign-up") {
    return routes.signUp();
  }

  if (pathPart === "account" || pathPart.startsWith("account/")) {
    const view = pathPart.startsWith("account/")
      ? pathPart.replace("account/", "") || "hub"
      : "hub";
    return routes.account(view);
  }

  if (pathPart === "tenant-landing" || pathPart.startsWith("tenant-landing/")) {
    return routes.tenantLanding((params.get("id") as TenantSlug | null) || tenantSlug);
  }

  if (pathPart === "profile" || pathPart.startsWith("profile/")) {
    const tab = params.get("tab") || undefined;
    const ws = params.get("ws") || params.get("workspace") || params.get("from") || undefined;
    const ctx: ProfileRouteContext = {
      tenantId: params.get("tenantId") || params.get("id") || undefined,
      officeId: params.get("officeId") || undefined,
      deptId: params.get("deptId") || undefined,
      userId: params.get("userId") || params.get("memberId") || undefined,
    };
    return routes.profile(tab, ws, ctx);
  }

  if (
    pathPart === "super-admin" ||
    pathPart.startsWith("super-admin/") ||
    pathPart === "permission-catalog" ||
    pathPart === "platform-settings" ||
    pathPart === "platform-access"
  ) {
    let view = "overview";
    if (pathPart.startsWith("super-admin/")) {
      view = pathPart.replace("super-admin/", "") || "overview";
    } else if (pathPart === "platform-settings") {
      view = "platform-settings";
    } else if (pathPart === "platform-access") {
      view = "platform-access";
    } else if (pathPart === "permission-catalog") {
      view = "permission-catalog";
    }
    return routes.superAdmin(view);
  }

  if (pathPart === "office-config" || pathPart.startsWith("office-config/")) {
    const view = pathPart.startsWith("office-config/")
      ? pathPart.replace("office-config/", "") || "overview"
      : "overview";
    return routes.officeConfig(tenantSlug, officeSlug, view);
  }

  if (pathPart === "docs" || pathPart.startsWith("docs/")) {
    const rawView = pathPart.startsWith("docs/")
      ? pathPart.replace("docs/", "") || "ui-components/design-system"
      : "ui-components/design-system";
    const view =
      rawView === "ui-components" || rawView === "ui-components/overview"
        ? "ui-components/design-system"
        : rawView;
    return routes.docs(view);
  }

  if (
    pathPart === "ui-components" ||
    pathPart.startsWith("ui-components/") ||
    pathPart === "ui-component" ||
    pathPart.startsWith("ui-component/")
  ) {
    let view = "design-system";
    if (pathPart.startsWith("ui-components/")) {
      view = pathPart.replace("ui-components/", "") || "design-system";
    } else if (pathPart.startsWith("ui-component/")) {
      view = pathPart.replace("ui-component/", "") || "design-system";
    }
    if (view === "overview") {
      view = "design-system";
    }
    return routes.docs(`ui-components/${view}`);
  }

  if (pathPart === "department" || pathPart.startsWith("department/")) {
    const view = pathPart.startsWith("department/")
      ? pathPart.replace("department/", "") || "overview"
      : "overview";
    return routes.department(deptId, view);
  }

  if (pathPart === "member" || pathPart.startsWith("member/")) {
    const view = pathPart.startsWith("member/")
      ? pathPart.replace("member/", "") || "overview"
      : "overview";
    return routes.member(userId, view);
  }

  if (pathPart === "tenant-super-admin" || pathPart.startsWith("tenant-super-admin/")) {
    const view = pathPart.startsWith("tenant-super-admin/")
      ? pathPart.replace("tenant-super-admin/", "") || "overview"
      : "overview";
    return routes.tenantSuperAdmin(tenantSlug, view);
  }

  if (
    pathPart.startsWith("tenant/") ||
    pathPart === "tenant-details" ||
    pathPart === "tenant-overview" ||
    pathPart === "tenant-offices" ||
    pathPart === "tenant-members" ||
    pathPart === "tenant-roles" ||
    pathPart === "tenant-settings" ||
    pathPart === "tenant"
  ) {
    let view = "overview";
    if (pathPart.startsWith("tenant/")) {
      view = pathPart.replace("tenant/", "") || "overview";
    } else if (pathPart === "tenant-offices") {
      view = "offices";
    } else if (pathPart === "tenant-members") {
      view = "members";
    } else if (pathPart === "tenant-roles") {
      view = "roles";
    } else if (pathPart === "tenant-settings") {
      view = "settings";
    }
    return routes.tenant(tenantSlug, view);
  }

  if (
    pathPart.startsWith("office-admin/") ||
    pathPart === "office-admin" ||
    pathPart === "office-admin-overview" ||
    pathPart === "office-admin-staff" ||
    pathPart === "office-admin-departments" ||
    pathPart === "office-admin-roles" ||
    pathPart === "office-admin-activity" ||
    pathPart === "office-admin-staffs-management"
  ) {
    let view = "overview";
    if (pathPart.startsWith("office-admin/")) {
      view = pathPart.replace("office-admin/", "") || "overview";
    } else if (pathPart === "office-admin-staff" || pathPart === "office-admin-staffs-management") {
      view = "staffs-management";
    }
    return routes.officeAdmin(tenantSlug, officeSlug, view);
  }

  if (
    pathPart.startsWith("office/") ||
    pathPart === "office-details" ||
    pathPart === "office-overview" ||
    pathPart === "office-staff" ||
    pathPart === "office-roles" ||
    pathPart === "office-activity" ||
    pathPart === "office-departments" ||
    pathPart === "office" ||
    pathPart === "office-dashboard" ||
    pathPart === "office-clients" ||
    pathPart === "office-files" ||
    pathPart === "office-financials" ||
    pathPart === "office-staffs" ||
    pathPart === "office-orders" ||
    pathPart === "office-products" ||
    pathPart === "office-inventory" ||
    pathPart === "office-suppliers"
  ) {
    let view = "dashboard";
    if (pathPart.startsWith("office/")) {
      view = pathPart.replace("office/", "") || "dashboard";
    } else if (pathPart === "office-clients") {
      view = "clients";
    } else if (pathPart === "office-files") {
      view = "files";
    } else if (pathPart === "office-financials") {
      view = "financials";
    } else if (pathPart === "office-staffs" || pathPart === "office-staff") {
      view = "staffs";
    } else if (pathPart === "office-orders") {
      view = "orders";
    } else if (pathPart === "office-products") {
      view = "products";
    } else if (pathPart === "office-inventory") {
      view = "inventory";
    } else if (pathPart === "office-suppliers") {
      view = "suppliers";
    }
    return routes.office(tenantSlug, officeSlug, view);
  }

  // Default: platform workspace
  let view = "overview";
  if (pathPart.startsWith("platform/")) {
    view = pathPart.replace("platform/", "") || "overview";
  } else if (pathPart === "tenants") {
    view = "tenants";
  } else if (pathPart === "archive") {
    view = "archive";
  } else if (pathPart === "platform-users") {
    view = "platform-access";
  } else if (pathPart === "roles-permissions" || pathPart === "platform-roles" || pathPart === "permission-access") {
    view = "permission-access";
  } else if (pathPart === "template-defaults" || pathPart === "templates-defaults") {
    view = "template-defaults";
  } else if (pathPart === "plans-entitlements") {
    view = "plans-entitlements";
  } else if (pathPart === "usage-analytics") {
    view = "usage-analytics";
  } else if (pathPart === "audit-logs" || pathPart === "audit-log") {
    view = "audit-log";
  } else if (pathPart === "support-access") {
    view = "support-access";
  } else if (pathPart === "system-health") {
    view = "system-health";
  }

  return routes.platform(view);
}
