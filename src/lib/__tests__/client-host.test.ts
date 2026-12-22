import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveSignInUrlForPath, universalSignInPath } from "../auth-redirect";
import {
  CLIENT_TENANT_COOKIE,
  decideClientPath,
  encodeClientBrand,
  isQrewHost,
  normalizeHost,
  parseClientBrand,
  readClientTenantSlug,
} from "../client-host";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("client addresses", () => {
  describe("happy paths", () => {
    it.each([
      "/t/acme",
      "/t/acme/sign-in",
      "/t/acme/invitations/accept",
      "/tenant/acme/overview",
      "/tenant-super-admin/acme/overview",
      "/office/acme/main/orders",
      "/office-admin/acme/main/roles",
      "/office-config/acme/main/theme",
      "/tenant-landing/acme",
      "/profile",
      "/api/auth/sign-in/email",
      "/api/v1/me",
      "/api/v1/t/acme/access-context",
    ])("serves %s", (path) => {
      expect(decideClientPath(path, "acme")).toBe("allow");
    });

    it("sends a signed-out visitor on a client address to the tenant's sign-in", () => {
      vi.stubGlobal("document", { cookie: `a=1; ${CLIENT_TENANT_COOKIE}=acme` });

      expect(resolveSignInUrlForPath("/tenant/acme/overview")).toBe(
        "/t/acme/sign-in?next=%2Ftenant%2Facme%2Foverview",
      );
    });

    it("sends a signed-out visitor of /profile on a client address to the tenant's sign-in", () => {
      vi.stubGlobal("document", { cookie: `${CLIENT_TENANT_COOKIE}=acme` });

      expect(resolveSignInUrlForPath("/profile")).toBe("/t/acme/sign-in?next=%2Fprofile");
    });

    it("keeps the universal sign-in on Qrew's own addresses", () => {
      expect(universalSignInPath()).toBe("/sign-in");
    });

    it("round-trips a brand with non-ASCII text through a header value", () => {
      const brand = { name: "Åcme ঢাকা", iconUrl: null };

      expect(parseClientBrand(encodeClientBrand(brand))).toEqual(brand);
    });
  });

  describe("edge cases", () => {
    it("normalises a Host header", () => {
      expect(normalizeHost("App.Client.Example.:443")).toBe("app.client.example");
      expect(normalizeHost("[::1]:3000")).toBe("[::1]");
    });

    it("counts only deployments, IP addresses and dotless names as Qrew's own", () => {
      for (const host of [
        "qrew.vercel.app",
        "someone.github.io",
        "localhost",
        "devbox",
        "127.0.0.1",
        "192.168.1.20",
        "[::1]",
      ]) {
        expect(isQrewHost(host), host).toBe(true);
      }
      for (const host of [
        "vercel.app.client.example",
        "app.localhost",
        "app.acme.com",
        "evilvercel.app",
        "",
      ]) {
        expect(isQrewHost(host), host).toBe(false);
      }
    });

    it("treats / as the tenant's front door", () => {
      expect(decideClientPath("/", "acme")).toBe("root");
    });
  });

  describe("error cases", () => {
    it.each([
      "/tenant",
      "/t/ACME",
      "/t/acme-2",
      "/department/1/overview",
      "/member/1/overview",
      "/docs/database-schema",
      "/profile/extra",
      "/api/docs/erd",
      "/api/v1/super-admin/platform-users",
      "/api/v1/%70latform/tenants",
      "/api/v1/platform%2Ftenants",
      "/api/v1/Platform/tenants",
      "/api/v1/T/other/access-context",
      "/%2e%2e/platform",
      "/t/%E0%A4%A",
    ])("does not serve %s", (path) => {
      expect(decideClientPath(path, "acme")).toBe("not-found");
    });

    it("ignores a tenant cookie or brand header that is not well formed", () => {
      expect(readClientTenantSlug(`${CLIENT_TENANT_COOKIE}=../sign-in`)).toBeNull();
      expect(parseClientBrand("%7Bbroken")).toBeNull();
      expect(parseClientBrand(null)).toBeNull();
    });
  });
});
