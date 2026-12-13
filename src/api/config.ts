/**
 * Which backend answers `/api/v1`:
 * - `mock` (default, Vercel previews included): MSW in the browser, backed by DataStore.
 * - `hybrid`: MSW in the browser, bypassing `NEXT_PUBLIC_HTTP_PASSTHROUGH` prefixes to real HTTP.
 * - `http`: a real qrew1 API at NEXT_PUBLIC_API_BASE_URL (MSW is never imported or started).
 *
 * NEXT_PUBLIC_* values are inlined at build time.
 */
export type ApiMode = "mock" | "hybrid" | "http";

export function parseApiMode(raw: string | undefined): ApiMode {
  if (raw === "http" || raw === "hybrid" || raw === "mock") {
    return raw;
  }
  return "mock";
}

export const API_MODE: ApiMode = parseApiMode(process.env.NEXT_PUBLIC_API_MODE);

export function isDocsEnabled(mode: ApiMode = API_MODE): boolean {
  return mode !== "http";
}

export function buildDocsGateRewrites(rawApiMode: string | undefined): BackendRewrite[] {
  if (isDocsEnabled(parseApiMode(rawApiMode))) {
    return [];
  }
  return [{ source: "/spec/:path*", destination: "/api/docs/disabled" }];
}

export interface AppRedirect {
  source: string;
  destination: string;
  permanent: false;
}

/**
 * Email links and bookmarks that point at routes this app names differently:
 * - `/login` → `/sign-in` in every mode (the ownership-transfer email links to `/login`).
 * - `/` → `/account/hub` in `http` mode only: the public platform landing has no Qrew backend
 *   endpoint, and email verification redirects to `/`. `RouteGuard` sends signed-out visitors on
 *   to `/sign-in?next=…`.
 * Redirects keep the query string.
 */
export function buildAuthAliasRedirects(rawApiMode: string | undefined): AppRedirect[] {
  const redirects: AppRedirect[] = [{ source: "/login", destination: "/sign-in", permanent: false }];
  if (parseApiMode(rawApiMode) === "http") {
    redirects.push({ source: "/", destination: "/account/hub", permanent: false });
  }
  return redirects;
}

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function parseHttpPassthrough(raw: string | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const prefixes: string[] = [];

  for (const part of raw.split(",")) {
    const trimmed = part.trim().replace(/\/+$/, "");
    if (!trimmed) continue;
    const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    if (normalized === "/" || seen.has(normalized)) continue;
    seen.add(normalized);
    prefixes.push(normalized);
  }

  return prefixes;
}

export const HTTP_PASSTHROUGH_PREFIXES: readonly string[] = parseHttpPassthrough(
  process.env.NEXT_PUBLIC_HTTP_PASSTHROUGH
);

export function matchesPassthroughPrefix(
  pathname: string,
  prefixes: readonly string[] = HTTP_PASSTHROUGH_PREFIXES,
  basePath: string = BASE_PATH
): boolean {
  if (prefixes.length === 0) return false;

  let path = pathname.split(/[?#]/, 1)[0] ?? "";
  const normalizedBasePath = basePath.trim().replace(/\/+$/, "");
  if (
    normalizedBasePath &&
    (path === normalizedBasePath || path.startsWith(`${normalizedBasePath}/`))
  ) {
    path = path.slice(normalizedBasePath.length) || "/";
  }

  if (path.length > 1) {
    path = path.replace(/\/+$/, "") || "/";
  }

  return prefixes.some((rawPrefix) => {
    const prefix = rawPrefix.trim().replace(/\/+$/, "");
    if (!prefix || prefix === "/") return false;
    return path === prefix || path.startsWith(`${prefix}/`);
  });
}

export interface BackendRewrite {
  source: string;
  destination: string;
}

export function buildBackendRewrites(rawOrigin: string | undefined): BackendRewrite[] {
  const trimmed = rawOrigin?.trim();
  if (!trimmed) return [];

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return [];
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return [];
  }

  const origin = parsed.origin;
  return [
    { source: "/api/v1/:path*", destination: `${origin}/api/v1/:path*` },
    { source: "/api/auth/:path*", destination: `${origin}/api/auth/:path*` },
  ];
}

const DEFAULT_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || `${BASE_PATH}/api/v1`;

let apiBaseUrl = DEFAULT_API_BASE_URL;

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

/** Better Auth same-origin base URL (`/api/auth`), derived from `apiBaseUrl` for test compatibility. */
export function getAuthBaseUrl(): string {
  if (apiBaseUrl.endsWith("/api/v1")) {
    return `${apiBaseUrl.slice(0, -"/api/v1".length)}/api/auth`;
  }
  return `${BASE_PATH}/api/auth`;
}

/** Tests only: Node's fetch needs an absolute URL (for example `http://localhost/api/v1`). */
export function setApiBaseUrl(url: string | null): void {
  apiBaseUrl = url ?? DEFAULT_API_BASE_URL;
}
