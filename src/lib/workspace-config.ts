import { assetPath } from "@/lib/asset-path";
import { API_MODE } from "@/api/config";
import type { EffectiveOfficeLabelsDto, OfficeModuleKey } from "@/contracts";
import { MODULE_LABEL_DEFAULTS } from "@/contracts";
import { isViewUnderConstruction } from "./build-coverage";
import type { DataStore } from "./data-store";
import { defaultOfficeView } from "./http-route-availability";
import {
  CONFIGURABLE_FEATURE_MODULES,
  MODULE_CONFIG_VIEW_BY_KEY,
} from "./module-labels";
import { getRoutePolicy, type RouteAccessPolicy } from "./route-policies";
import { DEFAULT_CONTEXT_IDS, DEFAULT_CONTEXT_SLUGS, parseRouteFromPathname, routes } from "./routes";
import { terms, type TermsDictionary } from "./terms-core";
import {
  getDomainBadge,
  getOfficeDomain,
  getTenantDomain,
} from "./workspace-domain";
import {
  buildStrictWorkspaceContext,
  getHttpPanelUserInfo,
  getInitials,
  landingTitle,
  type ShellIdentity,
} from "./workspace-http-context";
import type { OfficeSlug, TenantSlug } from "./slugs";
import type {
  Department,
  IconName,
  OfficeWithDetails,
  PanelUserInfo,
  TenantWithDetails,
  WorkspaceId,
} from "./types";

export { getDomainBadge, getOfficeDomain, getTenantDomain };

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

export { getInitials, type ShellIdentity };

