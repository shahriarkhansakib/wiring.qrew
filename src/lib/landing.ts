import { API_MODE, type ApiMode } from "@/api/config";
import type {
  AccessContextDto,
  AccessSnapshotDto,
  TenantPortalAccessContextDto,
} from "@/contracts";
import { canOpenTenantOverview, officeHomePath, resolveOfficeHomeView } from "./member-landing";
import { ROUTE_POLICIES } from "./route-policies";
import { routes } from "./routes";
import type { TenantSlug } from "./slugs";

export type LandingViewMode = "cards" | "list";

export const DEFAULT_LANDING_VIEW_MODE_KEY = "qrew.landing.viewMode";

export interface LandingOfficeItem {
  id?: string;
  slug: string;
  name?: string;
  status: string;
  assignmentStatus?: "active" | "revoked" | "suspended" | null;
  /** `null` when the member holds no role there. */
  effectiveRoleName?: string | null;
  effectiveRoleKey?: string | null;
  permissions?: readonly string[];
}

export interface UniversalLandingInput {
  entry: "universal";
  accessContext?: Pick<AccessContextDto, "principalType" | "platformRoleKey"> | null;
  snapshot?: AccessSnapshotDto | null;
  mode?: ApiMode;
}

export interface TenantPortalLandingInput {
  entry: "tenant-portal";
  tenantSlug: string;
  accessContext?: Pick<
    TenantPortalAccessContextDto,
    "entryScope" | "membership" | "tenant"
  > | null;
  snapshot?: AccessSnapshotDto | null;
  tenantId?: string;
  offices?: readonly LandingOfficeItem[];
  mode?: ApiMode;
}

export type LandingInput = UniversalLandingInput | TenantPortalLandingInput;

export type LandingResolution =
  | { kind: "route"; path: string }
  | {
      kind: "chooser";
      tenantSlug: string;
      showTenantDashboard: boolean;
      offices: LandingOfficeItem[];
    }
  | { kind: "no-access"; tenantSlug: string };

/** Keeps only active tenant memberships; revoked and suspended memberships are ignored. */
export function filterActiveMemberships<T extends { membershipStatus: string }>(
  tenants: readonly T[],
): T[] {
  return tenants.filter((tenant) => tenant.membershipStatus === "active");
}

/**
 * Keeps only active offices with an active explicit assignment (or omitted assignmentStatus).
 * Archived offices, revoked/suspended assignments, and `null` implicit-owner rows are excluded
 * so an owner without explicit office assignments lands directly on the tenant dashboard.
 */
export function filterActiveAssignedOffices<T extends LandingOfficeItem>(
  offices: readonly T[],
): T[] {
  return offices.filter(
    (office) =>
      office.status === "active" &&
      (office.assignmentStatus === undefined || office.assignmentStatus === "active"),
  );
}

/**
 * Keeps active offices for Account Hub cards: archived offices and revoked/suspended
 * assignments never appear, while implicit owner rows (`assignmentStatus: null`) are kept.
 */
export function filterActiveAccountOffices<T extends LandingOfficeItem>(
  offices: readonly T[],
): T[] {
  return offices.filter(
    (office) =>
      office.status === "active" &&
      (office.assignmentStatus === undefined ||
        office.assignmentStatus === null ||
        office.assignmentStatus === "active"),
  );
}

function isPlatformAdmin(input: UniversalLandingInput): boolean {
  if (input.accessContext) {
    if (
      input.accessContext.principalType === "admin" ||
      input.accessContext.platformRoleKey !== null
    ) {
      return true;
    }
  }
  if (input.snapshot) {
    return input.snapshot.grants.some(
      (grant) => grant.scope.type === "platform" && grant.permissions.length > 0,
    );
  }
  return false;
}

function hasTenantOverviewPermissionFromSnapshot(
  snapshot: AccessSnapshotDto | null | undefined,
  tenantId: string | undefined,
): boolean {
  if (!snapshot) return false;
  const policy = ROUTE_POLICIES.tenant?.overview;
  if (policy?.kind !== "permission") return false;
  const allowedKeys = new Set<string>(policy.permissions);

  return snapshot.grants.some((grant) => {
    if (grant.scope.type === "platform") {
      return grant.permissions.some((key) => allowedKeys.has(key));
    }
    if (grant.scope.type === "tenant") {
      if (tenantId && grant.scope.tenantId.toLowerCase() !== tenantId.toLowerCase()) {
        return false;
      }
      return grant.permissions.some((key) => allowedKeys.has(key));
    }
    return false;
  });
}

function resolveTenantPortalLanding(input: TenantPortalLandingInput): LandingResolution {
  const { tenantSlug, accessContext, snapshot, tenantId, offices = [], mode = API_MODE } = input;

  if (!accessContext && !snapshot) {
    return { kind: "no-access", tenantSlug };
  }

  if (
    accessContext?.tenant?.membershipStatus &&
    accessContext.tenant.membershipStatus !== "active"
  ) {
    return { kind: "no-access", tenantSlug };
  }

  const hasTenantPermissions = accessContext
    ? canOpenTenantOverview(accessContext)
    : hasTenantOverviewPermissionFromSnapshot(snapshot, tenantId);

  const activeOffices = filterActiveAssignedOffices(offices);

  if (hasTenantPermissions && activeOffices.length === 0) {
    return {
      kind: "route",
      path: routes.tenant(tenantSlug as TenantSlug, "overview"),
    };
  }

  if (!hasTenantPermissions && activeOffices.length === 1) {
    const view = resolveOfficeHomeView(activeOffices[0], mode);
    if (view === null) {
      return { kind: "no-access", tenantSlug };
    }
    return {
      kind: "route",
      path: officeHomePath(tenantSlug, activeOffices[0], mode),
    };
  }

  if (activeOffices.length >= 2 || (hasTenantPermissions && activeOffices.length >= 1)) {
    return {
      kind: "chooser",
      tenantSlug,
      showTenantDashboard: hasTenantPermissions,
      offices: activeOffices,
    };
  }

  return { kind: "no-access", tenantSlug };
}

/**
 * Pure landing resolver built from the in-memory access snapshot / context (no network requests).
 * Decides where universal accounts and tenant-portal members land after sign-in or entry.
 */
export function resolveLanding(access: LandingInput): LandingResolution {
  const mode = access.mode ?? API_MODE;

  if (access.entry === "universal") {
    if (isPlatformAdmin(access)) {
      return {
        kind: "route",
        path: routes.platform("overview"),
      };
    }
    return {
      kind: "route",
      path: routes.account("hub"),
    };
  }

  return resolveTenantPortalLanding({ ...access, mode });
}

/** Maps a `LandingResolution` to its concrete navigation href. */
export function landingHref(resolution: LandingResolution): string {
  if (resolution.kind === "route") return resolution.path;
  return routes.tenantWorkspace(resolution.tenantSlug);
}

/** Reads the persisted cards/list preference from `localStorage` safely. */
export function readViewModePreference(
  key: string = DEFAULT_LANDING_VIEW_MODE_KEY,
): LandingViewMode {
  if (typeof window === "undefined") return "cards";
  try {
    const raw = window.localStorage.getItem(key);
    return raw === "list" ? "list" : "cards";
  } catch {
    return "cards";
  }
}

/** Persists the cards/list preference to `localStorage` safely. */
export function writeViewModePreference(
  mode: LandingViewMode,
  key: string = DEFAULT_LANDING_VIEW_MODE_KEY,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, mode);
  } catch {
    // Ignore storage errors (private browsing / disabled storage).
  }
}
