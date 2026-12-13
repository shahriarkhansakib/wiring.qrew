import { assetPath } from "@/lib/asset-path";
import type { DataStore } from "./data-store";
import { defaultOfficeView } from "./http-route-availability";
import { getRoutePolicy, type RouteAccessPolicy } from "./route-policies";
import { DEFAULT_CONTEXT_IDS, DEFAULT_CONTEXT_SLUGS, parseRouteFromPathname, routes } from "./routes";
import { SEED_IDS } from "./seed-ids";
import type { OfficeSlug, TenantSlug } from "./slugs";
import type {
  Department,
  IconName,
  OfficeWithDetails,
  PanelUserInfo,
  TenantWithDetails,
  WorkspaceId,
} from "./types";

export function getTenantDomain(store: DataStore, tenantId?: string | null): string {
  const targetId = tenantId || DEFAULT_CONTEXT_IDS.tenantId;
  const tenant = store.getTenantById(targetId) || store.getTenants()[0];
  if (tenant && tenant.domain) return tenant.domain;
  return "sst.com";
}

export function getOfficeDomain(office?: { id?: string; name?: string } | null): string {
  const isMongla = Boolean(
    office && (office.id === SEED_IDS.office.mongla || (office.name && office.name.toLowerCase().includes("mongla")))
  );
  return isMongla ? "sst.mgl.com" : "sst.ctg.com";
}

const TENANT_WORKSPACES: WorkspaceId[] = [
  "tenant",
  "office",
  "tenant-super-admin",
  "office-admin",
  "office-config",
  "department",
  "member",
];

export function isTenantContextWorkspace(workspace: WorkspaceId): boolean {
  return TENANT_WORKSPACES.includes(workspace);
}

export interface WorkspaceRuntimeContext {
  store: DataStore;
  version?: number;
  workspace: WorkspaceId;
  view: string;
  tenantId: string;
  officeId: string;
  deptId: string;
  userId: string;
  /** For links: routes take slugs, data takes the ids above. */
  tenantSlug: TenantSlug;
  officeSlug: OfficeSlug;
  tenant: TenantWithDetails | null;
  office: OfficeWithDetails | null;
  dept: Department | null;
}

export function buildWorkspaceContext(
  store: DataStore,
  workspace: WorkspaceId,
  view: string,
  ids: {
    tenantId?: string;
    officeId?: string;
    deptId?: string;
    userId?: string;
  }
): WorkspaceRuntimeContext {
  let tenantId = ids.tenantId || DEFAULT_CONTEXT_IDS.tenantId;
  let officeId = ids.officeId || DEFAULT_CONTEXT_IDS.officeId;
  let deptId = ids.deptId || DEFAULT_CONTEXT_IDS.deptId;
  // An id that no longer exists (for example from an old browser session) is ignored.
  const userId =
    ids.userId && store.getUserById(ids.userId) ? ids.userId : DEFAULT_CONTEXT_IDS.memberId;

  if (workspace === "department" && ids.deptId) {
    const linkedDept = store.getDepartmentById(ids.deptId);
    const linkedOffice = linkedDept ? store.getOfficeById(linkedDept.officeId) : null;
    if (linkedOffice) {
      officeId = linkedOffice.id;
      tenantId = linkedOffice.tenantId;
    }
  } else if (workspace === "member" && ids.userId && !ids.officeId) {
    const staffEntry = (store.data.officeStaff || []).find((os) => os.userId === ids.userId);
    if (staffEntry) {
      officeId = staffEntry.officeId;
      if (!ids.tenantId) tenantId = staffEntry.tenantId;
    }
  }

  const tenants = store.getTenants();
  if (!tenantId && tenants.length > 0) {
    tenantId = tenants[0].id;
  }
  const tenant = store.getTenantById(tenantId) || (tenants[0] ? store.getTenantById(tenants[0].id) : null);
  const resolvedTenantId = tenant ? tenant.id : tenantId;

  const tenantOffices = store.getOfficesByTenant(resolvedTenantId);
  if ((!officeId || !tenantOffices.some((o) => o.id === officeId)) && tenantOffices.length > 0) {
    officeId = tenantOffices[0].id;
  }
  const foundOffice = store.getOfficeById(officeId);
  const office = foundOffice?.tenantId === resolvedTenantId ? foundOffice : null;
  const resolvedOfficeId = office ? office.id : officeId;

  const officeDepts = store.getDepartments(resolvedOfficeId);
  if ((!deptId || !officeDepts.some((d) => d.id === deptId)) && officeDepts.length > 0) {
    deptId = officeDepts[0].id;
  }
  const dept = store.getDepartmentById(deptId);

  return {
    store,
    workspace,
    view,
    tenantId: resolvedTenantId,
    officeId: resolvedOfficeId,
    deptId: dept ? dept.id : deptId,
    userId,
    tenantSlug: tenant?.slug ?? DEFAULT_CONTEXT_SLUGS.tenant,
    officeSlug: office?.slug ?? DEFAULT_CONTEXT_SLUGS.office,
    tenant,
    office,
    dept,
  };
}

