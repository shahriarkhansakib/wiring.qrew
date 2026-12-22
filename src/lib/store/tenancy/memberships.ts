import type {
  OfficeStaff,
  OfficeStaffWithUser,
  TenantMember,
  TenantMemberWithUser,
  User,
} from "../../types/tenancy";
import { uuidV7 } from "../../uuid-v7";
import type { StoreContext } from "../context";

export function getTenantMembers(ctx: StoreContext, tenantId?: string | null): TenantMemberWithUser[] {
  return ctx.data.tenantMembers
    .filter((tm) => tm.tenantId === tenantId)
    .map((tm) => {
      const user = ctx.data.users.find((u) => u.id === tm.userId);
      return {
        ...tm,
        user: user || { id: tm.userId, name: "Unknown User", email: "unknown@qrew.io" },
      };
    });
}

export function addTenantMember(
  ctx: StoreContext,
  tenantId: string,
  { userId, name, email, tenantRole }: { userId?: string; name?: string; email?: string; tenantRole?: string },
): TenantMemberWithUser {
  const tenant = ctx.data.tenants.find((t) => t.id === tenantId);
  if (!tenant) throw new Error("Tenant not found");

  let user: User | undefined;
  if (userId) {
    user = ctx.data.users.find((u) => u.id === userId);
  } else if (email) {
    user = ctx.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      user = {
        id: uuidV7(),
        name: name || email.split("@")[0],
        email,
        platformRole: "Platform User",
        status: "Active",
        createdAt: new Date().toISOString().split("T")[0],
      };
      ctx.data.users.push(user);
    }
  }

  if (!user) throw new Error("User selection or valid email is required.");

  if (user.platformRole === "Platform Owner" && (tenantRole === "Tenant Owner" || tenantRole === undefined)) {
    throw new Error(
      `Business Rule Violation: "${user.name}" is a Platform Owner. A Platform Owner cannot be assigned as a Tenant Owner.`,
    );
  }

  const existing = ctx.data.tenantMembers.find((m) => m.tenantId === tenantId && m.userId === user.id);
  if (existing) {
    throw new Error(`"${user.name}" is already a member of this tenant.`);
  }

  const newMember: TenantMember = {
    id: uuidV7(),
    tenantId,
    userId: user.id,
    tenantRole: tenantRole ?? "Tenant Member",
    status: "Active",
    joinedAt: new Date().toISOString().split("T")[0],
  };

  ctx.data.tenantMembers.push(newMember);

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "ADD_MEMBER",
    "Tenant Member",
    tenantId,
    `Added "${user.name}" as ${newMember.tenantRole} to tenant "${tenant.name}"`,
  );

  ctx.save();
  return { ...newMember, user };
}

export function updateTenantMemberRole(
  ctx: StoreContext,
  tenantId: string,
  userId: string,
  newRole: string,
): TenantMember {
  const member = ctx.data.tenantMembers.find((m) => m.tenantId === tenantId && m.userId === userId);
  if (!member) throw new Error("Tenant membership not found.");

  const user = ctx.data.users.find((u) => u.id === userId);
  if (user && user.platformRole === "Platform Owner" && newRole === "Tenant Owner") {
    throw new Error(
      `Business Rule Violation: "${user.name}" is a Platform Owner and cannot hold the Tenant Owner role.`,
    );
  }

  const tenant = ctx.data.tenants.find((t) => t.id === tenantId);
  const oldRole = member.tenantRole;
  member.tenantRole = newRole;

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "ASSIGN_ROLE",
    "Tenant Member",
    tenantId,
    `Changed role of "${user ? user.name : userId}" from "${oldRole}" to "${newRole}" in tenant "${tenant ? tenant.name : tenantId}"`,
  );

  ctx.save();
  return member;
}

export function removeTenantMember(ctx: StoreContext, tenantId: string, userId: string): boolean {
  const memberIndex = ctx.data.tenantMembers.findIndex((m) => m.tenantId === tenantId && m.userId === userId);
  if (memberIndex === -1) throw new Error("Tenant member not found.");

  const user = ctx.data.users.find((u) => u.id === userId);
  const tenant = ctx.data.tenants.find((t) => t.id === tenantId);

  const tenantOffices = ctx.data.offices.filter((o) => o.tenantId === tenantId).map((o) => o.id);
  ctx.data.officeStaff = ctx.data.officeStaff.filter(
    (os) => !(tenantOffices.includes(os.officeId) && os.userId === userId),
  );

  ctx.data.tenantMembers.splice(memberIndex, 1);

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "DELETE",
    "Tenant Member",
    tenantId,
    `Removed "${user ? user.name : userId}" from tenant "${tenant ? tenant.name : tenantId}" and associated offices`,
  );

  ctx.save();
  return true;
}

