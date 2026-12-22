import {
  RoleScopeTypeSchema,
  UuidV7Schema,
  type AttachedRoleDto,
  type OfficeAssignmentDto,
  type RoleDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { can } from "@/lib/access";
import { buildAccessSnapshot } from "./handlers/access";
import { getOfficeAdminRoleManagement } from "./office-modules-state";
import type { Office, OfficeStaff, RoleDefinition, TenantMember, TenantStudioRole } from "@/lib/types";
import { errorResponse } from "./http";
import { toIsoTimestamp } from "./mappers";
import { OFFICE_OWNER_ROLE, TENANT_OWNER_ROLE } from "@/lib/built-in-roles";
import {
  findInvalidRolePermissions,
  knownPermissions,
  ownerPermissionKeys,
} from "./permission-catalog-data";

export function toOfficeRoleDto(role: RoleDefinition): RoleDto {
  return {
    id: role.id,
    tenantId: role.tenantId ?? null,
    officeId: role.officeId ?? null,
    scopeType: "office",
    key: role.key ?? role.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
    name: role.name,
    isSystem: Boolean(role.isSystem),
    permissions: rolePermissions(role),
    createdAt: toIsoTimestamp(undefined),
  };
}

export function toAttachedRoleDto(role: {
  readonly id: string;
  readonly key?: string;
  readonly name: string;
  readonly scopeType?: string;
  readonly officeId?: string | null;
}): AttachedRoleDto {
  return {
    id: role.id,
    key: role.key ?? role.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
    name: role.name,
    scopeType: role.scopeType === "office" ? "office" : "tenant",
    officeId: role.officeId ?? null,
  };
}

export function resolveTenantAndOffice(
  db: DataStore,
  params: Record<string, unknown>
):
  | { readonly tenantId: string; readonly officeRecord: Office }
  | { readonly response: Response } {
  const parsedTenant = UuidV7Schema.safeParse(params.tenantId);
  if (!parsedTenant.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid tenant id", [
        { field: "tenantId", message: "Expected a UUIDv7 tenant id" },
      ]),
    };
  }
  const tenant = db.getTenantById(parsedTenant.data);
  if (!tenant) {
    return { response: errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found") };
  }

  const parsedOffice = UuidV7Schema.safeParse(params.officeId);
  if (!parsedOffice.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid office id", [
        { field: "officeId", message: "Expected a UUIDv7 office id" },
      ]),
    };
  }
  const officeRecord = db.getOfficeById(parsedOffice.data);
  if (!officeRecord || officeRecord.tenantId !== tenant.id) {
    return { response: errorResponse(404, "OFFICE_NOT_FOUND", "Office not found") };
  }

  return { tenantId: tenant.id, officeRecord };
}

export function parseUuidParam(
  raw: unknown,
  field: "roleId" | "assignmentId" | "membershipId",
  label: string
) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", `Invalid ${label}`, [
        { field, message: `Expected a UUIDv7 ${label}` },
      ]),
    };
  }
  return { id: parsed.data };
}

export function validateRolePermissionKeys(
  permissions: readonly string[],
  scopeType: "tenant" | "office"
): Response | null {
  const { unknown, ownerOnly, ineligible } = findInvalidRolePermissions(permissions, scopeType);
  const refuse = (status: number, code: string, message: string) =>
    errorResponse(status, code, message, [{ field: "permissions", message }]);
  if (unknown.length > 0) {
    return refuse(422, "VALIDATION_ERROR", `Unknown permission keys: ${unknown.join(", ")}`);
  }
  if (ownerOnly.length > 0) {
    return refuse(403, "PERMISSION_OWNER_ONLY", `Owner-only permissions cannot be granted: ${ownerOnly.join(", ")}`);
  }
  if (ineligible.length > 0) {
    return refuse(403, "PERMISSION_SCOPE_INELIGIBLE", `Not eligible for ${scopeType} scope: ${ineligible.join(", ")}`);
  }
  return null;
}

/** The built-in owner roles hold every key of their scope, so new catalog keys are included. */
function rolePermissions(role: {
  readonly isSystem?: boolean;
  readonly key?: string;
  readonly permissions: readonly string[];
}): string[] {
  if (role.isSystem && role.key === TENANT_OWNER_ROLE.key) return ownerPermissionKeys("tenant");
  if (role.isSystem && role.key === OFFICE_OWNER_ROLE.key) return ownerPermissionKeys("office");
  return knownPermissions(role.permissions);
}

/** The role a stored role name or key refers to; `undefined` for no role (`""`) or an unknown one. */
export function findRoleByName<T extends { readonly name: string; readonly key?: string }>(
  roles: readonly T[],
  roleName: string
): T | undefined {
  const normalized = roleName.trim().toLowerCase();
  if (!normalized) return undefined;
  return roles.find(
    (r) =>
      r.name.trim().toLowerCase() === normalized ||
      (r.key ?? "").trim().toLowerCase() === normalized
  );
}

export function isOwnerRole(role: { readonly isSystem?: boolean; readonly key?: string } | undefined) {
  return Boolean(
    role?.isSystem && (role.key === TENANT_OWNER_ROLE.key || role.key === OFFICE_OWNER_ROLE.key)
  );
}

export const ownerRoleAssignmentRefusal = () =>
  errorResponse(
    403,
    "OWNER_ROLE_ASSIGNMENT_FORBIDDEN",
    "Owner roles are given only through the ownership workflow."
  );

