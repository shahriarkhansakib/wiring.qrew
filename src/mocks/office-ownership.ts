import type { OfficeOwnerDto } from "@/contracts";
import { OFFICE_OWNER_ROLE } from "@/lib/built-in-roles";
import type { DataStore } from "@/lib/data-store";
import type { OfficeStaff } from "@/lib/types";
import { errorResponse } from "./http";

/** Office ownership as the mock stores it: an active assignment holding the built-in owner role. */
export function isOfficeOwnerStaff(staff: Pick<OfficeStaff, "officeRole" | "status">): boolean {
  const role = staff.officeRole.trim().toLowerCase();
  return (
    staff.status.toLowerCase() !== "revoked" &&
    (role === OFFICE_OWNER_ROLE.key || role === OFFICE_OWNER_ROLE.name.toLowerCase())
  );
}

export function findOfficeOwnerStaff(db: DataStore, officeId: string): OfficeStaff | undefined {
  return db.data.officeStaff.find((s) => s.officeId === officeId && isOfficeOwnerStaff(s));
}

export function officeOwnerDto(db: DataStore, officeId: string): OfficeOwnerDto | null {
  const staff = findOfficeOwnerStaff(db, officeId);
  if (!staff) return null;
  const office = db.getOfficeById(officeId);
  const membership = db.data.tenantMembers.find(
    (m) => m.tenantId === office?.tenantId && m.userId === staff.userId
  );
  const user = db.data.users.find((u) => u.id === staff.userId);
  if (!membership || !user) return null;
  return { membershipId: membership.id, name: user.name, email: user.email };
}

/** Whether this user owns any office of the tenant, archived ones included. */
export function ownsAnyOffice(db: DataStore, tenantId: string, userId: string): boolean {
  return db
    .getOfficesByTenant(tenantId)
    .some((office) => findOfficeOwnerStaff(db, office.id)?.userId === userId);
}

export const officeOwnerProtectedRefusal = () =>
  errorResponse(
    409,
    "OFFICE_OWNER_PROTECTED",
    "This person owns an office. Move its ownership first."
  );

/** The owner's assignment keeps its role and stays active until ownership moves. */
export function refuseOwnerChange(
  staff: OfficeStaff,
  change: { readonly roleId?: string | null; readonly status?: string }
) {
  const touches = change.roleId !== undefined || change.status === "revoked";
  return touches && isOfficeOwnerStaff(staff) ? officeOwnerProtectedRefusal() : null;
}

/** Makes the user the only owner; the previous owner stays an office member without a role. */
export function moveOfficeOwnership(db: DataStore, officeId: string, userId: string): void {
  const current = findOfficeOwnerStaff(db, officeId);
  if (current?.userId === userId) return;
  if (current) {
    current.officeRole = "";
    current.customRoleIds = [];
  }
  let target = db.data.officeStaff.find((s) => s.officeId === officeId && s.userId === userId);
  if (!target) {
    const added = db.addOfficeStaff(officeId, { userId, officeRole: OFFICE_OWNER_ROLE.name });
    target = db.data.officeStaff.find((s) => s.id === added.id)!;
  }
  target.officeRole = OFFICE_OWNER_ROLE.name;
  target.status = "Active";
  db.save();
}
