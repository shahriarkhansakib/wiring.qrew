import {
  OFFICE_PERMISSION_KEYS,
  type AccessScope,
  type AccessSnapshotDto,
  type OfficeModuleKey,
  type PermissionKey,
} from "@/contracts";
import type { ApiMode } from "@/api/config";
import { can, type AccessCheckResult } from "./access";
import { isRouteAvailableInMode } from "./http-route-availability";
import type { OfficeOperatingMode } from "./office-sections-config";
import type { WorkspaceId } from "./types";

export interface RoutePolicyScopeParams {
  tenantId?: string;
  officeId?: string;
  deptId?: string;
  userId?: string;
  /** How the office works: the `clients` view is Customers in e-commerce mode. */
  officeMode?: OfficeOperatingMode;
}

export type RouteAccessPolicy =
  | { kind: "authenticated" }
  | {
      kind: "permission";
      permissions: readonly PermissionKey[];
      match?: "all" | "any";
      scope: (params: RoutePolicyScopeParams) => AccessScope | null;
      /** Office module(s) the whole route needs, on top of what `can()` derives from each key. */
      requiredModule?: (params: RoutePolicyScopeParams) => string | readonly string[] | null;
    };

const platformScope = (): AccessScope => ({ type: "platform" });

const tenantScope = (params: RoutePolicyScopeParams): AccessScope | null =>
  params.tenantId ? { type: "tenant", tenantId: params.tenantId } : null;

const officeScope = (params: RoutePolicyScopeParams): AccessScope | null =>
  params.tenantId && params.officeId
    ? { type: "office", tenantId: params.tenantId, officeId: params.officeId }
    : null;

const departmentScope = (params: RoutePolicyScopeParams): AccessScope | null =>
  params.tenantId && params.officeId && params.deptId
    ? {
        type: "department",
        tenantId: params.tenantId,
        officeId: params.officeId,
        departmentId: params.deptId,
      }
    : null;

const memberScope = (params: RoutePolicyScopeParams): AccessScope | null =>
  params.userId
    ? {
        type: "member",
        userId: params.userId,
        ...(params.tenantId ? { tenantId: params.tenantId } : {}),
        ...(params.officeId ? { officeId: params.officeId } : {}),
      }
    : null;

const AUTHENTICATED_POLICY: RouteAccessPolicy = { kind: "authenticated" };

function platformPerm(
  permissions: readonly PermissionKey[],
  match: "all" | "any" = "all"
): RouteAccessPolicy {
  return { kind: "permission", permissions, match, scope: platformScope };
}

function tenantPerm(
  permissions: readonly PermissionKey[],
  match: "all" | "any" = "all"
): RouteAccessPolicy {
  return { kind: "permission", permissions, match, scope: tenantScope };
}

function officePerm(
  permissions: readonly PermissionKey[],
  match: "all" | "any" = "all",
  requiredModule?: (params: RoutePolicyScopeParams) => string | readonly string[] | null
): RouteAccessPolicy {
  return { kind: "permission", permissions, match, scope: officeScope, requiredModule };
}

const mod =
  (...keys: [OfficeModuleKey, ...OfficeModuleKey[]]) =>
  (): string | readonly string[] =>
    keys.length === 1 ? keys[0] : keys;

export const ROUTE_POLICIES: Readonly<
  Partial<Record<WorkspaceId, Readonly<Record<string, RouteAccessPolicy>>>>
