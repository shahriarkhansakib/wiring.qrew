import { uniqueSlug, type OfficeSlug, type TenantSlug } from "../../slugs";
import type { Office, OfficeWithCounts, OfficeWithDetails } from "../../types/tenancy";
import { uuidV7 } from "../../uuid-v7";
import type { StoreContext } from "../context";
import { getOfficeStaff } from "./memberships";

export function getOfficesByTenant(ctx: StoreContext, tenantId?: string | null): OfficeWithCounts[] {
  return ctx.data.offices
    .filter((o) => o.tenantId === tenantId)
    .map((office) => ({
      ...office,
      staffCount: ctx.data.officeStaff.filter((s) => s.officeId === office.id).length,
    }));
}

export function getOfficeById(ctx: StoreContext, officeId?: string | null): OfficeWithDetails | null {
  if (!officeId) return null;
  const office = ctx.data.offices.find((o) => o.id === officeId);
  if (!office) return null;
  const tenant = ctx.data.tenants.find((t) => t.id === office.tenantId);
  const staff = getOfficeStaff(ctx, office.id);
  return {
    ...office,
    tenant,
    staff,
    staffCount: staff.length,
  };
}

/** The slugs that address an office in routes. Empty (→ "not found") for an unknown id. */
export function getOfficeRouteSlugs(
  ctx: StoreContext,
  officeId: string,
): { tenantSlug: TenantSlug; officeSlug: OfficeSlug } {
  const office = getOfficeById(ctx, officeId);
  return {
    tenantSlug: office?.tenant?.slug ?? ("" as TenantSlug),
    officeSlug: office?.slug ?? ("" as OfficeSlug),
  };
}

export function createOffice(
  ctx: StoreContext,
  tenantId: string,
  { name, location, slug }: { name: string; location?: string; slug?: string },
): Office {
  if (!tenantId) {
    throw new Error("Scope Violation: An office can only be created under an explicit tenant organization.");
  }
  const tenant = ctx.data.tenants.find((t) => t.id === tenantId);
  if (!tenant) throw new Error("Parent tenant not found.");

  const id = uuidV7();
  const date = new Date().toISOString().split("T")[0];

  const newOffice: Office = {
    id,
    tenantId,
    name,
    slug: (slug ||
      uniqueSlug(
        name,
        "office",
        ctx.data.offices.filter((o) => o.tenantId === tenantId).map((o) => o.slug),
      )) as OfficeSlug,
    location: location || "Headquarters",
    status: "Active",
    createdAt: date,
  };

  ctx.data.offices.push(newOffice);
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "CREATE",
    "Office",
    id,
    `Created office "${name}" under tenant "${tenant.name}"`,
  );

  ctx.save();
  return newOffice;
}

export function updateOffice(
  ctx: StoreContext,
  officeId: string,
  updates: Partial<Office>,
  tenantId?: string,
): Office {
  const office = ctx.data.offices.find((o) => o.id === officeId);
  if (!office) throw new Error("Office not found");

  if (tenantId && office.tenantId !== tenantId) {
    throw new Error("Scope Violation: Office does not belong to the specified tenant organization.");
  }

  const oldStatus = office.status;
  const safeUpdates: Partial<Office> = { ...updates };
  delete safeUpdates.tenantId;
  delete safeUpdates.id;
  delete safeUpdates.slug;

  Object.assign(office, safeUpdates);

  let action = "UPDATE";
  let desc = `Updated office "${office.name}" information`;
  if (updates.status && updates.status !== oldStatus) {
    action = "STATUS_CHANGE";
    desc = `${updates.status === "Active" ? "Activated" : "Suspended"} office "${office.name}"`;
  }

  ctx.addAuditLog(ctx.data.currentUser.name, action, "Office", officeId, desc);
  ctx.save();
  return office;
}

export function deleteOffice(ctx: StoreContext, officeId: string, tenantId?: string): boolean {
  const index = ctx.data.offices.findIndex((o) => o.id === officeId);
  if (index === -1) throw new Error("Office not found");

  const office = ctx.data.offices[index];
  if (tenantId && office.tenantId !== tenantId) {
    throw new Error("Scope Violation: Office does not belong to the specified tenant organization.");
  }

  ctx.data.officeStaff = ctx.data.officeStaff.filter((os) => os.officeId !== officeId);
  ctx.data.offices.splice(index, 1);

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "DELETE",
    "Office",
    officeId,
    `Deleted office branch "${office.name}"`,
  );

  ctx.save();
  return true;
}
