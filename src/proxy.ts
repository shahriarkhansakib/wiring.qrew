import { NextResponse, type NextRequest } from "next/server";
import { parseApiMode } from "@/api/config";
import { lookupPublicHost } from "@/api/server/public-host";
import {
  CLIENT_BRAND_HEADER,
  CLIENT_TENANT_COOKIE,
  decideClientPath,
  encodeClientBrand,
  isQrewHost,
  normalizeHost,
} from "@/lib/client-host";
import { NOT_SET_UP_PAGE, UNAVAILABLE_PAGE } from "@/lib/client-host-pages";

export const PROXY_SECRET_HEADER = "x-qrew-proxy-secret";
/** A private folder name, so no route can ever match it: Next renders its normal not-found page. */
export const NOT_FOUND_PATH = "/_client-host-not-found";

/** Company sign-in and invitation accept, which Qrew rate limits like `/api/auth/*`. */
const TENANT_SIGN_IN_PATH_RE = /^\/api\/v1\/t\/[^/]+\/(?:auth(?:\/|$)|invitations\/accept\/?$)/;

/** The routes Qrew limits per visitor, which therefore need the proxy secret. */
export function isAuthProxyPath(pathname: string): boolean {
  return (
    pathname === "/api/auth" ||
    pathname.startsWith("/api/auth/") ||
    TENANT_SIGN_IN_PATH_RE.test(pathname)
  );
}

/**
 * The request headers to pass on, or `null` when they need no change. On the sign-in routes it attaches
 * the server-only `x-qrew-proxy-secret` header so Qrew trusts `x-forwarded-for` for per-visitor
 * rate limiting. A brand header sent by the caller never reaches the app.
 */
function forwardedHeaders(request: NextRequest, brand: string | null): Headers | null {
  const headers = new Headers(request.headers);
  let changed = false;

  if (brand) {
    headers.set(CLIENT_BRAND_HEADER, brand);
    changed = true;
  } else if (headers.has(CLIENT_BRAND_HEADER)) {
    headers.delete(CLIENT_BRAND_HEADER);
    changed = true;
  }

  if (isAuthProxyPath(request.nextUrl.pathname)) {
    const secret = process.env.QREW_PROXY_SHARED_SECRET?.trim() || "";
    if (secret) {
      headers.set(PROXY_SECRET_HEADER, secret);
      changed = true;
    } else if (headers.has(PROXY_SECRET_HEADER)) {
      headers.delete(PROXY_SECRET_HEADER);
      changed = true;
    }
  }

  return changed ? headers : null;
}

function htmlPage(body: string, status: number): NextResponse {
  return new NextResponse(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

function temporaryOrPermanentRedirect(url: string, status: 307 | 308): NextResponse {
  const response = NextResponse.redirect(url, status);
  // Browsers keep a 308 for good: after a change of primary address two of them could loop.
  response.headers.set("cache-control", "no-store");
  return response;
}

async function serveClientHost(request: NextRequest, hostname: string): Promise<NextResponse> {
  const lookup = await lookupPublicHost(hostname);
  if (lookup.kind === "not-set-up") return htmlPage(NOT_SET_UP_PAGE, 404);
  if (lookup.kind === "unavailable") return htmlPage(UNAVAILABLE_PAGE, 503);

  const { tenantSlug, brand, isPrimary, primaryHost } = lookup.host;
  const { pathname, search, protocol } = request.nextUrl;

  // With no primary chosen yet, an active address is served as it is.
  if (!isPrimary && primaryHost && primaryHost !== hostname) {
    return temporaryOrPermanentRedirect(`https://${primaryHost}${pathname}${search}`, 308);
  }

  if (pathname === "/favicon.ico") {
    return brand.iconUrl?.startsWith("https://")
      ? temporaryOrPermanentRedirect(brand.iconUrl, 307)
      : new NextResponse(null, { status: 404 });
  }

  const scheme = request.headers.get("x-forwarded-proto") ?? protocol.replace(":", "");
  const decision = decideClientPath(pathname, tenantSlug);
  if (decision === "root") {
    const origin = `${scheme}://${request.headers.get("host") ?? request.nextUrl.host}`;
    return temporaryOrPermanentRedirect(`${origin}/t/${encodeURIComponent(tenantSlug)}${search}`, 307);
  }

  const headers = forwardedHeaders(
    request,
    encodeClientBrand({ name: brand.displayName, iconUrl: brand.iconUrl }),
  );
  const init = headers ? { request: { headers } } : undefined;
  const response =
    decision === "allow"
      ? NextResponse.next(init)
      : NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url), init);

  if (request.cookies.get(CLIENT_TENANT_COOKIE)?.value !== tenantSlug) {
    response.cookies.set(CLIENT_TENANT_COOKIE, tenantSlug, {
      path: "/",
      sameSite: "lax",
      secure: scheme === "https",
    });
  }
  return response;
}

/**
 * In `http` mode: Qrew's own addresses serve the whole app; any other host is a client address,
 * which opens its own tenant only (ADR-0012 sections 1 and 2). Mock and hybrid modes pass through.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  if (parseApiMode(process.env.NEXT_PUBLIC_API_MODE) !== "http") {
    return NextResponse.next();
  }

  const hostname = normalizeHost(request.headers.get("host") ?? request.nextUrl.host);
  if (!isQrewHost(hostname)) return serveClientHost(request, hostname);

  const headers = forwardedHeaders(request, null);
  return headers ? NextResponse.next({ request: { headers } }) : NextResponse.next();
}

export const config = {
  // Static files are skipped, so a client address is not looked up once per asset.
  matcher: ["/((?!_next/|assets/|mockServiceWorker\\.js).*)"],
};
