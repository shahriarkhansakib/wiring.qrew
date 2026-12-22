/**
 * Client addresses (ADR-0012 sections 1 and 2): which hosts are Qrew's own, and which paths a
 * client's address serves. Pure: `src/proxy.ts` enforces it.
 */
import type { TenantBrandDto } from "@/contracts/qrew1/client-domains";

/** Tells the app which tenant's address it is on. Only chooses a sign-in page, never access. */
export const CLIENT_TENANT_COOKIE = "qrew_client_tenant";
/** Set by the proxy for the root metadata; an incoming value is always dropped. */
export const CLIENT_BRAND_HEADER = "x-qrew-client-brand";

/**
 * What the browser knows about the address it is on. Only `qrew` may show the Qrew brand:
 * `pending` (not looked up yet) and `unknown` (the lookup refused it) show no brand at all.
 */
export type ClientHost =
  | { kind: "qrew" }
  | { kind: "pending" }
  | { kind: "unknown" }
  | { kind: "client"; tenantSlug: string; brand: TenantBrandDto };

export interface ClientBrand {
  readonly name: string;
  readonly iconUrl: string | null;
}

/** Lowercase, without port or trailing dot. */
export function normalizeHost(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/:\d*$/, "")
    .replace(/\.$/, "");
}

const DEPLOYMENT_SUFFIXES = [".vercel.app", ".github.io"];
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/**
 * Qrew's own addresses, which serve the whole app: its deployments and local development. A client
 * address is always a dotted host name (never an IP address), and `app.acme.localhost` counts as
 * one. Used by the proxy and the browser; takes a lowercase host name without a port.
 */
export function isQrewHost(host: string): boolean {
  if (!host) return false;
  if (!host.includes(".") || host.startsWith("[") || IPV4_RE.test(host)) return true;
  return DEPLOYMENT_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/** Path roots whose next segment is a tenant slug. */
const TENANT_ROOTS = new Set([
  "t",
  "tenant",
  "tenant-super-admin",
  "office",
  "office-admin",
  "office-config",
  "tenant-landing",
]);
const PLATFORM_API_ROOTS = new Set(["platform", "super-admin", "admin"]);

export type ClientPathDecision = "root" | "allow" | "not-found";

function decodeSegments(pathname: string): string[] | null {
  try {
    const segments = pathname.split("/").filter(Boolean).map(decodeURIComponent);
    // An encoded slash would hide a second segment from the rules below.
    return segments.some((segment) => /[/\\]/.test(segment) || segment === "..") ? null : segments;
  } catch {
    return null;
  }
}

/** What a client's address does with a path. An allowlist: a new route is closed until listed. */
export function decideClientPath(pathname: string, tenantSlug: string): ClientPathDecision {
  const segments = decodeSegments(pathname);
  if (!segments) return "not-found";
  if (segments.length === 0) return "root";

  const [root, second, third, fourth] = segments;
  let allowed = false;
  if (TENANT_ROOTS.has(root)) {
    allowed = second === tenantSlug;
  } else if (root === "profile") {
    allowed = segments.length === 1;
  } else if (root === "api" && second === "auth") {
    allowed = true;
  } else if (root === "api" && second === "v1" && third) {
    // Any case: the API's router is not ours to assume. Tenant ids (`/tenants/{id}`) cannot be
    // checked here, since the lookup gives only a slug; Qrew authorizes those by session.
    const area = third.toLowerCase();
    allowed = area === "t" ? fourth === tenantSlug : !PLATFORM_API_ROOTS.has(area);
  }
  return allowed ? "allow" : "not-found";
}

export function encodeClientBrand(brand: ClientBrand): string {
  return encodeURIComponent(JSON.stringify(brand));
}

export function parseClientBrand(raw: string | null): ClientBrand | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(decodeURIComponent(raw)) as Partial<ClientBrand>;
    if (typeof value.name !== "string" || !value.name) return null;
    return { name: value.name, iconUrl: typeof value.iconUrl === "string" ? value.iconUrl : null };
  } catch {
    return null;
  }
}

/** The tenant of the client address the browser is on, or `null` on Qrew's own addresses. */
export function readClientTenantSlug(
  cookies: string = typeof document === "undefined" ? "" : document.cookie,
): string | null {
  for (const part of cookies.split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === CLIENT_TENANT_COOKIE && value && /^[a-z0-9-]+$/i.test(value)) return value;
  }
  return null;
}
