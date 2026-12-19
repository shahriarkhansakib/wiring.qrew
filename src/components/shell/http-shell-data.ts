import type {
  AccessSnapshotDto,
  AuthenticatedUserDto,
  OfficeDto,
  OfficeWithRoleDto,
  SessionResponseDto,
  TenantPortalAccessContextDto,
  TenantPortalSummaryDto,
  TenantWithRoleDto,
} from "@/contracts";
import { ApiError } from "@/api/errors";
import { resolveOfficeWorkspaceConfig } from "@/lib/office-sections-config";
import { EMPTY_DATA } from "@/lib/store-defaults";
import type { RouteResolution, RouteTarget } from "@/lib/route-resolver";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import type { Office, PlatformStateData, Tenant, WorkspaceId } from "@/lib/types";

/**
 * `http` mode builds the shell's records from the API, never from the browser's demo store:
 * the signed-in user (`/me`), the account's organizations (`/tenants`), the route's organization
 * (`/t/{slug}`) and its offices. The result feeds a throwaway in-memory `DataStore`, so the
 * sidebar and pickers keep one code path for both modes.
 */
export interface HttpShellInput {
  me: Pick<AuthenticatedUserDto, "id" | "name" | "email">;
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

export type HttpShellIdentity = Pick<AuthenticatedUserDto, "id" | "name" | "email">;

export type HttpShellSessionOutcome =
  | { kind: "loading" }
  | { kind: "unauthenticated" }
  | { kind: "not-found" }
  | { kind: "error"; error: unknown; source: "tenant" | "universal" }
  | {
      kind: "ready";
      identity: HttpShellIdentity;
      accountTenants: readonly TenantWithRoleDto[];
      /** Set only when the API said this session is a platform administrator. */
      platformAdmin?: true;
    };

/** Qrew keeps admin and customer accounts apart (ADR-0007); this is its 403 for the mix. */
export const PLATFORM_ADMIN_DENIED_CODE = "PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED";

export function isPlatformAdminDenied(error: unknown): boolean {
  return error instanceof ApiError && error.code === PLATFORM_ADMIN_DENIED_CODE;
}

/** A session with a platform-scope grant is a platform administrator (no Account Hub, no tenants). */
export function isPlatformAdminSnapshot(
  snapshot: Pick<AccessSnapshotDto, "grants"> | null | undefined
): boolean {
  return snapshot?.grants.some((grant) => grant.scope.type === "platform") ?? false;
}

/**
 * On tenant/office routes, `GET /t/{slug}/access-context` is tried first so tenant-local members
 * (`qrew_member_session`) resolve without ever calling `/me` or `/tenants` (which return 401 for
 * member sessions and would redirect to universal sign-in). Only fall back to `/me` when there is
 * no tenant slug or when `/t/{slug}/access-context` returned 401 / no identity.
 */
export function shouldFallbackToUniversalMe(
  hasTenantSlug: boolean,
  tenantAccessContext?: HttpQueryState<TenantPortalAccessContextDto>
): boolean {
  if (!hasTenantSlug) return true;
  if (!tenantAccessContext || tenantAccessContext.isPending) return false;
  if (tenantAccessContext.error) return isStatus(tenantAccessContext.error, 401);
  return !tenantAccessContext.data?.membership;
}

/** Workspaces a platform administrator may open; every other slugged route is a customer one. */
export function isAdminWorkspace(workspace: WorkspaceId): boolean {
  return workspace === "platform" || workspace === "super-admin";
}

/**
 * Which route slugs the shell may send to the customer portal API. Slugs on platform and
 * super-admin routes name platform records, so they must never trigger `/t/{slug}` requests.
 */
export function resolveShellRouteScope(
  target: RouteTarget,
  route: { workspace: WorkspaceId; isProfile: boolean }
): {
  /** Platform and super-admin routes: build the shell from `/me` alone. */
  adminRoute: boolean;
  /** The route has a slug (whatever its workspace). */
  routeHasSlug: boolean;
  /** A customer portal (`/t/{slug}`) must be asked about the slug. */
  hasTenantSlug: boolean;
  tenantSlug: string;
  /** The target the portal and office queries may use: empty on admin routes. */
  portalTarget: RouteTarget;
} {
  const adminRoute = !route.isProfile && isAdminWorkspace(route.workspace);
  const routeHasSlug = target.tenantSlug !== undefined;
  const hasTenantSlug = routeHasSlug && !adminRoute;
  return {
    adminRoute,
    routeHasSlug,
    hasTenantSlug,
    tenantSlug: hasTenantSlug ? (target.tenantSlug ?? "") : "",
    portalTarget: adminRoute ? {} : target,
  };
}

export type AdminShellOutcome = { kind: "redirect"; to: string } | { kind: "denied" };

/**
 * Platform administrators have no Account Hub and cannot open customer workspaces: from
 * `/account/*` they go to `/platform/tenants`, and a tenant or office route explains the denial.
 * `null` leaves the route alone (platform and super-admin routes, with or without slugs; profile).
 */
export function resolveAdminOutcome(params: {
  platformAdmin: boolean;
  workspace: WorkspaceId;
  hasTenantSlug: boolean;
}): AdminShellOutcome | null {
  if (!params.platformAdmin) return null;
  if (params.workspace === "qrew-account") {
    return { kind: "redirect", to: routes.platform("tenants") };
  }
  // Platform and super-admin routes may carry slugs (`/platform/tenants/<slug>/config`): they
  // are admin pages, not customer workspaces.
  if (params.hasTenantSlug && !isAdminWorkspace(params.workspace)) return { kind: "denied" };
  return null;
}

export function resolveHttpShellSession(params: {
  hasTenantSlug: boolean;
  tenantAccessContext?: HttpQueryState<TenantPortalAccessContextDto>;
  me: HttpQueryState<SessionResponseDto>;
  accountTenants?: HttpQueryState<readonly TenantWithRoleDto[]>;
  /** Skip the organization list (platform and super-admin routes). */
  skipAccountTenants?: boolean;
}): HttpShellSessionOutcome {
  const { hasTenantSlug, tenantAccessContext, me, accountTenants, skipAccountTenants } = params;

  if (hasTenantSlug) {
    if (!tenantAccessContext || tenantAccessContext.isPending) {
      return { kind: "loading" };
    }
    if (!tenantAccessContext.error) {
      const membership = tenantAccessContext.data?.membership;
      if (membership) {
        return {
          kind: "ready",
          identity: {
            id: membership.userId ?? membership.id,
            name: membership.name,
            email: membership.email,
          },
          accountTenants: [],
        };
      }
    } else if (isStatus(tenantAccessContext.error, 404)) {
      return { kind: "not-found" };
    } else if (!isStatus(tenantAccessContext.error, 401)) {
      return { kind: "error", error: tenantAccessContext.error, source: "tenant" };
    }
  }

  if (me.isPending) return { kind: "loading" };
  if (me.error) {
    if (isStatus(me.error, 401)) return { kind: "unauthenticated" };
    return { kind: "error", error: me.error, source: "universal" };
  }
  if (!me.data?.user) return { kind: "loading" };

  if (!hasTenantSlug) {
    const identity = { id: me.data.user.id, name: me.data.user.name, email: me.data.user.email };
    // Platform and super-admin routes never read the customer organization list.
    if (skipAccountTenants) return { kind: "ready", identity, accountTenants: [] };
    if (!accountTenants || accountTenants.isPending) return { kind: "loading" };
    if (accountTenants.error) {
      if (isStatus(accountTenants.error, 401)) return { kind: "unauthenticated" };
      if (isPlatformAdminDenied(accountTenants.error)) {
        return { kind: "ready", identity, accountTenants: [], platformAdmin: true };
      }
      return { kind: "error", error: accountTenants.error, source: "universal" };
    }
    if (!accountTenants.data) return { kind: "loading" };
    return {
      kind: "ready",
      identity: { id: me.data.user.id, name: me.data.user.name, email: me.data.user.email },
      accountTenants: accountTenants.data,
    };
  }

  return {
    kind: "ready",
    identity: { id: me.data.user.id, name: me.data.user.name, email: me.data.user.email },
    accountTenants: [],
  };
}

/**
 * The signed-in person's role for the route: the current office's effective role on office
 * routes, the organization membership role on tenant routes. `undefined` elsewhere (the fixed
 * account and platform labels apply); `""` when the API has not said, so nothing is guessed.
 */
export function resolveHttpRoleName(params: {
  target: RouteTarget;
  officeId?: string;
  offices?: readonly Pick<OfficeWithRoleDto, "id" | "effectiveRoleName">[];
  membershipRoleName?: string;
}): string | undefined {
  const { target, officeId, offices, membershipRoleName } = params;
  if (target.officeSlug !== undefined) {
    return offices?.find((o) => o.id === officeId)?.effectiveRoleName ?? "";
  }
  if (target.tenantSlug !== undefined) return membershipRoleName ?? "";
  return undefined;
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
