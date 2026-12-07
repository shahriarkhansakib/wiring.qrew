import { uniqueSlug, type TenantSlug } from "../../slugs";
import type { Tenant, TenantWithCounts, TenantWithDetails } from "../../types/tenancy";
import { uuidV7 } from "../../uuid-v7";
import type { StoreContext } from "../context";
import { getTenantMembers } from "./memberships";
import { getOfficesByTenant } from "./offices";

export function getStats(ctx: StoreContext) {
  return {
    totalTenants: ctx.data.tenants.length,
    activeTenants: ctx.data.tenants.filter((t) => t.status === "Active").length,
    totalOffices: ctx.data.offices.length,
    totalUsers: ctx.data.users.length,
  };
}

export function getTenants(ctx: StoreContext): TenantWithCounts[] {
  return ctx.data.tenants.map((tenant) => ({
    ...tenant,
    officeCount: ctx.data.offices.filter((o) => o.tenantId === tenant.id).length,
    memberCount: ctx.data.tenantMembers.filter((m) => m.tenantId === tenant.id).length,
  }));
}

export function getTenantById(ctx: StoreContext, id?: string | null): TenantWithDetails | null {
  const tenant = ctx.data.tenants.find((t) => t.id === id);
  if (!tenant) return null;
  const offices = getOfficesByTenant(ctx, tenant.id);
  const members = getTenantMembers(ctx, tenant.id);
  return {
    ...tenant,
    offices,
    members,
    officeCount: offices.length,
    memberCount: members.length,
  };
}

export function createTenant(
  ctx: StoreContext,
  {
    name,
    ownerName,
    ownerEmail,
    plan,
    status,
  }: {
    name: string;
    ownerName: string;
    ownerEmail: string;
    plan?: string;
    status?: string;
  },
): Tenant {
  const id = uuidV7();
  const date = new Date().toISOString().split("T")[0];

  let user = ctx.data.users.find(
    (u) => u.email.toLowerCase() === ownerEmail.toLowerCase() || u.name.toLowerCase() === ownerName.toLowerCase(),
  );

  // BUSINESS RULE: A Platform Owner cannot be assigned as a Tenant Admin or Tenant Owner
  if (user && user.platformRole === "Platform Owner") {
    throw new Error(
      `Business Rule Violation: "${user.name}" is a Platform Owner. A Platform Owner cannot be a Tenant Admin or Tenant Owner.`,
    );
  }

  if (!user) {
    user = {
      id: uuidV7(),
      name: ownerName,
      email: ownerEmail,
      platformRole: "Platform User",
      status: "Active",
      createdAt: date,
    };
    ctx.data.users.push(user);
  }

  const newTenant: Tenant = {
    id,
    name,
    slug: uniqueSlug(name, "tenant", ctx.data.tenants.map((t) => t.slug)) as TenantSlug,
    ownerName: user.name,
    ownerEmail: user.email,
    status: status || "Active",
    plan: plan || "Enterprise",
    createdAt: date,
  };

  ctx.data.tenants.unshift(newTenant);

  ctx.data.tenantMembers.push({
    id: uuidV7(),
    tenantId: id,
    userId: user.id,
    tenantRole: "Tenant Admin",
    status: "Active",
    joinedAt: date,
  });

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "CREATE",
    "Tenant",
    id,
    `Created tenant "${name}" assigned to ${ownerName}`,
  );

  ctx.save();
  return newTenant;
}

export function updateTenant(ctx: StoreContext, id: string, updates: Partial<Tenant>): Tenant | null {
  const tenant = ctx.data.tenants.find((t) => t.id === id);
  if (!tenant) return null;

  const oldStatus = tenant.status;
  // A record's id and slug never change (renaming keeps the slug).
  const safeUpdates: Partial<Tenant> = { ...updates };
  delete safeUpdates.id;
  delete safeUpdates.slug;
  Object.assign(tenant, safeUpdates);

  let action = "UPDATE";
  let desc = `Updated tenant "${tenant.name}" properties`;
  if (updates.status && updates.status !== oldStatus) {
    action = "STATUS_CHANGE";
    desc = `${updates.status === "Active" ? "Activated" : "Suspended"} tenant "${tenant.name}"`;
  }

  ctx.addAuditLog(ctx.data.currentUser.name, action, "Tenant", id, desc);
  ctx.save();
  return tenant;
}

export function deleteTenant(ctx: StoreContext, id: string): boolean {
  const index = ctx.data.tenants.findIndex((t) => t.id === id);
  if (index === -1) throw new Error("Tenant not found");

  const tenant = ctx.data.tenants[index];

  const tenantOfficeIds = ctx.data.offices.filter((o) => o.tenantId === id).map((o) => o.id);
  ctx.data.officeStaff = ctx.data.officeStaff.filter((os) => !tenantOfficeIds.includes(os.officeId));
  ctx.data.offices = ctx.data.offices.filter((o) => o.tenantId !== id);
  ctx.data.tenantMembers = ctx.data.tenantMembers.filter((tm) => tm.tenantId !== id);
  ctx.data.tenants.splice(index, 1);

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "DELETE",
    "Tenant",
    id,
    `Permanently deleted tenant organization "${tenant.name}"`,
  );

  ctx.save();
  return true;
}
