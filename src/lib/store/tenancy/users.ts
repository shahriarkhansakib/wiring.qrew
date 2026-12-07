import type { CurrentUser, User, UserDetails, UserWithCounts } from "../../types/tenancy";
import { uuidV7 } from "../../uuid-v7";
import type { StoreContext } from "../context";

export function getCurrentUser(ctx: StoreContext): CurrentUser {
  return ctx.data.currentUser;
}

export function setCurrentUser(ctx: StoreContext, userId: string): CurrentUser | null {
  const user = ctx.data.users.find((u) => u.id === userId);
  if (!user) return null;
  ctx.data.currentUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    platformRole: user.platformRole,
    avatar: user.name.trim().charAt(0).toUpperCase(),
  };
  ctx.save();
  return ctx.data.currentUser;
}

export function updateCurrentUser(
  ctx: StoreContext,
  { name, email }: { name: string; email: string },
): CurrentUser {
  if (!name || !email) throw new Error("Name and email are required.");

  ctx.data.currentUser.name = name.trim();
  ctx.data.currentUser.email = email.trim();
  ctx.data.currentUser.avatar = name.trim().charAt(0).toUpperCase();

  const userInList = ctx.data.users.find((u) => u.id === ctx.data.currentUser.id);
  if (userInList) {
    userInList.name = ctx.data.currentUser.name;
    userInList.email = ctx.data.currentUser.email;
  }

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "UPDATE",
    "Platform User",
    ctx.data.currentUser.id,
    `Updated user profile (Name: "${ctx.data.currentUser.name}", Email: "${ctx.data.currentUser.email}")`,
  );

  ctx.save();
  return ctx.data.currentUser;
}

export function getPlatformUsers(ctx: StoreContext): UserWithCounts[] {
  return ctx.data.users.map((u) => ({
    ...u,
    tenantCount: ctx.data.tenantMembers.filter((tm) => tm.userId === u.id).length,
  }));
}

export function getUserById(ctx: StoreContext, userId?: string | null): UserDetails | null {
  if (!userId) return null;
  return getUserDetails(ctx, userId);
}

export function getUserDetails(ctx: StoreContext, userId: string): UserDetails | null {
  const user = ctx.data.users.find((u) => u.id === userId);
  if (!user) return null;

  const tenantMemberships = ctx.data.tenantMembers
    .filter((tm) => tm.userId === userId)
    .map((tm) => {
      const tenant = ctx.data.tenants.find((t) => t.id === tm.tenantId);
      return {
        ...tm,
        tenantName: tenant ? tenant.name : tm.tenantId,
      };
    });

  const officeAssignments = ctx.data.officeStaff
    .filter((os) => os.userId === userId)
    .map((os) => {
      const office = ctx.data.offices.find((o) => o.id === os.officeId);
      const tenant = ctx.data.tenants.find((t) => t.id === os.tenantId);
      return {
        ...os,
        officeName: office ? office.name : os.officeId,
        tenantName: tenant ? tenant.name : os.tenantId,
      };
    });

  return {
    ...user,
    tenantMemberships,
    officeAssignments,
  };
}

export function createPlatformUser(
  ctx: StoreContext,
  {
    name,
    email,
    platformRole,
  }: {
    name: string;
    email: string;
    platformRole?: string;
  },
): User {
  const existing = ctx.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (existing) throw new Error("A user with this email address already exists.");

  const newUser: User = {
    id: uuidV7(),
    name,
    email,
    platformRole: platformRole || "Platform User",
    status: "Active",
    createdAt: new Date().toISOString().split("T")[0],
  };

  ctx.data.users.unshift(newUser);

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "CREATE",
    "Platform User",
    newUser.id,
    `Created platform user "${name}" (${email}) with role ${newUser.platformRole}`,
  );

  ctx.save();
  return newUser;
}

export function updatePlatformUser(
  ctx: StoreContext,
  userId: string,
  updates: Partial<User>,
): User | null {
  const user = ctx.data.users.find((u) => u.id === userId);
  if (!user) return null;

  if (updates.platformRole === "Platform Owner") {
    const isTenantAdmin = ctx.data.tenantMembers.some(
      (tm) => tm.userId === userId && tm.tenantRole === "Tenant Admin",
    );
    if (isTenantAdmin) {
      throw new Error(
        `Business Rule Violation: "${user.name}" is currently a Tenant Admin in an organization and cannot be assigned the Platform Owner role.`,
      );
    }
  }

  const oldRole = user.platformRole;
  const oldStatus = user.status;
  Object.assign(user, updates);

  let action = "UPDATE";
  let desc = `Updated user "${user.name}" profile`;

  if (updates.platformRole && updates.platformRole !== oldRole) {
    action = "ASSIGN_ROLE";
    desc = `Changed platform role of "${user.name}" from "${oldRole}" to "${updates.platformRole}"`;
  } else if (updates.status && updates.status !== oldStatus) {
    action = "STATUS_CHANGE";
    desc = `${updates.status === "Active" ? "Activated" : "Deactivated"} platform user "${user.name}"`;
  }

  ctx.addAuditLog(ctx.data.currentUser.name, action, "Platform User", userId, desc);
  ctx.save();
  return user;
}