export function buildOfficeAssignmentDto(
  db: DataStore,
  office: Office,
  staff: OfficeStaff,
  roles: readonly RoleDefinition[],
  tenantMembers: readonly TenantMember[]
): OfficeAssignmentDto {
  const user = db.data.users.find((u) => u.id === staff.userId);
  const membership = tenantMembers.find((m) => m.userId === staff.userId);
  const role = findRoleByName(roles, staff.officeRole);
  const roleById = new Map(roles.map((r) => [r.id, r] as const));
  const customRoles: AttachedRoleDto[] = (staff.customRoleIds ?? [])
    .map((id) => roleById.get(id))
    .filter((r): r is RoleDefinition => Boolean(r && !r.isSystem))
    .map(toAttachedRoleDto);

  return {
    id: staff.id,
    tenantId: office.tenantId,
    officeId: office.id,
    officeName: office.name,
    officeSlug: office.slug,
    membershipId: membership?.id ?? staff.id,
    userId: staff.userId,
    userName: user?.name ?? "Unknown User",
    userEmail: user?.email ?? "unknown@qrew.demo",
    roleId: role?.id ?? null,
    roleKey: role ? (role.key ?? role.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")) : null,
    roleName: role?.name ?? null,
    customRoles,
    status: staff.status.toLowerCase() === "revoked" ? "revoked" : "active",
    createdAt: toIsoTimestamp(staff.assignedAt),
  };
}

export function toTenantStudioRoleDto(role: TenantStudioRole): RoleDto {
  return {
    id: role.id,
    tenantId: role.tenantId,
    officeId: role.officeId,
    scopeType: RoleScopeTypeSchema.parse(role.scopeType),
    key: role.key,
    name: role.name,
    isSystem: role.isSystem,
    permissions: rolePermissions(role),
    createdAt: toIsoTimestamp(role.createdAt),
  };
}

export function resolveTenantRecord(db: DataStore, rawTenantId: unknown) {
  const parsedId = UuidV7Schema.safeParse(rawTenantId);
  if (!parsedId.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid tenant id", [
        { field: "tenantId", message: "Expected a UUIDv7 tenant id" },
      ]),
    };
  }
  const tenant = db.getTenantById(parsedId.data);
  if (!tenant) {
    return { response: errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found") };
  }
  return { tenantId: tenant.id };
}

export function isTenantRoleInUse(db: DataStore, tenantId: string, role: TenantStudioRole): boolean {
  const normalized = role.name.trim().toLowerCase();
  const members = db.data.tenantMembers.filter((m) => m.tenantId === tenantId);
  if (
    members.some(
      (m) =>
        m.tenantRole.trim().toLowerCase() === normalized ||
        (m.customRoleIds ?? []).includes(role.id)
    )
  ) {
    return true;
  }
  return db.getOfficesByTenant(tenantId).some((office) =>
    db.data.officeStaff
      .filter((s) => s.officeId === office.id && s.status.toLowerCase() !== "revoked")
      .some(
        (s) =>
          s.officeRole.trim().toLowerCase() === normalized ||
          (s.customRoleIds ?? []).includes(role.id)
      )
  );
}

export function buildMemberCustomRoles(
  db: DataStore,
  tenantId: string,
  customRoleIds: readonly string[] | undefined
): AttachedRoleDto[] {
  if (!customRoleIds?.length) return [];
  const roleById = new Map(db.getTenantStudioRoles(tenantId).map((r) => [r.id, r] as const));
  return customRoleIds
    .map((id) => roleById.get(id))
    .filter((r): r is TenantStudioRole => Boolean(r && !r.isSystem))
    .map(toAttachedRoleDto);
}

export function buildAssignmentCustomRoles(
  roles: readonly RoleDefinition[],
  customRoleIds: readonly string[] | undefined
): AttachedRoleDto[] {
  if (!customRoleIds?.length) return [];
  const byId = new Map(roles.map((r) => [r.id, r] as const));
  return customRoleIds
    .map((id) => byId.get(id))
    .filter((r): r is RoleDefinition => Boolean(r && !r.isSystem))
    .map(toAttachedRoleDto);
}

export function requireOfficeRoleWriteAllowed(
  db: DataStore,
  tenantId: string,
  officeId: string
) {
  if (getOfficeAdminRoleManagement(db, tenantId, officeId)) {
    return null;
  }
  const snapshot = buildAccessSnapshot(db);
  const hasConfigSettingsUpdate = can(
    snapshot,
    "office.settings.update",
    { type: "office", tenantId, officeId },
    undefined,
    { requiredModule: null }
  ).allowed;
  if (!hasConfigSettingsUpdate) {
    return errorResponse(
      403,
      "ROLE_MANAGEMENT_DISABLED",
      "Office Admin role management is disabled for this office."
    );
  }
  return null;
}

export function isActiveTenantOwnerMember(member: {
  tenantRole: string;
  status?: string | null;
}): boolean {
  const lower = member.tenantRole.trim().toLowerCase();
  return (
    lower === "tenant owner" &&
    (member.status ?? "Active").trim().toLowerCase() === "active"
  );
}

/** Whether the mock caller may manage a Tenant Owner (Qrew: another Tenant Owner only). */
export function actsAsTenantOwner(db: DataStore, tenantId: string): boolean {
  const user = db.getCurrentUser();
  if (user.platformRole === "Platform Owner" || user.platformRole === "Platform Admin") return true;
  return db
    .getTenantMembers(tenantId)
    .some((m) => m.userId === user.id && isActiveTenantOwnerMember(m));
}

export function ownerProtectionRefusal() {
  return errorResponse(403, "OWNER_PROTECTION_DENIED", "Only a Tenant Owner can change a Tenant Owner");
}