> = {
  "qrew-account": {
    hub: AUTHENTICATED_POLICY,
  },
  docs: {
    "ui-components/design-system": AUTHENTICATED_POLICY,
    "design-system": AUTHENTICATED_POLICY,
    "ui-components/table": AUTHENTICATED_POLICY,
    table: AUTHENTICATED_POLICY,
    "ui-components/invoice-paper": AUTHENTICATED_POLICY,
    "invoice-paper": AUTHENTICATED_POLICY,
    "database-schema": AUTHENTICATED_POLICY,
  },
  platform: {
    overview: platformPerm(
      [
        "platform.read",
        "platform.tenant.read",
        "platform.plan.read",
        "shared.audit.event.read",
        "platform.member.read",
        "platform.blueprint.read",
        "platform.support.read",
      ],
      "any"
    ),
    tenants: platformPerm(["platform.tenant.read"]),
    archive: platformPerm(["platform.tenant.read_archived"]),
    "platform-access": platformPerm(["platform.member.read"]),
    "permission-access": platformPerm(["platform.permission.read"]),
    "template-defaults": platformPerm(["platform.blueprint.read"]),
    "templates-defaults": platformPerm(["platform.blueprint.read"]),
    "plans-entitlements": platformPerm(["platform.plan.read"]),
    "usage-analytics": platformPerm(["platform.read"]),
    "audit-log": platformPerm(["shared.audit.event.read"]),
    "audit-logs": platformPerm(["shared.audit.event.read"]),
    "support-access": platformPerm(["platform.support.read"]),
    "system-health": platformPerm(["platform.read"]),
    coverage: platformPerm(["platform.read"]),
    "tenant-config": platformPerm(["platform.tenant.module.read"]),
    "office-config": platformPerm(["platform.office.module.read"]),
    "office-module-config": platformPerm(["platform.office.module.read"]),
  },
  "super-admin": {
    overview: platformPerm(
      [
        "platform.member.add",
        "platform.permission.read",
        "platform.setting.read",
        "platform.theme.manage",
      ],
      "any"
    ),
    "platform-access": platformPerm(["platform.member.add"]),
    "permission-catalog": platformPerm(["platform.permission.read"]),
    "platform-settings": platformPerm(["platform.setting.read"]),
    "platform-setting": platformPerm(["platform.setting.read"]),
    "theme-settings": platformPerm(["platform.theme.manage"]),
    "theme-customization": platformPerm(["platform.theme.manage"]),
  },
  tenant: {
    overview: tenantPerm(
      [
        "tenant.read",
        "office.read",
        "tenant.member.read",
        "tenant.role.read",
      ],
      "any"
    ),
    offices: tenantPerm(["office.read"]),
    members: tenantPerm(["tenant.member.read"]),
    roles: tenantPerm(["tenant.role.read"]),
  },
  "tenant-super-admin": {
    overview: tenantPerm(
      [
        "tenant.update",
        "tenant.subscription.change",
        "tenant.read",
      ],
      "any"
    ),
    "plan-and-entitlement": tenantPerm(["tenant.subscription.change"]),
    "qrew-profile": tenantPerm(["tenant.read"]),
    "domain-config": tenantPerm(["tenant.update"]),
    "company-profile": tenantPerm(["tenant.update"]),
    setting: tenantPerm(["tenant.update"]),
    settings: tenantPerm(["tenant.update"]),
  },
  office: {
    dashboard: officePerm(
      [
        OFFICE_PERMISSION_KEYS.settingsRead,
        OFFICE_PERMISSION_KEYS.filesRead,
        OFFICE_PERMISSION_KEYS.clientsRead,
        OFFICE_PERMISSION_KEYS.ecommerceProductsRead,
        OFFICE_PERMISSION_KEYS.ecommerceInventoryRead,
        OFFICE_PERMISSION_KEYS.ecommerceOrdersRead,
        OFFICE_PERMISSION_KEYS.staffsRead,
        "office.finance.ledger.read",
      ],
      "any"
    ),
    overview: officePerm(
      [
        OFFICE_PERMISSION_KEYS.settingsRead,
        OFFICE_PERMISSION_KEYS.filesRead,
        OFFICE_PERMISSION_KEYS.clientsRead,
        OFFICE_PERMISSION_KEYS.ecommerceProductsRead,
        OFFICE_PERMISSION_KEYS.ecommerceInventoryRead,
        OFFICE_PERMISSION_KEYS.ecommerceOrdersRead,
        OFFICE_PERMISSION_KEYS.staffsRead,
        "office.finance.ledger.read",
      ],
      "any"
    ),
    // The e-commerce Clients screen (UI label Customers) needs the `clients` module; logistics Clients does not. Unknown mode needs it.
    clients: officePerm([OFFICE_PERMISSION_KEYS.clientsRead], "all", ({ officeMode }) => (officeMode === "standard" ? null : "clients")),
    files: officePerm([OFFICE_PERMISSION_KEYS.filesRead]),
    finances: officePerm(["office.finance.ledger.read"], "all", mod("finances")),
    invoices: officePerm(["office.invoice.read"], "all", mod("invoices")),
    financials: officePerm(
      [
        OFFICE_PERMISSION_KEYS.expensesRead,
        OFFICE_PERMISSION_KEYS.requisitionsRead,
        OFFICE_PERMISSION_KEYS.walletsRead,
      ],
      "any"
    ),
    wallets: officePerm([OFFICE_PERMISSION_KEYS.walletsRead], "all", mod("wallets")),
    requisitions: officePerm([OFFICE_PERMISSION_KEYS.requisitionsRead], "all", mod("wallets")),
    expenses: officePerm([OFFICE_PERMISSION_KEYS.expensesRead], "all", mod("expenses")),
    staffs: officePerm([OFFICE_PERMISSION_KEYS.staffsRead]),
    staff: officePerm([OFFICE_PERMISSION_KEYS.staffsRead]),
    products: officePerm([OFFICE_PERMISSION_KEYS.ecommerceProductsRead]),
    inventory: officePerm([OFFICE_PERMISSION_KEYS.ecommerceInventoryRead]),
    suppliers: officePerm([OFFICE_PERMISSION_KEYS.ecommerceSuppliersRead]),
    orders: officePerm([OFFICE_PERMISSION_KEYS.ecommerceOrdersRead]),
  },
  "office-admin": {
    overview: officePerm(
      [
        OFFICE_PERMISSION_KEYS.settingsManage,
        "office.invoice.read",
        OFFICE_PERMISSION_KEYS.staffsManage,
        OFFICE_PERMISSION_KEYS.staffsRead,
        "office.member.add",
        "office.role.read",
      ],
      "any"
    ),
    "staffs-management": officePerm(
      [
        OFFICE_PERMISSION_KEYS.staffsManage,
        "office.member.add",
        "office.member.read",
        "office.member.assign_role",
      ],
      "any",
      mod("members")
    ),
    staff: officePerm(
      [
        OFFICE_PERMISSION_KEYS.staffsManage,
        "office.member.add",
        "office.member.read",
        "office.member.assign_role",
      ],
      "any",
      mod("members")
    ),
    roles: officePerm(["office.role.read"], "any"),
    "roles-permissions": officePerm(["office.role.read"], "any"),
    "delivery-settings": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, OFFICE_PERMISSION_KEYS.settingsRead],
      "any"
    ),
    "payment-settings": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, OFFICE_PERMISSION_KEYS.settingsRead],
      "any"
    ),
  },
  "office-config": {
    overview: officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config")),
    "roles-permissions": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "roles")),
    roles: officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "roles")),
    fields: officePerm(["office.custom_field.read", "platform.office.manage"], "any", mod("office_config", "custom_fields")),
    "custom-fields": officePerm(["office.custom_field.read", "platform.office.manage"], "any", mod("office_config", "custom_fields")),
    modules: officePerm(["office.module.read", "platform.office.manage"], "any", mod("office_config")),
    "dashboard-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "dashboard_config")),
    "customers-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "clients")),
    "clients-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "clients")),
    "products-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "products")),
    "inventory-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "inventory")),
    "suppliers-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "suppliers")),
    "orders-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "orders")),
    "finances-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "office.finance.payment_methods.manage", "platform.office.manage"], "any", mod("office_config", "finances")),
    "invoices-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "invoices")),
    "channels-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "channels")),
    "ops-files-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "office.ops.file.stages.configure", "platform.office.manage"], "any", mod("office_config", "ops_files")),
    "files-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "office.ops.file.stages.configure", "platform.office.manage"], "any", mod("office_config", "ops_files")),
    "workspace-tasks-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "workspace_tasks")),
    "wallets-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "wallets")),
    "expenses-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, OFFICE_PERMISSION_KEYS.expenseCategoriesRead, OFFICE_PERMISSION_KEYS.expenseCategoriesManage, "platform.office.manage"], "any", mod("office_config", "expenses")),
    "financials-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config")),
    "staffs-config": officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config")),
    workflows: officePerm(["office.automation.workflow.read", "platform.office.manage"], "any", mod("office_config")),
    qrewflow: officePerm(["office.automation.workflow.read", "platform.office.manage"], "any", mod("office_config")),
    "invoice-templates": officePerm([OFFICE_PERMISSION_KEYS.invoiceTemplatesRead, "platform.office.manage"], "any", mod("office_config", "invoice_templates")),
    theme: officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform.office.manage"], "any", mod("office_config", "theme")),
  },
  department: {
    overview: { kind: "permission", permissions: ["office.workspace.read"], scope: departmentScope },
    members: { kind: "permission", permissions: ["office.workspace.read"], scope: departmentScope },
    queue: { kind: "permission", permissions: ["office.workspace.read"], scope: departmentScope },
  },
  member: {
    overview: { kind: "permission", permissions: ["office.workspace.read"], scope: memberScope },
  },
};

