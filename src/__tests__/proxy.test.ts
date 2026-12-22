import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";
import { config as proxyConfig, PROXY_SECRET_HEADER, proxy } from "../proxy";

function overrideHeaderList(response: Response): string[] {
  const raw = response.headers.get("x-middleware-override-headers");
  if (!raw) return [];
  return raw.split(",").map((entry) => entry.trim().toLowerCase());
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("auth proxy header forwarding", () => {
  describe("happy paths", () => {
    it("sets x-qrew-proxy-secret on /api/auth/* in http mode and preserves x-forwarded-for", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
      vi.stubEnv("QREW_PROXY_SHARED_SECRET", "  super-secret-value  ");

      const request = new NextRequest("https://wiring-qrew.vercel.app/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          "x-forwarded-for": "203.0.113.10",
          "content-type": "application/json",
        },
      });

      const response = await proxy(request);

      expect(overrideHeaderList(response)).toContain(PROXY_SECRET_HEADER);
      expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBe(
        "super-secret-value"
      );
      expect(response.headers.get("x-middleware-request-x-forwarded-for")).toBe("203.0.113.10");
      expect(response.headers.get(PROXY_SECRET_HEADER)).toBeNull();
    });

    it("matches pages and API paths, skips static files and adds no secret to /api/v1/*", async () => {
      const matches = (url: string) =>
        unstable_doesMiddlewareMatch({ config: proxyConfig, nextConfig, url });

      for (const url of ["/", "/t/sst", "/api/auth/sign-in/email", "/api/v1/me", "/favicon.ico"]) {
        expect(matches(url), url).toBe(true);
      }
      for (const url of [
        "/_next/static/chunks/app.js",
        "/_next/image",
        "/assets/logo.png",
        "/mockServiceWorker.js",
      ]) {
        expect(matches(url), url).toBe(false);
      }

      vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
      vi.stubEnv("QREW_PROXY_SHARED_SECRET", "super-secret-value");

      const apiV1Request = new NextRequest("https://wiring-qrew.vercel.app/api/v1/me");
      const response = await proxy(apiV1Request);

      expect(response.headers.get("x-middleware-override-headers")).toBeNull();
      expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBeNull();
    });
  });

  describe("edge cases", () => {
    it("passes through untouched when QREW_PROXY_SHARED_SECRET is unset or whitespace-only", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
      vi.stubEnv("QREW_PROXY_SHARED_SECRET", "   ");

      const request = new NextRequest("https://wiring-qrew.vercel.app/api/auth/get-session", {
        headers: { "x-forwarded-for": "203.0.113.10" },
      });

      const response = await proxy(request);

      expect(response.headers.get("x-middleware-override-headers")).toBeNull();
      expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBeNull();
    });

    it("does nothing in mock mode even when QREW_PROXY_SHARED_SECRET is set", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "mock");
      vi.stubEnv("QREW_PROXY_SHARED_SECRET", "super-secret-value");

      const request = new NextRequest("https://wiring-qrew.vercel.app/api/auth/sign-in/email");
      const response = await proxy(request);

      expect(response.headers.get("x-middleware-override-headers")).toBeNull();
      expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBeNull();
    });

    it("does nothing in hybrid mode even when QREW_PROXY_SHARED_SECRET is set", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "hybrid");
      vi.stubEnv("QREW_PROXY_SHARED_SECRET", "super-secret-value");

      const request = new NextRequest("https://wiring-qrew.vercel.app/api/auth/sign-in/email");
      const response = await proxy(request);

      expect(response.headers.get("x-middleware-override-headers")).toBeNull();
      expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBeNull();
    });
  });

  describe("error cases", () => {
    it("overwrites any browser-supplied x-qrew-proxy-secret with the configured secret", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
      vi.stubEnv("QREW_PROXY_SHARED_SECRET", "real-secret");

      const request = new NextRequest("https://wiring-qrew.vercel.app/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          "x-qrew-proxy-secret": "attacker",
          "x-forwarded-for": "198.51.100.42",
        },
      });

      const response = await proxy(request);

      expect(overrideHeaderList(response)).toContain(PROXY_SECRET_HEADER);
      expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBe(
        "real-secret"
      );
      expect(response.headers.get("x-middleware-request-x-forwarded-for")).toBe("198.51.100.42");
    });

    it("strips a browser-supplied x-qrew-proxy-secret when the secret is unset in http mode", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
      vi.stubEnv("QREW_PROXY_SHARED_SECRET", "");

      const request = new NextRequest("https://wiring-qrew.vercel.app/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          host: "wiring-qrew.vercel.app",
          "x-qrew-proxy-secret": "attacker",
          "x-forwarded-for": "198.51.100.42",
        },
      });

      const response = await proxy(request);
      const overridden = overrideHeaderList(response);

      expect(overridden.length).toBeGreaterThan(0);
      expect(overridden).not.toContain(PROXY_SECRET_HEADER);
      expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBeNull();
      expect(response.headers.get("x-middleware-request-x-forwarded-for")).toBe("198.51.100.42");
    });
  });
});
