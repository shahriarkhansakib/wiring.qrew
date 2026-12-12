import {
  OFFICE_PERMISSION_KEYS,
  type AccessScope,
  type AccessSnapshotDto,
  type PermissionKey,
} from "@/contracts";
import { can, type AccessCheckResult } from "./access";
import type { WorkspaceId } from "./types";

export interface RoutePolicyScopeParams {
  tenantId?: string;
  officeId?: string;
  deptId?: string;
  userId?: string;
}

export type RouteAccessPolicy =
  | { kind: "authenticated" }
  | {
      kind: "permission";
      permissions: readonly PermissionKey[];
      match?: "all" | "any";
      scope: (params: RoutePolicyScopeParams) => AccessScope | null;
      requiredFeature?: string | null;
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
  match: "all" | "any" = "all"
): RouteAccessPolicy {
  return { kind: "permission", permissions, match, scope: officeScope };
}

export const ROUTE_POLICIES: Readonly<
  Partial<Record<WorkspaceId, Readonly<Record<string, RouteAccessPolicy>>>>
> = {
  "qrew-account": {
    hub: AUTHENTICATED_POLICY,
    tenants: AUTHENTICATED_POLICY,
  },
  docs: {
    "ui-components/design-system": AUTHENTICATED_POLICY,
    "design-system": AUTHENTICATED_POLICY,
    "ui-components/table": AUTHENTICATED_POLICY,
    table: AUTHENTICATED_POLICY,
    "api-contracts": AUTHENTICATED_POLICY,
    "database-schema": AUTHENTICATED_POLICY,
  },
  platform: {
    overview: platformPerm(
      [
        "platform:tenants:read",
        "platform:telemetry:read",
        "platform:plans:read",
        "platform:audit:read",
        "platform:access:read",
        "platform:blueprints:read",
        "platform:support:read",
      ],
      "any"
    ),
    tenants: platformPerm(["platform:tenants:read"]),
    archive: platformPerm(["platform:tenants:read_archived"]),
    "platform-access": platformPerm(["platform:access:read"]),
    "permission-access": platformPerm(["platform:permissions:read"]),
    "template-defaults": platformPerm(["platform:blueprints:read"]),
    "templates-defaults": platformPerm(["platform:blueprints:read"]),
    "plans-entitlements": platformPerm(["platform:plans:read"]),
    "usage-analytics": platformPerm(["platform:telemetry:read"]),
    "audit-log": platformPerm(["platform:audit:read"]),
    "audit-logs": platformPerm(["platform:audit:read"]),
    "support-access": platformPerm(["platform:support:read"]),
    "system-health": platformPerm(["platform:telemetry:read"]),
  },
  "super-admin": {
    overview: platformPerm(
      [
        "platform:access:manage",
        "platform:permissions:read",
        "platform:settings:read",
        "platform:themes:manage",
      ],
      "any"
    ),
    "platform-access": platformPerm(["platform:access:manage"]),
    "permission-catalog": platformPerm(["platform:permissions:read"]),
    "platform-settings": platformPerm(["platform:settings:read"]),
    "platform-setting": platformPerm(["platform:settings:read"]),
    "theme-settings": platformPerm(["platform:themes:manage"]),
    "theme-customization": platformPerm(["platform:themes:manage"]),
  },
  tenant: {
    overview: tenantPerm(
      [
        "tenant:organization:read",
        "tenant:branches:read",
        "tenant:staff:read",
        "tenant:roles:read",
        "tenant:workspace:read",
      ],
      "any"
    ),
    offices: tenantPerm(["tenant:branches:read"]),
    members: tenantPerm(["tenant:staff:read"]),
    roles: tenantPerm(["tenant:roles:read"]),
  },
  "tenant-super-admin": {
    overview: tenantPerm(
      [
        "tenant:organization:manage",
        "tenant:billing:manage",
        "tenant:workspace:manage_settings",
        "tenant:organization:read",
      ],
      "any"
    ),
    "plan-and-entitlement": tenantPerm(["tenant:billing:manage"]),
    "qrew-profile": tenantPerm(["tenant:organization:read"]),
    "domain-config": tenantPerm(["tenant:organization:manage"]),
    "company-profile": tenantPerm(["tenant:organization:manage"]),
    setting: tenantPerm(["tenant:workspace:manage_settings"]),
    settings: tenantPerm(["tenant:workspace:manage_settings"]),
  },
  office: {
    dashboard: officePerm(
      [
        OFFICE_PERMISSION_KEYS.settingsRead,
        OFFICE_PERMISSION_KEYS.filesRead,
        OFFICE_PERMISSION_KEYS.clientsRead,
        OFFICE_PERMISSION_KEYS.ecommerceProductsRead,
        OFFICE_PERMISSION_KEYS.ecommerceOrdersRead,
        OFFICE_PERMISSION_KEYS.staffsRead,
      ],
      "any"
    ),
    overview: officePerm(
      [
        OFFICE_PERMISSION_KEYS.settingsRead,
        OFFICE_PERMISSION_KEYS.filesRead,
        OFFICE_PERMISSION_KEYS.clientsRead,
        OFFICE_PERMISSION_KEYS.ecommerceProductsRead,
        OFFICE_PERMISSION_KEYS.ecommerceOrdersRead,
        OFFICE_PERMISSION_KEYS.staffsRead,
      ],
      "any"
    ),
    clients: officePerm(
      [OFFICE_PERMISSION_KEYS.clientsRead, OFFICE_PERMISSION_KEYS.ecommerceCustomersRead],
      "any"
    ),
    files: officePerm([OFFICE_PERMISSION_KEYS.filesRead]),
    financials: officePerm(
      [
        OFFICE_PERMISSION_KEYS.expensesRead,
        OFFICE_PERMISSION_KEYS.requisitionsRead,
        OFFICE_PERMISSION_KEYS.walletsRead,
      ],
      "any"
    ),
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
        "office:invoices:read",
        OFFICE_PERMISSION_KEYS.staffsManage,
        "office:staffs:invite",
      ],
      "any"
    ),
    invoice: officePerm(["office:invoices:read"]),
    "staffs-management": officePerm([OFFICE_PERMISSION_KEYS.staffsManage, "office:staffs:invite"], "any"),
    staff: officePerm([OFFICE_PERMISSION_KEYS.staffsManage, "office:staffs:invite"], "any"),
  },
  "office-config": {
    overview: officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"], "any"),
    "roles-permissions": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    roles: officePerm([OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"], "any"),
    "dashboard-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    "customers-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    "clients-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    "products-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    "inventory-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    "suppliers-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    "orders-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    "files-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    "financials-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    "staffs-config": officePerm(
      [OFFICE_PERMISSION_KEYS.settingsManage, "platform:offices:manage"],
      "any"
    ),
    workflows: officePerm(["office:workflows:read", "platform:offices:manage"], "any"),
    qrewflow: officePerm(["office:workflows:read", "platform:offices:manage"], "any"),
    "invoice-templates": officePerm(
      [OFFICE_PERMISSION_KEYS.invoiceTemplatesRead, "platform:offices:manage"],
      "any"
    ),
  },
  department: {
    overview: { kind: "permission", permissions: ["member:workspace:read"], scope: departmentScope },
    members: { kind: "permission", permissions: ["member:workspace:read"], scope: departmentScope },
    queue: { kind: "permission", permissions: ["member:workspace:read"], scope: departmentScope },
  },
  member: {
    overview: { kind: "permission", permissions: ["member:workspace:read"], scope: memberScope },
  },
};

/**
 * Looks up the access policy for an authenticated workspace + view.
 * Returns `null` when no policy is declared (which `evaluateRoutePolicy` fails closed).
 */
export function getRoutePolicy(
  workspace: WorkspaceId,
  view: string,
  isProfile: boolean = false
): RouteAccessPolicy | null {
  if (isProfile || view === "profile") {
    return AUTHENTICATED_POLICY;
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
  now: Date | number = Date.now()
): AccessCheckResult {
  if (!snapshot) {
    return { allowed: false, reason: "loading" };
  }

  if (!policy) {
    return { allowed: false, reason: "no-grant" };
  }

  if (policy.kind === "authenticated") {
    const nowMs = typeof now === "number" ? now : now.getTime();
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

  const options =
    policy.requiredFeature !== undefined ? { requiredFeature: policy.requiredFeature } : undefined;
  const results = policy.permissions.map((permission) =>
    can(snapshot, permission, targetScope, now, options)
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
