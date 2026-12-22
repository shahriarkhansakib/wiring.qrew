import { isQrewOwnHost } from "./client-host";
import { routes } from "./routes";
import type { TenantSlug } from "./slugs";

const SIGN_IN_PATH_RE =
  /^\/(?:sign-in|sign-up|forgot-password|reset-password)(?:\/|$)|^\/t\/[^/]+\/(?:sign-in|forgot-password|reset-password|invitations\/accept)(?:\/|$)/;
// URL parsers drop tabs and newlines, which turns `/<tab>/host` into `//host`.
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const TENANT_PORTAL_PREFIX_RE = /^\/t\/([^/?#]+)/;
const INVITATION_SIGN_IN_PATH_RE = /^\/t\/([^/?#]+)\/(?:sign-in|login)\/?$/;
const DASHBOARD_TENANT_OFFICE_RE = /^\/dashboard\/tenants\/([^/]+)\/offices\/([^/]+)$/;
const TENANT_DASHBOARD_RE = /^\/t\/([^/]+)\/dashboard$/;
const TENANT_OFFICE_RE = /^\/t\/([^/]+)\/offices\/([^/]+)$/;
const TENANT_SUBPATH_RE = /^\/t\/([^/]+)\/.+$/;
const KNOWN_WIRING_ROUTE_RE =
  /^\/(?:account|platform|super-admin|tenant|tenant-super-admin|office|office-admin|office-config|department|member|docs|profile|tenant-landing)(?:\/|$)/;
const TENANT_SCOPED_ROUTE_ROOTS = new Set([
  "t",
  "tenant",
  "tenant-super-admin",
  "office",
  "office-admin",
  "office-config",
]);

let signingOut = false;

/** Returns `true` while an explicit sign-out is in flight or completing its redirect. */
export function isSigningOut(): boolean {
  return signingOut;
}

/** Marks whether an explicit sign-out is in flight so 401/guard redirects are suppressed. */
export function setSigningOut(value: boolean): void {
  signingOut = value;
}

export interface RedirectFallbackOptions {
  sessionHome?: string;
  tenantSlug?: string;
}

export type ParsedRedirectTarget =
  | { kind: "resolved"; path: string }
  | { kind: "tenant-office-by-ids"; tenantId: string; officeId: string }
  | { kind: "tenant-office-by-slug"; tenantSlug: string; officeId: string };

/**
 * Extracts the tenant slug from tenant-scoped routes (`/t/{slug}/...`, `/tenant/{slug}/...`,
 * `/tenant-super-admin/{slug}/...`, `/office/{slug}/...`, `/office-admin/{slug}/...`,
 * `/office-config/{slug}/...`), or `null` for universal / non-tenant routes.
 */
export function extractTenantSlugFromPathname(pathname: string): string | null {
  const clean = (pathname.split(/[?#]/, 1)[0] ?? "").replace(/^\/+|\/+$/g, "");
  if (!clean) return null;
  const segments = clean.split("/");
  if (segments.length < 2 || !TENANT_SCOPED_ROUTE_ROOTS.has(segments[0])) {
    return null;
  }
  const rawSlug = segments[1]?.trim();
  if (!rawSlug) return null;
  try {
    return decodeURIComponent(rawSlug);
  } catch {
    return rawSlug;
  }
}

/**
 * Validates a `?next=` return path to prevent open redirects and auth redirect loops.
 * Returns a normalized relative path (with optional query/hash), or `null` if unsafe.
 */
export function sanitizeReturnPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\") || CONTROL_CHARS_RE.test(trimmed)) return null;
  const pathname = trimmed.split(/[?#]/, 1)[0] ?? "";
  if (SIGN_IN_PATH_RE.test(pathname)) return null;
  return trimmed;
}

/**
 * Returns `true` when `pathname` is a public landing or auth route where a 401
 * should never trigger an automatic redirect to sign-in.
 */
export function isPublicAuthPath(pathname: string): boolean {
  const clean = (pathname.split(/[?#]/, 1)[0] ?? "").replace(/\/+$/, "") || "/";
  if (clean === "/" || clean === "/sign-in" || clean === "/sign-up") return true;
  if (clean.startsWith("/tenant-landing/")) return true;
  if (SIGN_IN_PATH_RE.test(clean)) return true;
  if (/^\/t\/[^/]+$/.test(clean)) return true;
  return false;
}

/**
 * Resolves the appropriate sign-in URL (`/t/{slug}/sign-in` for `/t/{slug}/...` routes or
 * active tenant-member sessions, `/sign-in` for universal routes) with a safe `?next=` return path.
 */
export function resolveSignInUrlForPath(
  currentPath: string,
  options?: {
    tenantMemberSlug?: string | null;
    reason?: "session_expired";
    /** Defaults to the address the page is open on. */
    hostname?: string;
  }
): string {
  const pathname = currentPath.split(/[?#]/, 1)[0] ?? "";
  const tenantMatch = TENANT_PORTAL_PREFIX_RE.exec(pathname);
  const hostname =
    options?.hostname ?? (typeof window === "undefined" ? "" : window.location.hostname);
  // A client address has no universal sign-in: the company in the path is where to sign in.
  const memberSlug =
    options?.tenantMemberSlug?.trim() ||
    (isQrewOwnHost(hostname) ? null : extractTenantSlugFromPathname(pathname));
  const baseSignIn = memberSlug
    ? routes.tenantSignIn(memberSlug)
    : tenantMatch
      ? routes.tenantSignIn(decodeURIComponent(tenantMatch[1]))
      : routes.signIn();

  const safeNext = sanitizeReturnPath(currentPath);
  const queryParts: string[] = [];
  if (safeNext && safeNext !== "/") {
    queryParts.push(`next=${encodeURIComponent(safeNext)}`);
  }
  if (options?.reason) {
    queryParts.push(`reason=${encodeURIComponent(options.reason)}`);
  }
  return queryParts.length > 0 ? `${baseSignIn}?${queryParts.join("&")}` : baseSignIn;
}

/**
 * Parses an invitation-acceptance `signInPath` (`/t/{slug}/sign-in` or legacy `/t/{slug}/login`)
 * into a safe wiring tenant sign-in route, or returns `null` if it is not a sign-in path.
 */
export function parseInvitationSignInPath(rawPath: string | null | undefined): string | null {
  if (!rawPath) return null;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\") || CONTROL_CHARS_RE.test(trimmed)) return null;
  const pathname = trimmed.split(/[?#]/, 1)[0] ?? "";
  const match = INVITATION_SIGN_IN_PATH_RE.exec(pathname);
  if (!match) return null;
  return routes.tenantSignIn(decodeURIComponent(match[1]));
}

/**
 * Returns a safe fallback home route for the current session.
 */
export function resolveSessionHome(options?: RedirectFallbackOptions): string {
  if (options?.sessionHome) {
    const safeHome = sanitizeReturnPath(options.sessionHome);
    if (safeHome) return safeHome;
    const signInHome = parseInvitationSignInPath(options.sessionHome);
    if (signInHome) return signInHome;
  }
  if (options?.tenantSlug?.trim()) {
    return routes.tenant(options.tenantSlug.trim() as TenantSlug, "overview");
  }
  return routes.account("hub");
}

/**
 * Parses Qrew's `defaultRedirectPath` into either an immediately resolved wiring route or a
 * tenant/office target whose IDs must be resolved to slugs via the API.
 */
export function parseDefaultRedirectPath(
  rawPath: string | null | undefined,
  options?: RedirectFallbackOptions,
): ParsedRedirectTarget {
  const safe = sanitizeReturnPath(rawPath);
  if (!safe || safe === "/") {
    return { kind: "resolved", path: resolveSessionHome(options) };
  }

  const rawPathname = safe.split(/[?#]/, 1)[0] ?? "";
  const normalized = rawPathname.replace(/\/+$/, "") || "/";

  if (normalized === "/admin" || normalized.startsWith("/admin/")) {
    return { kind: "resolved", path: routes.platform("tenants") };
  }
  if (normalized === "/dashboard") {
    return { kind: "resolved", path: routes.account("hub") };
  }

  const dashboardOfficeMatch = DASHBOARD_TENANT_OFFICE_RE.exec(normalized);
  if (dashboardOfficeMatch) {
    return {
      kind: "tenant-office-by-ids",
      tenantId: decodeURIComponent(dashboardOfficeMatch[1]),
      officeId: decodeURIComponent(dashboardOfficeMatch[2]),
    };
  }
  if (normalized.startsWith("/dashboard/")) {
    return { kind: "resolved", path: resolveSessionHome(options) };
  }

  const tenantDashboardMatch = TENANT_DASHBOARD_RE.exec(normalized);
  if (tenantDashboardMatch) {
    return {
      kind: "resolved",
      path: routes.tenant(decodeURIComponent(tenantDashboardMatch[1]) as TenantSlug, "overview"),
    };
  }

  const tenantOfficeMatch = TENANT_OFFICE_RE.exec(normalized);
  if (tenantOfficeMatch) {
    return {
      kind: "tenant-office-by-slug",
      tenantSlug: decodeURIComponent(tenantOfficeMatch[1]),
      officeId: decodeURIComponent(tenantOfficeMatch[2]),
    };
  }

  const tenantSubpathMatch = TENANT_SUBPATH_RE.exec(normalized);
  if (tenantSubpathMatch) {
    return {
      kind: "resolved",
      path: routes.tenant(decodeURIComponent(tenantSubpathMatch[1]) as TenantSlug, "overview"),
    };
  }

  if (normalized === "/account") {
    return { kind: "resolved", path: routes.account("hub") };
  }
  if (normalized === "/platform") {
    return { kind: "resolved", path: routes.platform("tenants") };
  }
  if (normalized === "/super-admin") {
    return { kind: "resolved", path: routes.superAdmin("overview") };
  }
  if (KNOWN_WIRING_ROUTE_RE.test(normalized)) {
    return { kind: "resolved", path: safe };
  }

  return { kind: "resolved", path: resolveSessionHome(options) };
}

/**
 * Synchronously maps Qrew's `defaultRedirectPath` onto wiring routes, falling back to a safe
 * session home when office IDs require async slug resolution or the path is unknown.
 */
export function mapDefaultRedirectPath(
  rawPath: string | null | undefined,
  options?: RedirectFallbackOptions,
): string {
  const parsed = parseDefaultRedirectPath(rawPath, options);
  if (parsed.kind === "resolved") return parsed.path;
  if (parsed.kind === "tenant-office-by-slug") {
    return routes.tenant(parsed.tenantSlug as TenantSlug, "overview");
  }
  return resolveSessionHome(options);
}
