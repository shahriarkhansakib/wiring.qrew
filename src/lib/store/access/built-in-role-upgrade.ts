import { OFFICE_OWNER_ROLE, TENANT_OWNER_ROLE } from "../../built-in-roles";
import { ACCESS_SEED } from "../../seed/access";
import type { PlatformStateData } from "../../types";

/** Built-in role keys Qrew#138 removed; saved browser data may still hold them. */
const REMOVED_KEYS: ReadonlySet<string> = new Set(["tenant_admin", "office_manager", "office_member"]);

/**
 * Upgrades demo data saved before Qrew#138 in place: "Tenant Admin" becomes "Tenant Owner",
 * "Office Manager" becomes "Office Owner", and the other former built-in roles become custom.
 */
export function upgradeBuiltInRoles(data: PlatformStateData): PlatformStateData {
  for (const member of data.tenantMembers ?? []) {
    if (member.tenantRole === "Tenant Admin") member.tenantRole = TENANT_OWNER_ROLE.name;
  }
  for (const staff of data.officeStaff ?? []) {
    if (staff.officeRole === "Office Manager") staff.officeRole = OFFICE_OWNER_ROLE.name;
  }
  for (const role of data.roles?.tenant ?? []) {
    if (role.name === "Tenant Admin") role.name = TENANT_OWNER_ROLE.name;
  }

  const officeRoles = data.roles?.office;
  if (officeRoles?.some((role) => role.key && REMOVED_KEYS.has(role.key))) {
    const owner = (ACCESS_SEED.roles.office ?? []).find((r) => r.key === OFFICE_OWNER_ROLE.key)!;
    data.roles.office = officeRoles.map((role) => {
      if (role.key === "office_manager") return { ...owner, permissions: [...owner.permissions] };
      return role.key && role.key !== OFFICE_OWNER_ROLE.key ? { ...role, isSystem: false } : role;
    });
  }

  const studio = data.tenantStudioRoles;
  if (studio?.some((role) => role.isSystem && REMOVED_KEYS.has(role.key))) {
    const owners = ACCESS_SEED.tenantStudioRoles.filter((r) => r.isSystem);
    data.tenantStudioRoles = [
      ...studio.filter((role) => !(role.isSystem && REMOVED_KEYS.has(role.key))),
      ...owners.map((r) => ({ ...r, permissions: [...r.permissions] })),
    ];
  }
  return data;
}
