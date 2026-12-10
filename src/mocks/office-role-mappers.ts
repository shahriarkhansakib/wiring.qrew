import {
  buildPermissionLookupMaps,
  OFFICE_ROLE_ERROR_CODES as CODES,
  PermissionKeySchema,
  resolveCanonicalPermissionKey,
  UuidV7Schema,
  type OfficeRoleDto,
  type OfficeRoleStaffMemberDto,
} from "@/contracts";
import { ROLE_COLOR_PALETTE } from "@/lib/role-colors";
import type { RoleDefinition } from "@/lib/types";
import type { getMockDb } from "./db";
import { errorResponse } from "./http";
import { resolveOffice } from "./office-state";
import { CANONICAL_PERMISSION_CATALOG } from "./permission-catalog-data";

const ALL_CATALOG_ITEMS = CANONICAL_PERMISSION_CATALOG.scopes.flatMap((scope) =>
  scope.categories.flatMap((cat) => cat.permissions)
);
const CATALOG_LOOKUPS = buildPermissionLookupMaps(ALL_CATALOG_ITEMS);

export function canonicalizeOfficePermissions(permissions: readonly string[]): string[] {
  const resolved = new Set<string>();
  for (const key of permissions) {
    const mapped = resolveCanonicalPermissionKey(key, CATALOG_LOOKUPS.legacyToCanonical);
    if (CATALOG_LOOKUPS.byKey.has(mapped) || PermissionKeySchema.safeParse(mapped).success) {
      resolved.add(mapped);
    }
  }
  return [...resolved];
}

export function toOfficeRoleDto(role: RoleDefinition): OfficeRoleDto {
  const rawColor = (role.color ?? "").trim();
  const color = /^#[0-9a-f]{6}$/i.test(rawColor)
    ? rawColor.toUpperCase()
    : ROLE_COLOR_PALETTE[0].toUpperCase();
  return {
    id: role.id,
    key: role.key ?? role.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
    name: role.name,
    description: role.description,
    scopeType: "office",
    isSystem: Boolean(role.isSystem),
    color,
    tenantId: role.tenantId ?? null,
    officeId: role.officeId ?? null,
    permissions: canonicalizeOfficePermissions(role.permissions),
  };
}

export function buildStaffDto(
  staff: ReturnType<ReturnType<typeof getMockDb>["getOfficeStaff"]>[number],
  tenantRoleByUserId: ReadonlyMap<string, string>
): OfficeRoleStaffMemberDto {
  return {
    userId: staff.userId,
    name: staff.user.name,
    email: staff.user.email,
    officeRole: staff.officeRole,
    tenantRole: tenantRoleByUserId.get(staff.userId) ?? null,
    platformRole: staff.user.platformRole ?? "Platform User",
    status: staff.status ?? "active",
  };
}

export function resolveOfficeRecord(
  db: ReturnType<typeof getMockDb>,
  params: Record<string, unknown>
) {
  const resolved = resolveOffice(db, params);
  if ("response" in resolved) return resolved;
  const officeRecord = db.getOfficeById(resolved.state.officeId);
  if (!officeRecord) {
    return { response: errorResponse(404, CODES.officeNotFound, "Office not found") };
  }
  return { officeRecord };
}

export function parseUuidParam(raw: unknown, field: "roleId" | "userId", label: string) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, CODES.validationError, `Invalid ${label}`, [
        { field, message: `Expected a UUIDv7 ${label}` },
      ]),
    };
  }
  return { id: parsed.data };
}