export function getPanelUserInfo(
  workspace: WorkspaceId,
  ctx: WorkspaceRuntimeContext,
  overrides: Record<string, Partial<PanelUserInfo>> = {}
): PanelUserInfo {
  const { store, tenant, dept, userId } = ctx;
  let defaultInfo: PanelUserInfo;

  if (workspace === "qrew-account") {
    const holder = store.getAccountHolderUser();
    const holderName = holder?.name || "Rafiqul Islam";
    const holderEmail = holder?.email || "rafiqul.islam@meridian.com";
    defaultInfo = {
      name: holderName,
      role: "Qrew Account",
      email: holderEmail,
      address: "Gulshan-2, Dhaka",
      avatar:
        holderName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p.charAt(0).toUpperCase())
          .join("") || "RI",
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "platform") {
    defaultInfo = {
      name: "Sakib",
      role: "Platform Admin",
      email: "sakib@qrew.io",
      address: "Gulshan-2, Dhaka",
      avatar: "S",
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "super-admin") {
    defaultInfo = {
      name: "Sakib",
      role: "Super Admin",
      email: "sakib@qrew.io",
      address: "Gulshan-2, Dhaka",
      avatar: "S",
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "tenant" || workspace === "tenant-super-admin") {
    const ownerName = tenant?.ownerName || "Rafiqul Islam";
    const ownerEmail = tenant?.ownerEmail || "rafiq@sst.com";
    defaultInfo = {
      name: ownerName,
      role: workspace === "tenant-super-admin" ? "Tenant Super Admin" : "Tenant Admin",
      email: ownerEmail,
      address: tenant?.address || "Port Access Road, Agrabad C/A, Chittagong",
      avatar: ownerName.charAt(0).toUpperCase(),
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "office-admin") {
    defaultInfo = {
      name: "Jack Rahman",
      role: "Office Admin",
      email: "jack@sst.com",
      address: "Port Access Road, Chittagong",
      avatar: "J",
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "office") {
    defaultInfo = {
      name: "Jack Rahman",
      role: "Office Manager",
      email: "jack@sst.com",
      address: "Port Access Road, Chittagong",
      avatar: "J",
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "office-config") {
    defaultInfo = {
      name: "Jack Rahman",
      role: "Office Admin",
      email: "jack@sst.com",
      address: "Port Access Road, Chittagong",
      avatar: "J",
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "docs") {
    defaultInfo = {
      name: "Sakib",
      role: "Engineering Docs",
      email: "sakib@qrew.io",
      address: "Gulshan-2, Dhaka",
      avatar: "S",
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "department") {
    const leadName = dept?.leadName || "Jack Rahman";
    defaultInfo = {
      name: leadName,
      role: "Department Lead",
      email: "lead@sst.com",
      address: "Port Access Road, Chittagong",
      avatar: leadName.charAt(0).toUpperCase(),
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "member") {
    const member = store.getUserById(userId);
    const memName = member?.name || "Nusrat Jahan";
    const memEmail = member?.email || "nusrat@sst.com";
    defaultInfo = {
      name: memName,
      role: "Office Staff",
      email: memEmail,
      address: "Port Access Road, Chittagong",
      avatar: memName.charAt(0).toUpperCase(),
      avatarBg: "var(--text-muted)",
    };
  } else {
    defaultInfo = {
      name: "Sakib",
      role: "Platform Admin",
      email: "sakib@qrew.io",
      address: "Gulshan-2, Dhaka",
      avatar: "S",
      avatarBg: "var(--brand-dark)",
    };
  }

  const override = overrides[workspace];
  return override ? { ...defaultInfo, ...override } : defaultInfo;
}

export function getDomainBadge(
  ctx: WorkspaceRuntimeContext,
  options: { isProfile?: boolean; profileTab?: string } = {}
): { text: string; dotColor: string } {
  const { workspace, view, tenant, office } = ctx;
  const tenantName = tenant?.name ? tenant.name.toLowerCase() : "sst";
  const officeDomain = getOfficeDomain(office);

  if (options.isProfile) {
    const activeTab = options.profileTab || "profile";
    let domainText = `app.qrew.com/admin/setting/${activeTab}`;
    if (workspace === "qrew-account") {
      domainText = `app.qrew.com/account/setting/${activeTab}`;
    } else if (workspace === "super-admin") {
      domainText = `app.qrew.com/super-admin/setting/${activeTab}`;
    } else if (workspace === "tenant" || workspace === "tenant-super-admin") {
      domainText = `app.${tenantName}.com/tenants/setting/${activeTab}`;
    } else if (workspace === "office") {
      domainText = `${officeDomain}/office/setting/${activeTab}`;
    } else if (workspace === "office-admin") {
      domainText = `${officeDomain}/office-admin/setting/${activeTab}`;
    } else if (workspace === "office-config") {
      domainText = `app.qrew.com/office-config/setting/${activeTab}`;
    } else if (workspace === "docs") {
      domainText = `app.qrew.com/docs/setting/${activeTab}`;
    } else if (workspace === "department") {
      domainText = `${officeDomain}/department/setting/${activeTab}`;
    } else if (workspace === "member") {
      domainText = `${officeDomain}/member/setting/${activeTab}`;
    }
    return { text: `url: ${domainText}`, dotColor: "var(--accent-default)" };
  }

  let badgePath = "app.qrew.com/admin";
  if (workspace === "qrew-account") {
    const subPath = view === "tenants" ? "/tenants" : "/hub";
    badgePath = `app.qrew.com/account${subPath}`;
  } else if (workspace === "platform") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `app.qrew.com/admin${subPath}`;
  } else if (workspace === "super-admin") {
    const subPath = view ? `/${view}` : "/overview";
    badgePath = `app.qrew.com/super-admin${subPath}`;
  } else if (workspace === "tenant") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `app.${tenantName}.com${subPath}`;
  } else if (workspace === "tenant-super-admin") {
    const subPath = view ? `/${view}` : "/overview";
    badgePath = `app.${tenantName}.com/super-admin${subPath}`;
  } else if (workspace === "office-config") {
    const subPath = view ? `/${view}` : "";
    badgePath = `app.qrew.com/office-config${subPath}`;
  } else if (workspace === "docs") {
    const subPath = view ? `/${view}` : "";
    badgePath = `app.qrew.com/docs${subPath}`;
  } else if (workspace === "office") {
    const subPath = view && view !== "dashboard" && view !== "overview" ? `/${view}` : "";
    badgePath = `${officeDomain}${subPath}`;
  } else if (workspace === "office-admin") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `${officeDomain}/admin${subPath}`;
  } else if (workspace === "department") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `${officeDomain}/department${subPath}`;
  } else if (workspace === "member") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `${officeDomain}/member${subPath}`;
  }

  return { text: `url: ${badgePath}`, dotColor: "var(--accent-default)" };
}

export interface SidebarNavItem {
  label: string;
  href: string;
  icon: IconName;
  active: boolean;
  dividerBefore?: boolean;
  badge?: string | number;
  policy?: RouteAccessPolicy | null;
}

export interface SidebarIdentityCard {
  eyebrow: string;
  name: string;
  description: string;
}

export interface SidebarUserFooter {
  initials: string;
  name: string;
  subtitle: string;
}

export interface SidebarFooterAction {
  label: string;
  tooltip: string;
  icon: IconName;
  href: string;
  confirmKind?: "super-admin" | "tenant-super-admin" | "office-admin";
  policy?: RouteAccessPolicy | null;
}

export interface SidebarConfig {
  brandHome: "platform" | "tenant";
  brandHref: string;
  logoImg: string | null;
  logoText: string;
  logoBg: string;
  brandName: string;
  brandBadge: string;
  brandTitle: string;
  picker: {
    label: string;
    value: string;
    options: Array<{ value: string; label: string }>;
    emptyLabel?: string;
  } | null;
  items: SidebarNavItem[];
  identityCard?: SidebarIdentityCard | null;
  userFooter?: SidebarUserFooter | null;
  footerAction: SidebarFooterAction | null;
  backHref: string;
}

function resolvePolicyForHref(href: string): RouteAccessPolicy | null {
  const parsed = parseRouteFromPathname(href);
  return getRoutePolicy(parsed.workspace, parsed.view, parsed.isProfile);
}

function attachSidebarPolicies(config: SidebarConfig): SidebarConfig {
  return {
    ...config,
    items: config.items.map((item) => ({
      ...item,
      policy: item.policy !== undefined ? item.policy : resolvePolicyForHref(item.href),
    })),
    footerAction: config.footerAction
      ? {
          ...config.footerAction,
          policy:
            config.footerAction.policy !== undefined
              ? config.footerAction.policy
              : resolvePolicyForHref(config.footerAction.href),
        }
      : null,
  };
}

export function getSidebarConfig(ctx: WorkspaceRuntimeContext): SidebarConfig {
  return attachSidebarPolicies(buildSidebarConfig(ctx));
}

function buildSidebarConfig(ctx: WorkspaceRuntimeContext): SidebarConfig {
  const { store, workspace, view, tenantId, officeId, deptId, userId, tenant, office, dept } = ctx;
  const { tenantSlug, officeSlug } = ctx;
  const tenantDomain = getTenantDomain(store, tenantId);
  const tenantInitial = tenant ? tenant.name.charAt(0).toUpperCase() : "T";

  if (workspace === "qrew-account") {
    const holder = store.getAccountHolderUser();
    const holderName = holder?.name || "Rafiqul Islam";
    const holderEmail = holder?.email || "rafiqul.islam@meridian.com";
    const initials =
      holderName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join("") || "RI";
    const orgCount = store.getTenantsForAccount(holder?.id, holderEmail).length;
    return {
      brandHome: "platform",
      brandHref: routes.landing(),
      logoImg: assetPath("/assets/logo.png"),
      logoText: "Q",
      logoBg: "transparent",
      brandName: "Qrew",
      brandBadge: "MAIN PLATFORM",
      brandTitle: "Go to Platform Landing Page (qrew.com)",
      picker: null,
      identityCard: {
        eyebrow: "PLATFORM IDENTITY",
        name: holderName,
        description: "Create organizations here, then open each dedicated tenant sub-platform.",
      },
      items: [
        {
          label: "Universal Hub",
          href: routes.account("hub"),
          icon: "overview",
          active: view !== "tenants",
        },
        {
          label: "My Tenants",
          href: routes.account("tenants"),
          icon: "tenants",
          active: view === "tenants",
          badge: orgCount,
        },
      ],
      userFooter: {
        initials,
        name: holderName,
        subtitle: `Signed in as ${holderEmail}`,
      },
      footerAction: null,
      backHref: routes.account("hub"),
    };
  }

  if (workspace === "super-admin") {
    return {
      brandHome: "platform",
      brandHref: routes.landing(),
      logoImg: assetPath("/assets/logo.png"),
      logoText: "Q",
      logoBg: "transparent",
      brandName: "Qrew",
      brandBadge: "Super Admin",
      brandTitle: "Go to Platform Landing Page (qrew.com)",
      picker: null,
      items: [
        { label: "Overview", href: routes.superAdmin("overview"), icon: "overview", active: view === "overview" },
        {
          label: "Platform Access",
          href: routes.superAdmin("platform-access"),
          icon: "users",
          active: view === "platform-access",
          dividerBefore: true,
        },
        {
          label: "Permission Catalog",
          href: routes.superAdmin("permission-catalog"),
          icon: "shield",
          active: view === "permission-catalog",
        },
        {
          label: "Platform Settings",
          href: routes.superAdmin("platform-settings"),
          icon: "settings",
          active: view === "platform-settings" || view === "platform-setting",
        },
        {
          label: "Theme Settings",
          href: routes.superAdmin("theme-settings"),
          icon: "palette",
          active: view === "theme-settings" || view === "theme-customization",
          dividerBefore: true,
        },
      ],
      footerAction: {
        label: "← Platform Admin",
        tooltip: "Platform Admin",
        icon: "chevronLeft",
        href: routes.platform("overview"),
      },
      backHref: routes.superAdmin("overview"),
    };
  }

  if (workspace === "tenant") {
    return {
      brandHome: "tenant",
      brandHref: routes.tenantLanding(tenantSlug),
      logoImg: null,
      logoText: tenantInitial,
      logoBg: "var(--accent-default)",
      brandName: tenant ? tenant.name : "Tenant",
      brandBadge: "Tenant Workspace",
      brandTitle: `Go to ${tenant ? tenant.name : "Tenant"} Landing Page (${tenantDomain})`,
      picker: null,
      items: [
        { label: "Overview", href: routes.tenant(tenantSlug, "overview"), icon: "overview", active: view === "overview" },
        {
          label: "Offices",
          href: routes.tenant(tenantSlug, "offices"),
          icon: "offices",
          active: view === "offices",
          dividerBefore: true,
        },
        {
          label: "Members",
          href: routes.tenant(tenantSlug, "members"),
          icon: "users",
          active: view === "members",
          dividerBefore: true,
        },
        { label: "Tenant Roles", href: routes.tenant(tenantSlug, "roles"), icon: "roles", active: view === "roles" },
      ],
      footerAction: {
        label: "Tenant Super Admin →",
        tooltip: "Tenant Super Admin",
        icon: "shield",
        href: routes.tenantSuperAdmin(tenantSlug, "overview"),
        confirmKind: "tenant-super-admin",
      },
      backHref: routes.tenant(tenantSlug, "overview"),
    };
  }

  if (workspace === "tenant-super-admin") {
    return {
      brandHome: "tenant",
      brandHref: routes.tenantLanding(tenantSlug),
      logoImg: null,
      logoText: tenantInitial,
      logoBg: "var(--accent-default)",
      brandName: tenant ? tenant.name : "Tenant",
      brandBadge: "Tenant Super Admin",
      brandTitle: `Go to ${tenant ? tenant.name : "Tenant"} Landing Page (${tenantDomain})`,
      picker: null,
      items: [
        {
          label: "Overview",
          href: routes.tenantSuperAdmin(tenantSlug, "overview"),
          icon: "overview",
          active: view === "overview",
        },
        {
          label: "Plan and Entitlement",
          href: routes.tenantSuperAdmin(tenantSlug, "plan-and-entitlement"),
          icon: "layers",
          active: view === "plan-and-entitlement",
          dividerBefore: true,
        },
        {
          label: "Qrew Profile",
          href: routes.tenantSuperAdmin(tenantSlug, "qrew-profile"),
          icon: "users",
          active: view === "qrew-profile",
        },
        {
          label: "Domain Config",
          href: routes.tenantSuperAdmin(tenantSlug, "domain-config"),
          icon: "globe",
          active: view === "domain-config",
          dividerBefore: true,
        },
        {
          label: "Company Profile",
          href: routes.tenantSuperAdmin(tenantSlug, "company-profile"),
          icon: "building",
          active: view === "company-profile",
        },
        {
          label: "Setting",
          href: routes.tenantSuperAdmin(tenantSlug, "setting"),
          icon: "settings",
          active: view === "setting" || view === "settings",
          dividerBefore: true,
        },
      ],
      footerAction: {
        label: "← Tenant Workspace",
        tooltip: "Tenant Workspace",
        icon: "chevronLeft",
        href: routes.tenant(tenantSlug, "overview"),
      },
      backHref: routes.tenantSuperAdmin(tenantSlug, "overview"),
    };
  }

  if (workspace === "office-config") {
    const allOffices: Array<{ value: string; label: string }> = [];
    store.getTenants().forEach((t) => {
      store.getOfficesByTenant(t.id).forEach((o) => {
        allOffices.push({ value: o.id, label: o.name });
      });
    });

    const wsConfig = store.getOfficeWorkspaceConfig(officeId, ctx.version);
    const isEcommerceOffice = wsConfig.mode === "ecommerce";
    const pages = wsConfig.pages;
    const mirroredOfficeConfigItems: SidebarNavItem[] = isEcommerceOffice
      ? [
          {
            label: `${pages.dashboard.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "dashboard-config"),
            icon: "overview",
            active: view === "dashboard-config",
            dividerBefore: true,
          },
          {
            label: `${pages.customers.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "customers-config"),
            icon: "users",
            active: view === "customers-config" || view === "clients-config",
          },
          {
            label: `${pages.products.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "products-config"),
            icon: "layers",
            active: view === "products-config",
          },
          {
            label: `${pages.inventory.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "inventory-config"),
            icon: "archive",
            active: view === "inventory-config",
          },
          {
            label: `${pages.suppliers.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "suppliers-config"),
            icon: "building",
            active: view === "suppliers-config",
          },
          {
            label: `${pages.orders.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "orders-config"),
            icon: "invoice",
            active: view === "orders-config",
          },
          {
            label: `${pages.staffs.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "staffs-config"),
            icon: "users",
            active: view === "staffs-config",
          },
        ]
      : [
          {
            label: `${pages.dashboard.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "dashboard-config"),
            icon: "overview",
            active: view === "dashboard-config",
            dividerBefore: true,
          },
          {
            label: `${pages.customers.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "clients-config"),
            icon: "users",
            active: view === "clients-config" || view === "customers-config",
          },
          {
            label: `${pages.files.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "files-config"),
            icon: "file",
            active: view === "files-config",
          },
          {
            label: `${pages.financials.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "financials-config"),
            icon: "dollar",
            active: view === "financials-config",
          },
          {
            label: `${pages.staffs.sidebarLabel} Config`,
            href: routes.officeConfig(tenantSlug, officeSlug, "staffs-config"),
            icon: "users",
            active: view === "staffs-config",
          },
        ];

    return {
      brandHome: "platform",
      brandHref: routes.landing(),
      logoImg: null,
      logoText: "⚙",
      logoBg: "var(--accent-default)",
      brandName: office ? office.name : "Office Config",
      brandBadge: "Configuration Centre",
      brandTitle: "Go to Platform Landing Page (qrew.com)",
      picker: {
        label: "",
        value: officeId,
        options: allOffices,
      },
      items: [
        {
          label: "Overview",
          href: routes.officeConfig(tenantSlug, officeSlug, "overview"),
          icon: "overview",
          active: view === "overview",
        },
        {
          label: "Workflows",
          href: routes.officeConfig(tenantSlug, officeSlug, "workflows"),
          icon: "layers",
          active: view === "workflows" || view === "qrewflow",
        },
        {
          label: "Invoice Templates",
          href: routes.officeConfig(tenantSlug, officeSlug, "invoice-templates"),
          icon: "invoice",
          active: view === "invoice-templates",
          dividerBefore: true,
        },
        {
          label: "Roles and Permissions",
          href: routes.officeConfig(tenantSlug, officeSlug, "roles-permissions"),
          icon: "shield",
          active: view === "roles-permissions" || view === "roles",
        },
        ...mirroredOfficeConfigItems,
      ],
      footerAction: {
        label: "← Platform Admin",
        tooltip: "Platform Admin",
        icon: "chevronLeft",
        href: routes.platform("overview"),
      },
      backHref: routes.officeConfig(tenantSlug, officeSlug, "overview"),
    };
  }

  if (workspace === "office") {
    const officesInTenant = tenant ? store.getOfficesByTenant(tenant.id) : [];
    const wsConfig = store.getOfficeWorkspaceConfig(officeId, ctx.version);
    const isEcommerceOffice = wsConfig.mode === "ecommerce";
    const pages = wsConfig.pages;

    const rawOfficeItems: Array<SidebarNavItem & { enabled: boolean }> = isEcommerceOffice
      ? [
          {
            enabled: pages.dashboard.enabled,
            label: pages.dashboard.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, defaultOfficeView()),
            icon: "overview",
            active: view === "dashboard" || view === "overview",
          },
          {
            enabled: pages.customers.enabled,
            label: pages.customers.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "clients"),
            icon: "users",
            active: view === "clients",
            dividerBefore: true,
          },
          {
            enabled: pages.products.enabled,
            label: pages.products.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "products"),
            icon: "layers",
            active: view === "products",
          },
          {
            enabled: pages.inventory.enabled,
            label: pages.inventory.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "inventory"),
            icon: "archive",
            active: view === "inventory",
          },
          {
            enabled: false,
            label: pages.suppliers.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "suppliers"),
            icon: "building",
            active: view === "suppliers",
          },
          {
            enabled: pages.orders.enabled,
            label: pages.orders.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "orders"),
            icon: "invoice",
            active: view === "orders",
          },
          {
            enabled: pages.staffs.enabled,
            label: pages.staffs.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "staffs"),
            icon: "users",
            active: view === "staffs" || view === "staff",
            dividerBefore: true,
          },
        ]
      : [
          {
            enabled: pages.dashboard.enabled,
            label: pages.dashboard.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, defaultOfficeView()),
            icon: "overview",
            active: view === "dashboard" || view === "overview",
          },
          {
            enabled: pages.customers.enabled,
            label: pages.customers.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "clients"),
            icon: "users",
            active: view === "clients",
            dividerBefore: true,
          },
          {
            enabled: pages.files.enabled,
            label: pages.files.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "files"),
            icon: "file",
            active: view === "files",
          },
          {
            enabled: pages.financials.enabled,
            label: pages.financials.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "financials"),
            icon: "dollar",
            active: view === "financials",
          },
          {
            enabled: pages.staffs.enabled,
            label: pages.staffs.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "staffs"),
            icon: "users",
            active: view === "staffs" || view === "staff",
            dividerBefore: true,
          },
        ];

    const visibleItems: SidebarNavItem[] = rawOfficeItems
      .filter((item) => item.enabled)
      .map((item) => ({
        label: item.label,
        href: item.href,
        icon: item.icon,
        active: item.active,
        ...(item.dividerBefore ? { dividerBefore: true } : {}),
      }));

    return {
      brandHome: "tenant",
      brandHref: routes.tenantLanding(tenantSlug),
      logoImg: null,
      logoText: tenant ? tenant.name.charAt(0).toUpperCase() : "S",
      logoBg: "var(--accent-default)",
      brandName: tenant ? tenant.name : "SST",
      brandBadge: office ? office.name : "Chittagong Store",
      brandTitle: `Go to ${tenant ? tenant.name : "Tenant"} Landing Page (${tenantDomain})`,
      picker: {
        label: "",
        value: officeId,
        options: officesInTenant.map((o) => ({ value: o.id, label: o.name })),
        emptyLabel: "No offices created",
      },
      items: visibleItems,
      footerAction: isEcommerceOffice
        ? null
        : {
            label: "Office Admin Panel →",
            tooltip: "Office Admin",
            icon: "settings",
            href: routes.officeAdmin(tenantSlug, officeSlug, "overview"),
            confirmKind: "office-admin",
          },
      backHref: routes.office(tenantSlug, officeSlug, defaultOfficeView()),
    };
  }

  if (workspace === "office-admin") {
    const officesInTenant = tenant ? store.getOfficesByTenant(tenant.id) : [];
    const officeName = office ? office.name : "Chittagong Store";
    return {
      brandHome: "tenant",
      brandHref: routes.tenantLanding(tenantSlug),
      logoImg: null,
      logoText: tenant ? tenant.name.charAt(0).toUpperCase() : "S",
      logoBg: "var(--accent-default)",
      brandName: tenant ? tenant.name : "SST",
      brandBadge: `${officeName} Admin`,
      brandTitle: `Go to ${tenant ? tenant.name : "Tenant"} Landing Page (${tenantDomain})`,
      picker: {
        label: "",
        value: officeId,
        options: officesInTenant.map((o) => ({ value: o.id, label: o.name })),
        emptyLabel: "No offices created",
      },
      items: [
        {
          label: "Overview",
          href: routes.officeAdmin(tenantSlug, officeSlug, "overview"),
          icon: "overview",
          active: view === "overview",
        },
        {
          label: "Invoice",
          href: routes.officeAdmin(tenantSlug, officeSlug, "invoice"),
          icon: "invoice",
          active: view === "invoice",
          dividerBefore: true,
        },
        {
          label: "Staffs Management",
          href: routes.officeAdmin(tenantSlug, officeSlug, "staffs-management"),
          icon: "users",
          active: view === "staffs-management" || view === "staff",
          dividerBefore: true,
        },
      ],
      footerAction: {
        label: "← Office Workspace",
        tooltip: "Office Workspace",
        icon: "chevronLeft",
        href: routes.office(tenantSlug, officeSlug, defaultOfficeView()),
      },
      backHref: routes.officeAdmin(tenantSlug, officeSlug, "overview"),
    };
  }

  if (workspace === "department") {
    const activeDept = dept || { id: deptId, name: "Department", code: "DEP" };
    const deptsInOffice = office ? store.getDepartments(office.id) : [];
    return {
      brandHome: "tenant",
      brandHref: routes.tenantLanding(tenantSlug),
      logoImg: null,
      logoText: activeDept.code || "D",
      logoBg: "var(--accent-default)",
      brandName: activeDept.name,
      brandBadge: "Department Workspace",
      brandTitle: `Go to ${tenant ? tenant.name : "Tenant"} Landing Page (${tenantDomain})`,
      picker: {
        label: `Departments (${office ? office.name : ""})`,
        value: activeDept.id,
        options: deptsInOffice.map((d) => ({ value: d.id, label: `${d.name} [${d.code}]` })),
      },
      items: [
        {
          label: "Overview & KPIs",
          href: routes.department(deptId, "overview"),
          icon: "overview",
          active: view === "overview",
        },
        {
          label: "Staff Roster",
          href: routes.department(deptId, "members"),
          icon: "users",
          active: view === "members",
          dividerBefore: true,
        },
        {
          label: "Operational Queue",
          href: routes.department(deptId, "queue"),
          icon: "audit",
          active: view === "queue",
        },
      ],
      footerAction: null,
      backHref: routes.department(deptId, "overview"),
    };
  }

  if (workspace === "member") {
    const memberUser = store.getUserById(userId) || { id: userId, name: "Staff Member" };
    return {
      brandHome: "tenant",
      brandHref: routes.tenantLanding(tenantSlug),
      logoImg: null,
      logoText: memberUser.name ? memberUser.name.charAt(0).toUpperCase() : "M",
      logoBg: "var(--accent-default)",
      brandName: memberUser.name,
      brandBadge: "Member Workspace",
      brandTitle: `Go to ${tenant ? tenant.name : "Tenant"} Landing Page (${tenantDomain})`,
      picker: null,
      items: [
        {
          label: "Schedule & Tasks",
          href: routes.member(memberUser.id, "overview"),
          icon: "users",
          active: true,
        },
      ],
      footerAction: null,
      backHref: routes.member(memberUser.id, "overview"),
    };
  }

  if (workspace === "docs") {
    return {
      brandHome: "platform",
      brandHref: routes.landing(),
      logoImg: assetPath("/assets/logo.png"),
      logoText: "Q",
      logoBg: "transparent",
      brandName: "Qrew",
      brandBadge: "Docs",
      brandTitle: "Go to Platform Landing Page (qrew.com)",
      picker: null,
      items: [
        {
          label: "Design System",
          href: routes.docs("ui-components/design-system"),
          icon: "overview",
          active: view === "ui-components/design-system" || view === "design-system",
        },
        {
          label: "DataTable",
          href: routes.docs("ui-components/table"),
          icon: "table",
          active: view === "ui-components/table" || view === "table",
        },
        {
          label: "API Contracts",
          href: routes.docs("api-contracts"),
          icon: "file",
          active: view === "api-contracts",
          dividerBefore: true,
        },
        {
          label: "Database Schema",
          href: routes.docs("database-schema"),
          icon: "layers",
          active: view === "database-schema",
        },
      ],
      footerAction: null,
      backHref: routes.docs("ui-components/design-system"),
    };
  }

  // Default: Platform Admin
  return {
    brandHome: "platform",
    brandHref: routes.landing(),
    logoImg: assetPath("/assets/logo.png"),
    logoText: "Q",
    logoBg: "transparent",
    brandName: "Qrew",
    brandBadge: "Platform Admin",
    brandTitle: "Go to Platform Landing Page (qrew.com)",
    picker: null,
    items: [
      { label: "Overview", href: routes.platform("overview"), icon: "overview", active: view === "overview" },
      {
        label: "All Tenants",
        href: routes.platform("tenants"),
        icon: "tenants",
        active: view === "tenants",
        dividerBefore: true,
      },
      { label: "Archive", href: routes.platform("archive"), icon: "archive", active: view === "archive" },
      {
        label: "Platform Access",
        href: routes.platform("platform-access"),
        icon: "users",
        active: view === "platform-access",
        dividerBefore: true,
      },
      {
        label: "Permission Access",
        href: routes.platform("permission-access"),
        icon: "shield",
        active: view === "permission-access",
      },
      {
        label: "Template & Defaults",
        href: routes.platform("template-defaults"),
        icon: "layers",
        active: view === "template-defaults" || view === "templates-defaults",
        dividerBefore: true,
      },
      {
        label: "Plans and Entitlements",
        href: routes.platform("plans-entitlements"),
        icon: "dollar",
        active: view === "plans-entitlements",
      },
      {
        label: "Usage & Analytics",
        href: routes.platform("usage-analytics"),
        icon: "activity",
        active: view === "usage-analytics",
        dividerBefore: true,
      },
      {
        label: "Audit log",
        href: routes.platform("audit-log"),
        icon: "audit",
        active: view === "audit-log" || view === "audit-logs",
      },
      {
        label: "Support Access",
        href: routes.platform("support-access"),
        icon: "users",
        active: view === "support-access",
        dividerBefore: true,
      },
      {
        label: "System Health and Incidents",
        href: routes.platform("system-health"),
        icon: "activity",
        active: view === "system-health",
      },
    ],
    footerAction: {
      label: "Super Admin →",
      tooltip: "Super Admin",
      icon: "shield",
      href: routes.superAdmin("overview"),
      confirmKind: "super-admin",
    },
    backHref: routes.platform("overview"),
  };
}
