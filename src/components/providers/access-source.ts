import { isApiError, type ApiMode } from "@/api";
import type { TenantPortalAccessContextDto } from "@/contracts";
import { extractTenantSlugFromPathname, isPublicAuthPath } from "@/lib/auth-redirect";

export type AccessSnapshotSource =
  | { kind: "universal" }
  | { kind: "tenant-member"; tenantSlug: string }
  | { kind: "pending"; tenantSlug: string }
  | { kind: "none" };

export interface TenantAccessContextProbeState {
  data: TenantPortalAccessContextDto | undefined;
  error: unknown;
  isPending: boolean;
}

const TENANT_ACCESS_SNAPSHOT_PATH_RE = /^\/t\/([^/]+)\/me\/access$/;
const PLATFORM_ADMIN_DENIED_CODE = "PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED";

/**
 * Decides which `/me/access` endpoint owns the current route's authorization snapshot.
 * In `mock` / `hybrid` modes or on non-tenant routes, always uses universal `/me/access`.
 * On tenant/office routes in `http` mode, waits for `/t/{slug}/access-context` so member
 * sessions (`qrew_member_session`) never hit universal `/me/access` (which answers 401).
 */
export function resolveAccessSnapshotSource(params: {
  apiMode: ApiMode;
  pathname: string;
  tenantAccessContext?: TenantAccessContextProbeState;
}): AccessSnapshotSource {
  const { apiMode, pathname, tenantAccessContext } = params;

  if (apiMode !== "http") {
    return { kind: "universal" };
  }

  if (isPublicAuthPath(pathname)) {
    return { kind: "none" };
  }

  const tenantSlug = extractTenantSlugFromPathname(pathname);
  if (!tenantSlug) {
    return { kind: "universal" };
  }

  if (!tenantAccessContext || tenantAccessContext.isPending) {
    return { kind: "pending", tenantSlug };
  }

  if (tenantAccessContext.error) {
    if (isApiError(tenantAccessContext.error)) {
      if (
        tenantAccessContext.error.status === 401 ||
        (tenantAccessContext.error.status === 403 &&
          tenantAccessContext.error.code === PLATFORM_ADMIN_DENIED_CODE)
      ) {
        return { kind: "universal" };
      }
    }
    // Unknown slug (404) or transient 5xx: do not fall back to universal /me/access,
    // which would 401 for a member session and cause a sign-in redirect loop.
    return { kind: "none" };
  }

  if (tenantAccessContext.data?.actorKind === "tenant_member") {
    return { kind: "tenant-member", tenantSlug };
  }

  return { kind: "universal" };
}

/** Returns true for `/me/access` and `/t/{slug}/me/access` to prevent 403 self-invalidation loops. */
export function isAccessSnapshotPath(path: string): boolean {
  return path === "/me/access" || TENANT_ACCESS_SNAPSHOT_PATH_RE.test(path);
}

/** Extracts the tenant slug from `/t/{slug}/me/access`, or `null` for other paths. */
export function extractTenantAccessSnapshotSlug(path: string): string | null {
  const match = TENANT_ACCESS_SNAPSHOT_PATH_RE.exec(path);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * Ignores a 401 from an access snapshot endpoint that does not own the active session
 * (e.g. a universal `/me/access` 401 while a tenant-member session is active, or vice versa).
 */
export function shouldIgnoreUnauthorizedForSource(
  path: string,
  source: AccessSnapshotSource
): boolean {
  if (source.kind === "pending") {
    return isAccessSnapshotPath(path);
  }
  if (source.kind === "tenant-member") {
    if (path === "/me/access") return true;
    const slug = extractTenantAccessSnapshotSlug(path);
    return slug !== null && slug !== source.tenantSlug;
  }
  if (source.kind === "universal") {
    return extractTenantAccessSnapshotSlug(path) !== null;
  }
  return false;
}
