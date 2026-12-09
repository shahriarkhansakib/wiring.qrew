/**
 * The route boundary: turns what a URL says (tenant and office slugs, department and user ids)
 * into record ids. Nothing falls back to another record: an unknown value is "not found", and an
 * office slug is only looked up inside the route's tenant. This is not access control (#3).
 */
import type { PlatformStateData } from "./types";

export type RouteEntity = "tenant" | "office" | "department" | "member";

export interface RouteTarget {
  tenantSlug?: string;
  officeSlug?: string;
  deptId?: string;
  userId?: string;
}

export interface RouteIds {
  tenantId?: string;
  officeId?: string;
  deptId?: string;
  userId?: string;
}

export type RouteResolution =
  | { found: true; ids: RouteIds }
  | { found: false; missing: RouteEntity };

export function resolveRoute(data: PlatformStateData, target: RouteTarget): RouteResolution {
  const ids: RouteIds = {};

  if (target.tenantSlug !== undefined) {
    const tenant = data.tenants.find((t) => t.slug === target.tenantSlug);
    if (!tenant) return { found: false, missing: "tenant" };
    ids.tenantId = tenant.id;
  }

  if (target.officeSlug !== undefined) {
    const office = data.offices.find(
      (o) => o.tenantId === ids.tenantId && o.slug === target.officeSlug
    );
    if (!office) return { found: false, missing: "office" };
    ids.officeId = office.id;
  }

  if (target.deptId !== undefined) {
    // Deleting an office leaves its departments behind; those are not found either.
    const dept = (data.departments || []).find((d) => d.id === target.deptId);
    const office = dept && data.offices.find((o) => o.id === dept.officeId);
    if (!office || !data.tenants.some((t) => t.id === office.tenantId)) {
      return { found: false, missing: "department" };
    }
    ids.deptId = target.deptId;
  }

  if (target.userId !== undefined) {
    if (!data.users.some((u) => u.id === target.userId)) {
      return { found: false, missing: "member" };
    }
    ids.userId = target.userId;
  }

  return { found: true, ids };
}
