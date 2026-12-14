import type {
  AuthenticatedUserDto,
  OfficeDto,
  TenantPortalSummaryDto,
  TenantWithRoleDto,
} from "@/contracts";
import { ApiError } from "@/api/errors";
import { resolveOfficeWorkspaceConfig } from "@/lib/office-sections-config";
import { EMPTY_DATA } from "@/lib/store-defaults";
import type { RouteResolution, RouteTarget } from "@/lib/route-resolver";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import type { Office, PlatformStateData, Tenant } from "@/lib/types";

/**
 * `http` mode builds the shell's records from the API, never from the browser's demo store:
 * the signed-in user (`/me`), the account's organizations (`/tenants`), the route's organization
 * (`/t/{slug}`) and its offices. The result feeds a throwaway in-memory `DataStore`, so the
 * sidebar and pickers keep one code path for both modes.
 */
export interface HttpShellInput {
  me: AuthenticatedUserDto;
  accountTenants: readonly TenantWithRoleDto[];
  portal?: TenantPortalSummaryDto | null;
  offices?: readonly OfficeDto[];
}

function titleCase(value: string): string {
  return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : value;
}

export function buildHttpShellData({
  me,
  accountTenants,
  portal,
  offices = [],
}: HttpShellInput): PlatformStateData {
  const tenantsById = new Map<string, Tenant>();
  const addTenant = (t: { id: string; name: string; slug: string; status: string; createdAt?: string }) => {
    if (tenantsById.has(t.id)) return;
    tenantsById.set(t.id, {
      id: t.id,
      name: t.name,
      slug: t.slug as TenantSlug,
      ownerName: me.name,
      ownerEmail: me.email,
      qrewAccountUserId: me.id,
      status: titleCase(t.status),
      plan: "",
      createdAt: t.createdAt ?? "",
    });
  };
  accountTenants.forEach(addTenant);
  if (portal) addTenant(portal);

  const shellOffices: Office[] = offices.map((o) => ({
    id: o.id,
    tenantId: o.tenantId,
    name: o.name,
    slug: o.slug as OfficeSlug,
    location: "",
    status: titleCase(o.status),
    createdAt: o.createdAt,
  }));

  // Every allowed office view is a commerce view, and the office DTO carries no mode yet, so an
  // API office is an e-commerce office (backend note on the PR).
  const officeConfigs: PlatformStateData["officeConfigs"] = {};
  for (const o of shellOffices) {
    officeConfigs[o.id] = {
      code: "",
      tier: "",
      floorArea: "",
      maxOccupancy: 0,
      operatingHours: "",
      primaryContact: "",
      emergencyContact: "",
      shifts: [],
      checkInGrace: "",
      accessControlMode: "",
      workspaceConfig: resolveOfficeWorkspaceConfig(o.id, { mode: "ecommerce" }),
    };
  }

  return {
    ...EMPTY_DATA,
    currentUser: {
      id: me.id,
      name: me.name,
      email: me.email,
      platformRole: "",
      avatar: "",
    },
    users: [
      {
        id: me.id,
        name: me.name,
        email: me.email,
        platformRole: "",
        status: "Active",
        createdAt: "",
      },
    ],
    tenants: [...tenantsById.values()],
    offices: shellOffices,
    officeConfigs,
  };
}

export interface HttpQueryState<T> {
  data: T | undefined;
  error: unknown;
  isPending: boolean;
}

export interface HttpRouteState {
  /** `undefined` when the route names no organization. */
  portal?: HttpQueryState<TenantPortalSummaryDto>;
  /** `undefined` when the route names no office. */
  offices?: HttpQueryState<readonly OfficeDto[]>;
}

export type HttpRouteOutcome =
  | { kind: "loading" }
  | { kind: "resolved"; resolution: RouteResolution }
  | { kind: "unauthenticated" }
  | { kind: "error"; error: unknown };

function isStatus(error: unknown, status: number): boolean {
  return error instanceof ApiError && error.status === status;
}

/**
 * Route slugs to ids through the API (never the store). A 404 is a real miss; 401 sends the
 * visitor to sign-in; any other failure is an error (no demo fallback). Department and member
 * routes have no API yet, so they are always "not found" in http mode.
 */
export function resolveHttpRoute(target: RouteTarget, state: HttpRouteState): HttpRouteOutcome {
  const ids: { tenantId?: string; officeId?: string } = {};

  if (target.tenantSlug !== undefined) {
    const portal = state.portal;
    if (!portal || portal.isPending) return { kind: "loading" };
    if (portal.error) {
      if (isStatus(portal.error, 401)) return { kind: "unauthenticated" };
      if (isStatus(portal.error, 404)) {
        return { kind: "resolved", resolution: { found: false, missing: "tenant" } };
      }
      return { kind: "error", error: portal.error };
    }
    ids.tenantId = portal.data?.id;
  }

  if (target.officeSlug !== undefined) {
    const offices = state.offices;
    if (!offices || offices.isPending) return { kind: "loading" };
    if (offices.error) {
      if (isStatus(offices.error, 401)) return { kind: "unauthenticated" };
      if (isStatus(offices.error, 404)) {
        return { kind: "resolved", resolution: { found: false, missing: "office" } };
      }
      return { kind: "error", error: offices.error };
    }
    const office = (offices.data ?? []).find(
      (o) => o.tenantId === ids.tenantId && o.slug === target.officeSlug
    );
    if (!office) return { kind: "resolved", resolution: { found: false, missing: "office" } };
    return {
      kind: "resolved",
      resolution: { found: true, ids: { tenantId: ids.tenantId, officeId: office.id } },
    };
  }

  if (target.deptId !== undefined) {
    return { kind: "resolved", resolution: { found: false, missing: "department" } };
  }
  if (target.userId !== undefined) {
    return { kind: "resolved", resolution: { found: false, missing: "member" } };
  }

  return { kind: "resolved", resolution: { found: true, ids } };
}
