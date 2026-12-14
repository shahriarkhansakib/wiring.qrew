import { NextResponse, type NextRequest } from "next/server";
import { parseApiMode } from "@/api/config";

export const PROXY_SECRET_HEADER = "x-qrew-proxy-secret";

export function isAuthProxyPath(pathname: string): boolean {
  return pathname === "/api/auth" || pathname.startsWith("/api/auth/");
}

/**
 * Attaches the server-only `x-qrew-proxy-secret` header on `/api/auth/*` requests
 * in `http` mode so Qrew trusts `x-forwarded-for` for per-visitor rate limiting.
 */
export function proxy(request: NextRequest): NextResponse {
  const mode = parseApiMode(process.env.NEXT_PUBLIC_API_MODE);
  if (mode !== "http" || !isAuthProxyPath(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const secret = process.env.QREW_PROXY_SHARED_SECRET?.trim() || "";
  if (secret) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(PROXY_SECRET_HEADER, secret);
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  if (request.headers.has(PROXY_SECRET_HEADER)) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.delete(PROXY_SECRET_HEADER);
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/auth/:path*"],
};
