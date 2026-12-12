import { HttpResponse, http } from "msw";
import {
  OFFICE_PERMISSION_KEYS,
  PERMISSION_CATALOG_VERSION,
  type AccessEntitlement,
  type AccessGrant,
  type AccessSnapshotDto,
  type PermissionCatalogItemDto,
} from "@/contracts";
import { getMockDb } from "../db";
import { CANONICAL_PERMISSION_CATALOG } from "../permission-catalog-data";

const SNAPSHOT_TTL_MS = 15 * 60 * 1000;

function catalogItemsForScope(scopeId: "platform" | "tenant" | "office"): PermissionCatalogItemDto[] {
  const scope = CANONICAL_PERMISSION_CATALOG.scopes.find((s) => s.id === scopeId);
  if (!scope) return [];
  return scope.categories.flatMap((category) => category.permissions);
}

const PLATFORM_ITEMS = catalogItemsForScope("platform");
const TENANT_ITEMS = catalogItemsForScope("tenant");
const OFFICE_ITEMS = catalogItemsForScope("office");

const PLATFORM_ALL_KEYS = PLATFORM_ITEMS.map((item) => item.key);
const PLATFORM_ADMIN_KEYS = PLATFORM_ITEMS.filter((item) => item.type !== "danger").map(
  (item) => item.key
);

const TENANT_ALL_KEYS = TENANT_ITEMS.map((item) => item.key);
const OFFICE_ONLY_KEYS = OFFICE_ITEMS.filter((item) => item.key.startsWith("office:")).map(
  (item) => item.key
);
const MEMBER_KEYS = OFFICE_ITEMS.filter((item) => item.key.startsWith("member:")).map(
  (item) => item.key
);

const TENANT_ADMIN_KEYS = [...TENANT_ALL_KEYS, ...OFFICE_ONLY_KEYS];
const TENANT_MANAGER_KEYS = [
  "tenant:organization:read",
  "tenant:organization:read_details",
  "tenant:branches:read",
  "tenant:branches:read_details",
  "tenant:branches:manage",
  "tenant:staff:read",
  "tenant:staff:read_details",
  "tenant:staff:assign_office",
  "tenant:roles:read",
  "tenant:workspace:read",
  "tenant:audit:read",
];
const TENANT_MEMBER_KEYS = [
  "tenant:organization:read",
  "tenant:branches:read",
  "tenant:workspace:read",
];

const OFFICE_SUPERVISOR_KEYS = [
  OFFICE_PERMISSION_KEYS.settingsRead,
  OFFICE_PERMISSION_KEYS.filesRead,
  "office:files:read_details",
  "office:files:read_archived",
  OFFICE_PERMISSION_KEYS.filesManage,
  OFFICE_PERMISSION_KEYS.filesStageAdvance,
  OFFICE_PERMISSION_KEYS.filesArchive,
  OFFICE_PERMISSION_KEYS.clientsRead,
  "office:clients:read_details",
  OFFICE_PERMISSION_KEYS.clientsManage,
  OFFICE_PERMISSION_KEYS.clientsArchive,
  OFFICE_PERMISSION_KEYS.staffsRead,
  "office:staffs:read_details",
  "office:staffs:invite",
  OFFICE_PERMISSION_KEYS.requisitionsRead,
  OFFICE_PERMISSION_KEYS.requisitionsCreate,
  OFFICE_PERMISSION_KEYS.requisitionsUpdateAmount,
  OFFICE_PERMISSION_KEYS.requisitionsApprove,
  OFFICE_PERMISSION_KEYS.requisitionsReject,
  OFFICE_PERMISSION_KEYS.expensesRead,
  "office:expenses:read_details",
  OFFICE_PERMISSION_KEYS.expensesCreate,
  OFFICE_PERMISSION_KEYS.expensesArchive,
  OFFICE_PERMISSION_KEYS.walletsRead,
  OFFICE_PERMISSION_KEYS.invoiceTemplatesRead,
  "office:invoices:read",
  "office:invoices:read_details",
  "office:invoices:create_draft",
  "office:invoices:fill_values",
  "office:invoices:edit_line_labels",
  "office:invoices:manage_optional_rows",
  "office:invoices:finalize",
  "office:workflows:read",
  "office:workflows:read_details",
  "office:workflows:manage",
  OFFICE_PERMISSION_KEYS.ecommerceProductsRead,
  "office:ecommerce:products:read_details",
  OFFICE_PERMISSION_KEYS.ecommerceInventoryRead,
  OFFICE_PERMISSION_KEYS.ecommerceOrdersRead,
  OFFICE_PERMISSION_KEYS.ecommerceOrdersCreate,
];