export interface WorkspaceRuntimeContext {
  store: DataStore;
  version?: number;
  /** Set in `http` mode: names, emails and initials come from here, never from the store. */
  identity?: ShellIdentity | null;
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
  /** Effective tenant/office labels resolved by TermsProvider (falls back to static defaults). */
  termsDict?: TermsDictionary;
  moduleLabels?: Readonly<Partial<Record<OfficeModuleKey, Readonly<Record<string, string>>>>>;
  effectiveLabels?: EffectiveOfficeLabelsDto | null;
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
  },
  options: { identity?: ShellIdentity | null; strict?: boolean } = {}
): WorkspaceRuntimeContext {
  if (options.strict ?? API_MODE === "http") {
    return buildStrictWorkspaceContext(store, workspace, view, ids, options.identity ?? null);
  }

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
  if (API_MODE === "http" || ctx.identity) return getHttpPanelUserInfo(workspace, ctx.identity);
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
      role: workspace === "tenant-super-admin" ? `${terms.Tenant} Super Admin` : `${terms.Tenant} Admin`,
      email: ownerEmail,
      address: tenant?.address || "Port Access Road, Agrabad C/A, Chittagong",
      avatar: ownerName.charAt(0).toUpperCase(),
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "office-admin") {
    defaultInfo = {
      name: "Jack Rahman",
      role: `${terms.Office} Admin`,
      email: "jack@sst.com",
      address: "Port Access Road, Chittagong",
      avatar: "J",
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "office") {
    defaultInfo = {
      name: "Jack Rahman",
      role: `${terms.Office} Manager`,
      email: "jack@sst.com",
      address: "Port Access Road, Chittagong",
      avatar: "J",
      avatarBg: "var(--accent-default)",
    };
  } else if (workspace === "office-config") {
    defaultInfo = {
      name: "Jack Rahman",
      role: `${terms.Office} Admin`,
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
      role: `${terms.Office} Staff`,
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

export interface SidebarNavItem {
  label: string;
  href: string;
  icon: IconName;
  active: boolean;
  dividerBefore?: boolean;
  groupLabel?: string;
  badge?: string | number;
  underConstruction?: boolean;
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

function resolveUnderConstructionForHref(href: string): boolean {
  const parsed = parseRouteFromPathname(href);
  return isViewUnderConstruction(parsed.workspace, parsed.view, parsed.isProfile);
}

function attachSidebarPolicies(config: SidebarConfig): SidebarConfig {
  return {
    ...config,
    items: config.items.map((item) => ({
      ...item,
      policy: item.policy !== undefined ? item.policy : resolvePolicyForHref(item.href),
      underConstruction:
        item.underConstruction !== undefined
          ? item.underConstruction
          : resolveUnderConstructionForHref(item.href),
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
  const activeTerms = ctx.termsDict ?? terms;
  const activeModuleLabels = ctx.moduleLabels ?? ctx.effectiveLabels?.labels;
  const tenantDomain = getTenantDomain(store, tenantId);
  const tenantInitial = tenant ? tenant.name.charAt(0).toUpperCase() : "T";

  if (workspace === "qrew-account") {
    const isHttp = API_MODE === "http";
    const holder = isHttp || ctx.identity ? null : store.getAccountHolderUser();
    const holderName = ctx.identity?.name ?? (isHttp ? "" : holder?.name ?? "Rafiqul Islam");
    const holderEmail =
      ctx.identity?.email ?? (isHttp ? "" : holder?.email ?? "rafiqul.islam@meridian.com");
    const initials = getInitials(holderName, isHttp || ctx.identity ? "" : "RI");
    return {
      brandHome: "platform",
      brandHref: API_MODE === "http" ? routes.account("hub") : routes.landing(),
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
        description: `Choose a ${terms.tenant} or ${terms.office} to open its workspace.`,
      },
      items: [
        {
          label: "Account Hub",
          href: routes.account("hub"),
          icon: "overview",
          active: true,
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
      brandHref: API_MODE === "http" ? routes.account("hub") : routes.landing(),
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
    const membersNavOverride = activeModuleLabels?.members?.nav;
    const rolesNavOverride = activeModuleLabels?.roles?.nav;
    const membersLabel =
      membersNavOverride && membersNavOverride !== MODULE_LABEL_DEFAULTS.members.nav
        ? membersNavOverride
        : activeTerms.Members;
    const rolesLabel =
      rolesNavOverride && rolesNavOverride !== MODULE_LABEL_DEFAULTS.roles.nav
        ? rolesNavOverride
        : `${activeTerms.Tenant} Roles`;

    return {
      brandHome: "tenant",
      brandHref:
        API_MODE === "http" ? routes.tenant(tenantSlug, "overview") : routes.tenantLanding(tenantSlug),
      logoImg: null,
      logoText: tenantInitial,
      logoBg: "var(--accent-default)",
      brandName: tenant ? tenant.name : activeTerms.Tenant,
      brandBadge: `${activeTerms.Tenant} Workspace`,
      brandTitle: landingTitle(tenant, tenantDomain),
      picker: null,
      items: [
        { label: "Overview", href: routes.tenant(tenantSlug, "overview"), icon: "overview", active: view === "overview" },
        {
          label: activeTerms.Offices,
          href: routes.tenant(tenantSlug, "offices"),
          icon: "offices",
          active: view === "offices",
          dividerBefore: true,
        },
        {
          label: membersLabel,
          href: routes.tenant(tenantSlug, "members"),
          icon: "users",
          active: view === "members",
          dividerBefore: true,
        },
        { label: rolesLabel, href: routes.tenant(tenantSlug, "roles"), icon: "roles", active: view === "roles" },
      ],
      footerAction: {
        label: `${activeTerms.Tenant} Super Admin →`,
        tooltip: `${activeTerms.Tenant} Super Admin`,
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
      brandName: tenant ? tenant.name : activeTerms.Tenant,
      brandBadge: `${activeTerms.Tenant} Super Admin`,
      brandTitle: landingTitle(tenant, tenantDomain),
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
          label: `${activeTerms.Tenant} Profile`,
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
        label: `← ${activeTerms.Tenant} Workspace`,
        tooltip: `${activeTerms.Tenant} Workspace`,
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

    const moduleIconByKey: Record<OfficeModuleKey, IconName> = {
      clients: "users",
      products: "layers",
      inventory: "archive",
      orders: "invoice",
      suppliers: "building",
      channels: "globe",
      ops_files: "file",
      workspace_tasks: "list",
      wallets: "archive",
      expenses: "invoice",
      finances: "invoice",
      invoices: "invoice",
      office_config: "settings",
      roles: "shield",
      members: "users",
      custom_fields: "list",
      settings: "settings",
      theme: "palette",
      invoice_templates: "invoice",
      dashboard_config: "overview",
    };

    const moduleConfigItems: SidebarNavItem[] = CONFIGURABLE_FEATURE_MODULES.map((moduleKey, idx) => {
      const configView = MODULE_CONFIG_VIEW_BY_KEY[moduleKey] ?? `${moduleKey}-config`;
      const effectiveLabel =
        activeModuleLabels?.[moduleKey]?.nav ??
        (MODULE_LABEL_DEFAULTS[moduleKey] as Readonly<Record<string, string>>).nav;
      const isAliasActive =
        (moduleKey === "clients" && (view === "clients-config" || view === "customers-config")) ||
        (moduleKey === "ops_files" && (view === "ops-files-config" || view === "files-config"));
      return {
        label: effectiveLabel,
        href: routes.officeConfig(tenantSlug, officeSlug, configView),
        icon: moduleIconByKey[moduleKey],
        active: view === configView || isAliasActive,
        groupLabel: "Modules",
        ...(idx === 0 ? { dividerBefore: true } : {}),
      };
    });

    return {
      brandHome: "platform",
      brandHref: API_MODE === "http" ? routes.account("hub") : routes.landing(),
      logoImg: null,
      logoText: "⚙",
      logoBg: "var(--accent-default)",
      brandName: office ? office.name : `${activeTerms.Office} Config`,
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
        {
          label: "Modules",
          href: routes.officeConfig(tenantSlug, officeSlug, "modules"),
          icon: "layers",
          active: view === "modules",
        },
        {
          label: "Theme",
          href: routes.officeConfig(tenantSlug, officeSlug, "theme"),
          icon: "palette",
          active: view === "theme",
        },
        ...moduleConfigItems,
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

    const invoicesHref = routes.office(tenantSlug, officeSlug, "invoices");
    const invoicesLabel = activeModuleLabels?.invoices?.nav ?? "Invoices";
    const invoicesItem = { enabled: true, label: invoicesLabel, href: invoicesHref, icon: "invoice" as const, active: view === "invoices" };

    const rawOfficeItems: Array<SidebarNavItem & { enabled: boolean }> = isEcommerceOffice
      ? [
          {
            enabled: pages.dashboard.enabled,
            label: pages.dashboard.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "dashboard"),
            icon: "overview",
            active: view === "dashboard" || view === "overview",
          },
          {
            enabled: pages.customers.enabled,
            label: activeModuleLabels?.clients?.nav ?? pages.customers.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "clients"),
            icon: "users",
            active: view === "clients" || view === "customers",
            dividerBefore: true,
          },
          {
            enabled: pages.products.enabled,
            label: activeModuleLabels?.products?.nav ?? pages.products.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "products"),
            icon: "layers",
            active: view === "products",
          },
          {
            enabled: pages.inventory.enabled,
            label: activeModuleLabels?.inventory?.nav ?? pages.inventory.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "inventory"),
            icon: "archive",
            active: view === "inventory",
          },
          {
            enabled: false,
            label: activeModuleLabels?.suppliers?.nav ?? pages.suppliers.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "suppliers"),
            icon: "building",
            active: view === "suppliers",
          },
          {
            enabled: pages.orders.enabled,
            label: activeModuleLabels?.orders?.nav ?? pages.orders.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "orders"),
            icon: "invoice",
            active: view === "orders",
          },
          {
            enabled: pages.files.enabled,
            label: activeModuleLabels?.ops_files?.nav ?? pages.files.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "files"),
            icon: "file",
            active: view === "files",
          },
          {
            enabled: pages.financials.enabled,
            label: pages.financials.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "financials"),
            icon: "dollar",
            active:
              view === "financials" ||
              view === "wallets" ||
              view === "requisitions" ||
              view === "expenses",
          },
          {
            enabled: true,
            label: activeModuleLabels?.finances?.nav ?? "Finances",
            href: routes.office(tenantSlug, officeSlug, "finances"),
            icon: "dollar",
            active: view === "finances",
          },
          invoicesItem,
          {
            enabled: pages.staffs.enabled,
            label: activeTerms.Members,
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
            href: routes.office(tenantSlug, officeSlug, "dashboard"),
            icon: "overview",
            active: view === "dashboard" || view === "overview",
          },
          {
            enabled: pages.customers.enabled,
            label: activeModuleLabels?.clients?.nav ?? pages.customers.sidebarLabel,
            href: routes.office(tenantSlug, officeSlug, "clients"),
            icon: "users",
            active: view === "clients" || view === "customers",
            dividerBefore: true,
          },
          {
            enabled: pages.files.enabled,
            label: activeModuleLabels?.ops_files?.nav ?? pages.files.sidebarLabel,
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
            enabled: true,
            label: activeModuleLabels?.finances?.nav ?? "Finances",
            href: routes.office(tenantSlug, officeSlug, "finances"),
            icon: "dollar",
            active: view === "finances",
          },
          invoicesItem,
          {
            enabled: pages.staffs.enabled,
            label: activeTerms.Members,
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
      brandHref:
        API_MODE === "http"
          ? routes.office(tenantSlug, officeSlug, defaultOfficeView())
          : routes.tenantLanding(tenantSlug),
      logoImg: null,
      logoText: tenant ? tenant.name.charAt(0).toUpperCase() : "S",
      logoBg: "var(--accent-default)",
      brandName: tenant ? tenant.name : activeTerms.Tenant,
      brandBadge: office ? office.name : activeTerms.Office,
      brandTitle: landingTitle(tenant, tenantDomain),
      picker: {
        label: "",
        value: officeId,
        options: officesInTenant.map((o) => ({ value: o.id, label: o.name })),
        emptyLabel: `No ${activeTerms.offices} created`,
      },
      items: visibleItems,
      footerAction:
        API_MODE !== "http" && isEcommerceOffice
          ? null
          : {
              label: `${activeTerms.Office} Admin Panel →`,
              tooltip: `${activeTerms.Office} Admin`,
              icon: "settings",
              href: routes.officeAdmin(tenantSlug, officeSlug, "overview"),
              confirmKind: "office-admin",
            },
      backHref: routes.office(tenantSlug, officeSlug, defaultOfficeView()),
    };
  }

  if (workspace === "office-admin") {
    const officesInTenant = tenant ? store.getOfficesByTenant(tenant.id) : [];
    const officeName = office ? office.name : activeTerms.Office;
    return {
      brandHome: "tenant",
      brandHref: routes.tenantLanding(tenantSlug),
      logoImg: null,
      logoText: tenant ? tenant.name.charAt(0).toUpperCase() : "S",
      logoBg: "var(--accent-default)",
      brandName: tenant ? tenant.name : activeTerms.Tenant,
      brandBadge: `${officeName} Admin`,
      brandTitle: landingTitle(tenant, tenantDomain),
      picker: {
        label: "",
        value: officeId,
        options: officesInTenant.map((o) => ({ value: o.id, label: o.name })),
        emptyLabel: `No ${activeTerms.offices} created`,
      },
      items: [
        {
          label: "Overview",
          href: routes.officeAdmin(tenantSlug, officeSlug, "overview"),
          icon: "overview",
          active: view === "overview",
        },
        {
          label: "Staffs Management",
          href: routes.officeAdmin(tenantSlug, officeSlug, "staffs-management"),
          icon: "users",
          active: view === "staffs-management" || view === "staff",
          dividerBefore: true,
        },
        {
          label: "Roles",
          href: routes.officeAdmin(tenantSlug, officeSlug, "roles"),
          icon: "shield",
          active: view === "roles" || view === "roles-permissions",
        },
        {
          label: "Delivery Settings",
          href: routes.officeAdmin(tenantSlug, officeSlug, "delivery-settings"),
          icon: "mapPin",
          active: view === "delivery-settings",
          dividerBefore: true,
        },
        {
          label: "Payment Settings",
          href: routes.officeAdmin(tenantSlug, officeSlug, "payment-settings"),
          icon: "dollar",
          active: view === "payment-settings",
        },
      ],
      footerAction: {
        label: `← ${activeTerms.Office} Workspace`,
        tooltip: `${activeTerms.Office} Workspace`,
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
      brandTitle: landingTitle(tenant, tenantDomain),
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
      brandBadge: `${activeTerms.Member} Workspace`,
      brandTitle: landingTitle(tenant, tenantDomain),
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
      brandHref: API_MODE === "http" ? routes.account("hub") : routes.landing(),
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
          label: "Invoice Document",
          href: routes.docs("ui-components/invoice-document"),
          icon: "file",
          active: view === "ui-components/invoice-document" || view === "invoice-document",
        },
        {
          label: "Invoice Paper",
          href: routes.docs("ui-components/invoice-paper"),
          icon: "invoice",
          active: view === "ui-components/invoice-paper" || view === "invoice-paper",
        },
        {
          label: "Database Schema",
          href: routes.docs("database-schema"),
          icon: "layers",
          active: view === "database-schema",
          dividerBefore: true,
        },
      ],
      footerAction: null,
      backHref: routes.docs("ui-components/design-system"),
    };
  }

  // Default: Platform Admin
  return {
    brandHome: "platform",
    brandHref: API_MODE === "http" ? routes.platform("tenants") : routes.landing(),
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
        label: `All ${terms.Tenants}`,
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
      {
        label: "Build coverage",
        href: routes.platform("coverage"),
        icon: "layers",
        active: view === "coverage",
        dividerBefore: true,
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
