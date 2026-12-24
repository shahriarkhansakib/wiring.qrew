import { HttpResponse, http } from "msw";
import type {
  AccessEntitlement,
  AccessGrant,
  AccessSnapshotDto,
  PermissionScopeType,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { getMockDb } from "../db";
import { getOfficeModuleConfigState } from "../module-config-state";
import { getEnabledOfficeModuleKeys } from "../office-modules-state";
import { moduleOfPermission } from "@/lib/access";
import {
  MOCK_PERMISSIONS,
  ownerPermissionKeys,
  PERMISSION_CATALOG_VERSION,
} from "../permission-catalog-data";

/** What the Wallets switch `ownMoneyOnly` leaves to the Office Owner. */
const OWN_MONEY_WITHHELD: ReadonlySet<string> = new Set([
  "office.wallet.read_all",
  "office.expense.read_all",
]);

const SNAPSHOT_TTL_MS = 15 * 60 * 1000;

function catalogKeys(...scopes: PermissionScopeType[]): string[] {
  return MOCK_PERMISSIONS.filter((item) => scopes.includes(item.scopeType)).map((item) => item.key);
}

/** Self-service keys every member holds in their own department or member scope. */
const MEMBER_KEYS = catalogKeys("office").filter((key) => key.startsWith("office.workspace."));

const OFFICE_ONLY_KEYS = catalogKeys("office", "shared").filter((key) => !MEMBER_KEYS.includes(key));
// The Platform Owner demo persona opens every seeded tenant and office without memberships.
const PLATFORM_ALL_KEYS = [
  ...new Set([...catalogKeys("platform", "tenant", "shared"), ...OFFICE_ONLY_KEYS]),
];
const PLATFORM_ADMIN_MANAGE_KEYS = new Set([
  "platform.member.add",
  "platform.member.assign_role",
  "platform.member.remove",
]);
const PLATFORM_ADMIN_KEYS = PLATFORM_ALL_KEYS.filter(
  (key) => !PLATFORM_ADMIN_MANAGE_KEYS.has(key) && key !== "tenant.delete"
);
const TENANT_OWNER_KEYS = ownerPermissionKeys("tenant");

const TENANT_MANAGER_KEYS = [
  "tenant.read",
  "office.read",
  "tenant.member.read",
  "tenant.role.read",
  "shared.audit.event.read",
];
const TENANT_MEMBER_KEYS = [
  "tenant.read",
  "office.read",
];

const OFFICE_SUPERVISOR_KEYS = [
  "office.settings.read",
  "office.ops.file.read",
  "office.ops.file.update",
  "office.ops.file.create",
  "office.ops.file.advance_stage",
  "office.ops.file.complete",
  "office.ops.file.cancel",
  "office.ops.file.archive",
  "office.client.read",
  "office.client.update",
  "office.client.create",
  "office.client.archive",
  "office.member.read",
  "office.member.add",
  "office.finance.requisition.read",
  "office.finance.requisition.create",
  "office.finance.requisition.update_amount",
  "office.finance.requisition.approve",
  "office.finance.requisition.reject",
  "office.finance.expense.read",
  "office.finance.expense.create",
  "office.finance.expense.void",
  "office.finance.wallet.read",
  "office.wallet.read",
  "office.wallet.read_all",
  "office.expense.read",
  "office.expense.read_all",
  "office.expense.create",
  "office.expense_category.read",
  "office.requisition.read",
  "office.requisition.read_all",
  "office.requisition.create",
  "office.requisition.approve",
  "office.requisition.reject",
  "office.finance.ledger.read",
  "office.invoice_template.read",
  "office.invoice.read",
  "office.invoice.export",
  "office.invoice.general.create",
  "office.invoice.file.create",
  "office.invoice.general.update",
  "office.invoice.file.update",
  "office.invoice.general.issue",
  "office.invoice.file.issue",
  "office.automation.workflow.read",
  "office.automation.workflow.update",
  "office.automation.workflow.create",
  "office.automation.workflow.activate",
  "office.automation.workflow.delete_draft",
  "office.commerce.product.read",
  "office.commerce.variant.read",
  "office.commerce.stock.read",
  "office.commerce.stock.read_movements",
  "office.commerce.order.read",
  "office.commerce.order.create",
];

const OFFICE_STAFF_KEYS = [
  "office.settings.read",
  "office.ops.file.read",
  "office.ops.file.update",
  "office.ops.file.create",
  "office.ops.file.advance_stage",
  "office.client.read",
  "office.member.read",
  "office.finance.requisition.read",
  "office.finance.requisition.create",
  "office.finance.expense.read",
  "office.finance.expense.create",
  "office.finance.wallet.read",
  "office.wallet.read",
  "office.expense.read",
  "office.expense.create",
  "office.expense_category.read",
  "office.requisition.read",
  "office.requisition.create",
  "office.finance.ledger.read",
  "office.invoice_template.read",
  "office.invoice.read",
  "office.invoice.export",
  "office.invoice.general.create",
  "office.invoice.file.create",
  "office.invoice.general.update",
  "office.invoice.file.update",
  "office.automation.workflow.read",
  "office.commerce.product.read",
  "office.commerce.variant.read",
];

function permissionsForPlatformRole(role: string): string[] {
  if (role === "Platform Owner") return PLATFORM_ALL_KEYS;
  if (role === "Platform Admin") return PLATFORM_ADMIN_KEYS;
  return [];
}

// Demo custom roles kept by name; a member with no role (`""`) or an unknown one gets nothing.
function permissionsForTenantRole(role: string): string[] {
  if (role === "Tenant Owner") return TENANT_OWNER_KEYS;
  if (role === "Tenant Manager") return TENANT_MANAGER_KEYS;
  if (role === "Tenant Member") return TENANT_MEMBER_KEYS;
  return [];
}

function permissionsForOfficeRole(role: string): string[] {
  if (role === "") return [];
  if (role === "Office Owner") return ownerPermissionKeys("office");
  if (role === "Office Supervisor") {
    return OFFICE_SUPERVISOR_KEYS;
  }
  return OFFICE_STAFF_KEYS;
}

function resolveTenantMembershipPermissions(
  db: DataStore,
  tenantId: string,
  roleName: string,
  customRoleIds?: readonly string[]
): string[] {
  const studioRoles = db.getTenantStudioRoles(tenantId);
  const normalized = roleName.trim().toLowerCase();
  const matched = studioRoles.find(
    (r) =>
      r.name.trim().toLowerCase() === normalized || r.key.trim().toLowerCase() === normalized
  );
  const basePerms =
    matched && !matched.isSystem && matched.permissions.length > 0
      ? matched.permissions
      : permissionsForTenantRole(roleName);
  if (!customRoleIds?.length) return basePerms;
  const roleById = new Map(studioRoles.map((r) => [r.id, r] as const));
  const extra = customRoleIds.flatMap((id) => roleById.get(id)?.permissions ?? []);
  return [...new Set([...basePerms, ...extra])];
}

function resolveOfficeAssignmentPermissions(
  db: DataStore,
  tenantId: string,
  officeId: string,
  roleName: string,
  customRoleIds?: readonly string[]
): string[] {
  const officeRoles = db.getOfficeRoles(officeId, tenantId);
  const normalized = roleName.trim().toLowerCase();
  const matched = officeRoles.find(
    (r) =>
      r.name.trim().toLowerCase() === normalized ||
      (r.key ?? "").trim().toLowerCase() === normalized
  );
  const basePerms =
    matched && !matched.isSystem ? matched.permissions : permissionsForOfficeRole(roleName);
  if (!customRoleIds?.length) return basePerms;
  const roleById = new Map(officeRoles.map((r) => [r.id, r] as const));
  const extra = customRoleIds.flatMap((id) => roleById.get(id)?.permissions ?? []);
  return [...new Set([...basePerms, ...extra])];
}

/**
 * Computes host-flattened grants and each office's enabled modules from the current mock user.
 * Shared by `GET /api/v1/me/access` and `GET /api/v1/t/:tenantSlug/me/access`.
 */
export function buildAccessSnapshot(db: DataStore): AccessSnapshotDto {
  const current = db.getCurrentUser();
    const grants: AccessGrant[] = [];
    const tenantIds = new Set<string>();

    const platformPermissions = permissionsForPlatformRole(current.platformRole);
    if (platformPermissions.length > 0) {
      grants.push({
        scope: { type: "platform" },
        permissions: platformPermissions,
      });
      for (const tenant of db.data.tenants) {
        tenantIds.add(tenant.id);
      }
    }

    for (const membership of db.data.tenantMembers) {
      if (membership.userId !== current.id || membership.status !== "Active") continue;
      tenantIds.add(membership.tenantId);
      const tenantPermissions = resolveTenantMembershipPermissions(
        db,
        membership.tenantId,
        membership.tenantRole,
        membership.customRoleIds
      );
      // Like Qrew, a scope whose roles grant nothing is omitted.
      if (tenantPermissions.length > 0) {
        grants.push({
          scope: { type: "tenant", tenantId: membership.tenantId },
          permissions: tenantPermissions,
        });
      }
    }

    const activeOffices = db.data.officeStaff.filter(
      (assignment) => assignment.userId === current.id && assignment.status === "Active"
    );
    for (const assignment of activeOffices) {
      tenantIds.add(assignment.tenantId);
      // Like Qrew, a permission whose module the office cannot use is left out.
      const usableModules: ReadonlySet<string> = new Set(
        getEnabledOfficeModuleKeys(db, assignment.tenantId, assignment.officeId)
      );
      const { controls } = getOfficeModuleConfigState(
        db,
        assignment.tenantId,
        assignment.officeId,
        "wallets"
      ).config as { controls?: { ownMoneyOnly?: boolean } };
      const ownMoneyOnly =
        controls?.ownMoneyOnly === true && assignment.officeRole !== "Office Owner";
      const officePermissions = resolveOfficeAssignmentPermissions(
        db,
        assignment.tenantId,
        assignment.officeId,
        assignment.officeRole,
        assignment.customRoleIds
      ).filter((permission) => {
        if (ownMoneyOnly && OWN_MONEY_WITHHELD.has(permission)) return false;
        const moduleKey = moduleOfPermission(permission);
        return !moduleKey || usableModules.has(moduleKey);
      });
      if (officePermissions.length === 0) continue;
      grants.push({
        scope: {
          type: "office",
          tenantId: assignment.tenantId,
          officeId: assignment.officeId,
        },
        permissions: officePermissions,
      });
    }

    for (const deptMember of db.data.departmentMembers) {
      if (deptMember.userId !== current.id) continue;
      const dept = db.data.departments.find((d) => d.id === deptMember.deptId);
      if (!dept) continue;
      const office = db.data.offices.find((o) => o.id === dept.officeId);
      if (!office) continue;
      tenantIds.add(office.tenantId);
      grants.push({
        scope: {
          type: "department",
          tenantId: office.tenantId,
          officeId: office.id,
          departmentId: dept.id,
        },
        permissions: MEMBER_KEYS,
      });
    }

    if (activeOffices.length > 0) {
      for (const assignment of activeOffices) {
        grants.push({
          scope: {
            type: "member",
            tenantId: assignment.tenantId,
            officeId: assignment.officeId,
            userId: current.id,
          },
          permissions: MEMBER_KEYS,
        });
      }
    } else {
      grants.push({
        scope: {
          type: "member",
          userId: current.id,
        },
        permissions: MEMBER_KEYS,
      });
    }

    // Read enabled modules per office from mock state (defaults to `["commerce"]`).
    const entitlements: AccessEntitlement[] = db.data.offices
      .filter((office) => tenantIds.has(office.tenantId))
      .map((office) => ({
        tenantId: office.tenantId,
        officeId: office.id,
        modules: getEnabledOfficeModuleKeys(db, office.tenantId, office.id),
      }));

    const now = new Date();
    const snapshot: AccessSnapshotDto = {
      catalogVersion: PERMISSION_CATALOG_VERSION,
      subject: {
        userId: current.id,
        email: current.email,
        name: current.name,
      },
      grants,
      entitlements,
      issuedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + SNAPSHOT_TTL_MS).toISOString(),
    };

  return snapshot;
}

export const accessHandlers = [
  http.get("*/api/v1/me/access", () => {
    const db = getMockDb();
    return HttpResponse.json(buildAccessSnapshot(db));
  }),
];