export function getOfficeStaff(ctx: StoreContext, officeId: string): OfficeStaffWithUser[] {
  return ctx.data.officeStaff
    .filter((os) => os.officeId === officeId)
    .map((os) => {
      const user = ctx.data.users.find((u) => u.id === os.userId);
      return {
        ...os,
        user: user || { id: os.userId, name: "Unknown User", email: "unknown@qrew.io" },
      };
    });
}

export function getEligibleUsersForOffice(ctx: StoreContext, officeId: string) {
  const office = ctx.data.offices.find((o) => o.id === officeId);
  if (!office) return [];

  const tenantMembers = getTenantMembers(ctx, office.tenantId);
  const existingStaffUserIds = ctx.data.officeStaff
    .filter((os) => os.officeId === officeId)
    .map((os) => os.userId);

  return tenantMembers
    .filter((tm) => !existingStaffUserIds.includes(tm.userId))
    .map((tm) => ({
      userId: tm.userId,
      name: tm.user.name,
      email: tm.user.email,
      tenantRole: tm.tenantRole,
    }));
}

export function addOfficeStaff(
  ctx: StoreContext,
  officeId: string,
  { userId, name, email, officeRole }: { userId?: string; name?: string; email?: string; officeRole?: string },
): OfficeStaffWithUser {
  const office = ctx.data.offices.find((o) => o.id === officeId);
  if (!office) throw new Error("Office not found");

  let user: User | undefined;
  if (userId) {
    user = ctx.data.users.find((u) => u.id === userId);
  } else if (name && name.trim()) {
    const cleanName = name.trim();
    user = ctx.data.users.find((u) => u.name.toLowerCase() === cleanName.toLowerCase());
    if (!user) {
      const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, ".");
      const tenant = ctx.data.tenants.find((t) => t.id === office.tenantId);
      const domain = tenant ? tenant.name.toLowerCase().replace(/[^a-z0-9]/g, "") : "qrew";
      user = {
        id: uuidV7(),
        name: cleanName,
        email: email || `${slug}@${domain}.io`,
        platformRole: "Platform User",
        status: "Active",
        createdAt: new Date().toISOString().split("T")[0],
      };
      ctx.data.users.push(user);
    }
  }

  if (!user) {
    throw new Error("Staff name is required.");
  }

  if (user.platformRole === "Platform Owner") {
    throw new Error(
      `Business Rule Violation: "${user.name}" holds a Platform Owner principal and cannot be assigned customer office roles (ADR-0006).`,
    );
  }

  const isTenantMember = ctx.data.tenantMembers.some(
    (tm) => tm.tenantId === office.tenantId && tm.userId === user.id,
  );

  if (!isTenantMember) {
    ctx.data.tenantMembers.push({
      id: uuidV7(),
      tenantId: office.tenantId,
      userId: user.id,
      tenantRole: "Tenant Member",
      status: "Active",
      joinedAt: new Date().toISOString().split("T")[0],
    });
  }

  const existing = ctx.data.officeStaff.find((os) => os.officeId === officeId && os.userId === user.id);
  if (existing) {
    throw new Error(`"${user.name}" is already assigned as staff in this office.`);
  }

  const newStaff: OfficeStaff = {
    id: uuidV7(),
    officeId,
    tenantId: office.tenantId,
    userId: user.id,
    officeRole: officeRole || "Office Staff",
    status: "Active",
    assignedAt: new Date().toISOString().split("T")[0],
  };

  ctx.data.officeStaff.push(newStaff);

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "ASSIGN_ROLE",
    "Office Staff",
    officeId,
    `Assigned "${user.name}" as ${newStaff.officeRole} in office "${office.name}"`,
  );

  ctx.save();
  return { ...newStaff, user };
}

export function updateOfficeStaffRole(
  ctx: StoreContext,
  officeId: string,
  userId: string,
  newRole: string,
): OfficeStaff {
  const staff = ctx.data.officeStaff.find((s) => s.officeId === officeId && s.userId === userId);
  if (!staff) throw new Error("Staff member not found in this office.");

  const user = ctx.data.users.find((u) => u.id === userId);
  const office = ctx.data.offices.find((o) => o.id === officeId);
  const oldRole = staff.officeRole;
  staff.officeRole = newRole;

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "ASSIGN_ROLE",
    "Office Staff",
    officeId,
    `Changed office role of "${user ? user.name : userId}" from "${oldRole}" to "${newRole}" at "${office ? office.name : officeId}"`,
  );

  ctx.save();
  return staff;
}

export function removeOfficeStaff(ctx: StoreContext, officeId: string, userId: string): boolean {
  const index = ctx.data.officeStaff.findIndex((s) => s.officeId === officeId && s.userId === userId);
  if (index === -1) throw new Error("Staff record not found.");

  const user = ctx.data.users.find((u) => u.id === userId);
  const office = ctx.data.offices.find((o) => o.id === officeId);

  ctx.data.officeStaff.splice(index, 1);

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "DELETE",
    "Office Staff",
    officeId,
    `Removed "${user ? user.name : userId}" from office "${office ? office.name : officeId}"`,
  );

  ctx.save();
  return true;
}
