import { routes } from "./routes";

const SIGN_IN_PATH_RE =
  /^\/(?:sign-in|sign-up|forgot-password|reset-password)(?:\/|$)|^\/t\/[^/]+\/(?:sign-in|forgot-password|reset-password|invitations\/accept)(?:\/|$)/;
const TENANT_PORTAL_PREFIX_RE = /^\/t\/([^/?#]+)/;

/**
 * Validates a `?next=` return path to prevent open redirects and auth redirect loops.
 * Returns a normalized relative path (with optional query/hash), or `null` if unsafe.
 */
export function sanitizeReturnPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\") || /[\r\n]/.test(trimmed)) return null;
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
 * Resolves the appropriate sign-in URL (`/t/{slug}/sign-in` for `/t/{slug}/...` routes,
 * `/sign-in` for universal routes) with a safe `?next=` return path appended.
 */
export function resolveSignInUrlForPath(currentPath: string): string {
  const pathname = currentPath.split(/[?#]/, 1)[0] ?? "";
  const tenantMatch = TENANT_PORTAL_PREFIX_RE.exec(pathname);
  const baseSignIn = tenantMatch
    ? routes.tenantSignIn(decodeURIComponent(tenantMatch[1]))
    : routes.signIn();

  const safeNext = sanitizeReturnPath(currentPath);
  if (!safeNext || safeNext === "/") return baseSignIn;
  return `${baseSignIn}?next=${encodeURIComponent(safeNext)}`;
}

/**
 * Maps Qrew's `GET /api/v1/access-context` `defaultRedirectPath` onto wiring routes.
 */
export function mapDefaultRedirectPath(rawPath: string | null | undefined): string {
  const safe = sanitizeReturnPath(rawPath);
  if (!safe || safe === "/") return routes.account("hub");
  const normalized = safe.replace(/\/+$/, "");
  if (normalized === "/account") return routes.account("hub");
  if (normalized === "/platform") return routes.platform("overview");
  if (normalized === "/super-admin") return routes.superAdmin("overview");
  return safe;
}