/**
 * Looks up the access policy for an authenticated workspace + view.
 * Returns `null` when no policy is declared (which `evaluateRoutePolicy` fails closed), and also
 * in `http` mode for screens without a Qrew backend (see `http-route-availability.ts`), so the
 * route guard denies them and the sidebar and workspace switcher hide them.
 */
export function getRoutePolicy(
  workspace: WorkspaceId,
  view: string,
  isProfile: boolean = false,
  apiMode?: ApiMode
): RouteAccessPolicy | null {
  if (isProfile || view === "profile") {
    return AUTHENTICATED_POLICY;
  }
  if (!isRouteAvailableInMode(workspace, view, apiMode, isProfile)) {
    return null;
  }
  if (workspace === "docs") {
    return ROUTE_POLICIES.docs?.[view] ?? AUTHENTICATED_POLICY;
  }
  const workspacePolicies = ROUTE_POLICIES[workspace];
  if (!workspacePolicies) return null;
  return workspacePolicies[view] ?? null;
}

/**
 * Evaluates a `RouteAccessPolicy` against an `AccessSnapshotDto` (fail-closed).
 */
export function evaluateRoutePolicy(
  policy: RouteAccessPolicy | null,
  snapshot: AccessSnapshotDto | null | undefined,
  params: RoutePolicyScopeParams,
  now?: Date | number
): AccessCheckResult {
  if (!snapshot) {
    return { allowed: false, reason: "loading" };
  }

  if (!policy) {
    return { allowed: false, reason: "no-grant" };
  }

  const effectiveNow = now ?? Date.now();

  if (policy.kind === "authenticated") {
    const nowMs = typeof effectiveNow === "number" ? effectiveNow : effectiveNow.getTime();
    const expiresMs = Date.parse(snapshot.expiresAt);
    if (Number.isNaN(expiresMs) || nowMs >= expiresMs) {
      return { allowed: false, reason: "expired" };
    }
    return { allowed: true };
  }

  const targetScope = policy.scope(params);
  if (!targetScope || policy.permissions.length === 0) {
    return { allowed: false, reason: "no-grant" };
  }

  const requiredModule = policy.requiredModule?.(params);
  const options = requiredModule ? { requiredModule } : undefined;
  const results = policy.permissions.map((permission) =>
    can(snapshot, permission, targetScope, effectiveNow, options)
  );

  if (policy.match === "any") {
    if (results.some((r) => r.allowed)) {
      return { allowed: true };
    }
    if (results.some((r) => !r.allowed && r.reason === "loading")) {
      return { allowed: false, reason: "loading" };
    }
    if (results.some((r) => !r.allowed && r.reason === "expired")) {
      return { allowed: false, reason: "expired" };
    }
    if (results.some((r) => !r.allowed && r.reason === "not-entitled")) {
      return { allowed: false, reason: "not-entitled" };
    }
    return { allowed: false, reason: "no-grant" };
  }

  const failed = results.find((r) => !r.allowed);
  return failed ?? { allowed: true };
}