const OFFICE_STAFF_KEYS = [
  OFFICE_PERMISSION_KEYS.settingsRead,
  OFFICE_PERMISSION_KEYS.filesRead,
  "office:files:read_details",
  OFFICE_PERMISSION_KEYS.filesManage,
  OFFICE_PERMISSION_KEYS.filesStageAdvance,
  OFFICE_PERMISSION_KEYS.clientsRead,
  "office:clients:read_details",
  OFFICE_PERMISSION_KEYS.staffsRead,
  OFFICE_PERMISSION_KEYS.requisitionsRead,
  OFFICE_PERMISSION_KEYS.requisitionsCreate,
  OFFICE_PERMISSION_KEYS.expensesRead,
  OFFICE_PERMISSION_KEYS.expensesCreate,
  OFFICE_PERMISSION_KEYS.walletsRead,
  OFFICE_PERMISSION_KEYS.invoiceTemplatesRead,
  "office:invoices:read",
  "office:invoices:create_draft",
  "office:invoices:fill_values",
  "office:workflows:read",
  OFFICE_PERMISSION_KEYS.ecommerceProductsRead,
];

function permissionsForPlatformRole(role: string): string[] {
  if (role === "Platform Owner") return PLATFORM_ALL_KEYS;
  if (role === "Platform Admin") return PLATFORM_ADMIN_KEYS;
  return [];
}

function permissionsForTenantRole(role: string): string[] {
  if (role === "Tenant Admin" || role === "Tenant Owner") return TENANT_ADMIN_KEYS;
  if (role === "Tenant Manager") return TENANT_MANAGER_KEYS;
  return TENANT_MEMBER_KEYS;
}

function permissionsForOfficeRole(role: string): string[] {
  if (role === "Office Manager") return OFFICE_ONLY_KEYS;
  if (role === "Office Supervisor" || role === "Operations Lead" || role === "Depot Supervisor") {
    return OFFICE_SUPERVISOR_KEYS;
  }
  return OFFICE_STAFF_KEYS;
}

/**
 * Mock handler for `GET /api/v1/me/access`.
 * Computes host-flattened canonical grants and tenant plan entitlements from the current mock user.
 */
export const accessHandlers = [
  http.get("*/api/v1/me/access", () => {
    const db = getMockDb();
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
      grants.push({
        scope: { type: "tenant", tenantId: membership.tenantId },
        permissions: permissionsForTenantRole(membership.tenantRole),
      });
    }

    const activeOffices = db.data.officeStaff.filter(
      (assignment) => assignment.userId === current.id && assignment.status === "Active"
    );
    for (const assignment of activeOffices) {
      tenantIds.add(assignment.tenantId);
      grants.push({
        scope: {
          type: "office",
          tenantId: assignment.tenantId,
          officeId: assignment.officeId,
        },
        permissions: permissionsForOfficeRole(assignment.officeRole),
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

    const entitlements: AccessEntitlement[] = [];
    for (const tenantId of tenantIds) {
      const tenant = db.data.tenants.find((t) => t.id === tenantId);
      if (!tenant) continue;
      const plan = (db.data.subscriptionPlans ?? []).find(
        (p) => p.key.toLowerCase() === tenant.plan.toLowerCase()
      );
      entitlements.push({
        tenantId: tenant.id,
        planKey: plan?.key ?? tenant.plan,
        features: plan
          ? plan.entitlements.filter((ent) => ent.included).map((ent) => ent.name)
          : [],
      });
    }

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

    return HttpResponse.json(snapshot);
  }),
];
