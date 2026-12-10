import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildBackendRewrites,
  matchesPassthroughPrefix,
  parseApiMode,
  parseHttpPassthrough,
} from "../config";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("api config and passthrough matching", () => {
  describe("happy paths", () => {
    it("parses supported API_MODE values", () => {
      expect(parseApiMode("mock")).toBe("mock");
      expect(parseApiMode("hybrid")).toBe("hybrid");
      expect(parseApiMode("http")).toBe("http");
    });

    it("parses comma-separated NEXT_PUBLIC_HTTP_PASSTHROUGH prefixes", () => {
      expect(parseHttpPassthrough("/api/v1/me,/api/v1/tenants")).toEqual([
        "/api/v1/me",
        "/api/v1/tenants",
      ]);
    });

    it("matches exact prefixes and nested child routes", () => {
      const prefixes = ["/api/v1/me", "/api/v1/tenants"];
      expect(matchesPassthroughPrefix("/api/v1/me", prefixes)).toBe(true);
      expect(matchesPassthroughPrefix("/api/v1/tenants/123/offices", prefixes)).toBe(true);
      expect(matchesPassthroughPrefix("/api/v1/platform/tenants", prefixes)).toBe(false);
    });

    it("builds /api/v1 and /api/auth rewrites for a valid QREW_BACKEND_ORIGIN", async () => {
      expect(buildBackendRewrites("http://127.0.0.1:4000")).toEqual([
        { source: "/api/v1/:path*", destination: "http://127.0.0.1:4000/api/v1/:path*" },
        { source: "/api/auth/:path*", destination: "http://127.0.0.1:4000/api/auth/:path*" },
      ]);

      vi.stubEnv("QREW_BACKEND_ORIGIN", "https://api.staging.qrew.example");
      const { default: nextConfig } = await import("../../../next.config");
      expect(await nextConfig.rewrites?.()).toEqual([
        {
          source: "/api/v1/:path*",
          destination: "https://api.staging.qrew.example/api/v1/:path*",
        },
        {
          source: "/api/auth/:path*",
          destination: "https://api.staging.qrew.example/api/auth/:path*",
        },
      ]);
    });
  });

  describe("edge cases", () => {
    it("normalizes empty, whitespace-padded, missing-slash, duplicate, and trailing-slash entries", () => {
      expect(parseHttpPassthrough("")).toEqual([]);
      expect(parseHttpPassthrough(" , / , ")).toEqual([]);
      expect(
        parseHttpPassthrough(" /api/v1/me/ , api/v1/tenants// , /api/v1/me , ")
      ).toEqual(["/api/v1/me", "/api/v1/tenants"]);
    });

    it("enforces segment boundaries so /api/v1/tenant does not match /api/v1/tenants-extra", () => {
      const prefixes = ["/api/v1/tenant"];
      expect(matchesPassthroughPrefix("/api/v1/tenant", prefixes)).toBe(true);
      expect(matchesPassthroughPrefix("/api/v1/tenant/", prefixes)).toBe(true);
      expect(matchesPassthroughPrefix("/api/v1/tenant/123", prefixes)).toBe(true);
      expect(matchesPassthroughPrefix("/api/v1/tenants", prefixes)).toBe(false);
      expect(matchesPassthroughPrefix("/api/v1/tenants-extra", prefixes)).toBe(false);
    });

    it("strips configured basePath and trailing slashes when matching", () => {
      const prefixes = ["/api/v1/me"];
      expect(matchesPassthroughPrefix("/wiring.qrew/api/v1/me", prefixes, "/wiring.qrew")).toBe(
        true
      );
      expect(matchesPassthroughPrefix("/wiring.qrew/api/v1/me/", prefixes, "/wiring.qrew/")).toBe(
        true
      );
      expect(matchesPassthroughPrefix("/wiring.qrew/api/v1/other", prefixes, "/wiring.qrew")).toBe(
        false
      );
      expect(matchesPassthroughPrefix("/api/v1/me", [], "")).toBe(false);
      expect(matchesPassthroughPrefix("/api/v1/me", ["/api/v1/me/"], "")).toBe(true);
    });

    it("strips trailing slashes and paths on QREW_BACKEND_ORIGIN and omits rewrites when unset", async () => {
      expect(buildBackendRewrites("  http://localhost:4000///  ")).toEqual([
        { source: "/api/v1/:path*", destination: "http://localhost:4000/api/v1/:path*" },
        { source: "/api/auth/:path*", destination: "http://localhost:4000/api/auth/:path*" },
      ]);
      expect(buildBackendRewrites("http://localhost:4000/ignored?x=1#y")).toEqual([
        { source: "/api/v1/:path*", destination: "http://localhost:4000/api/v1/:path*" },
        { source: "/api/auth/:path*", destination: "http://localhost:4000/api/auth/:path*" },
      ]);
      expect(buildBackendRewrites(undefined)).toEqual([]);
      expect(buildBackendRewrites("   ")).toEqual([]);

      vi.stubEnv("QREW_BACKEND_ORIGIN", "");
      const { default: nextConfig } = await import("../../../next.config");
      expect(nextConfig.rewrites).toBeUndefined();
    });
  });

  describe("error cases", () => {
    it("falls back safely to mock for unknown NEXT_PUBLIC_API_MODE values", () => {
      expect(parseApiMode(undefined)).toBe("mock");
      expect(parseApiMode("")).toBe("mock");
      expect(parseApiMode("staging")).toBe("mock");
      expect(parseApiMode("MOCK")).toBe("mock");
    });

    it("returns zero rewrites for malformed or non-HTTP QREW_BACKEND_ORIGIN values", () => {
      expect(buildBackendRewrites("not-a-url")).toEqual([]);
      expect(buildBackendRewrites("javascript:alert(1)")).toEqual([]);
      expect(buildBackendRewrites("ftp://backend.local")).toEqual([]);
    });
  });
});
