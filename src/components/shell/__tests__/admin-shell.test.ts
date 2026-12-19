import { describe, expect, it } from "vitest";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { ApiError } from "@/api/errors";
import type { SessionResponseDto, TenantWithRoleDto } from "@/contracts";
import {
  isPlatformAdminDenied,
  isPlatformAdminSnapshot,
  resolveAdminOutcome,
  resolveHttpShellSession,
  resolveShellRouteScope,
} from "../http-shell-data";
import { describeShellError } from "../shell-error-message";
import { tenantPortalSlug } from "../useShellSignOut";

const ME = {
  id: "0190aaaa-0000-7000-8000-000000000001",
  email: "admin@qrew.example",
  name: "Platform Admin",
  emailVerified: true,
  mfaEnabled: false,
};
const SESSION: SessionResponseDto = { authenticated: true, user: ME };
const IDENTITY = { id: ME.id, name: ME.name, email: ME.email };

const ok = <T>(data: T) => ({ data, error: null, isPending: false });
const failedWith = (status: number, code: string) => ({
  data: undefined,
  error: new ApiError({ status, code, message: "raw api text" }),
  isPending: false,
});
const ADMIN_DENIED = failedWith(403, "PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED");

const PLATFORM_GRANTS = { grants: [{ scope: { type: "platform" as const }, permissions: [] }] };
const TENANT_GRANTS = {
  grants: [
    {
      scope: { type: "tenant" as const, tenantId: "0190aaaa-0000-7000-8000-0000000000a1" },
      permissions: [],
    },
  ],
};

const TENANT: TenantWithRoleDto = {
  id: "0190aaaa-0000-7000-8000-0000000000a1",
  name: "Harbor Shop",
  slug: "harbor-shop",
  status: "active",
  createdAt: "2026-12-01T00:00:00.000Z",
  roleKey: "owner",
  membershipStatus: "active",
};

describe("platform admin shell", () => {
  describe("happy paths", () => {
    it("builds an admin shell from /me alone when the tenant list is skipped", () => {
      expect(
        resolveHttpShellSession({
          hasTenantSlug: false,
          me: ok(SESSION),
          skipAccountTenants: true,
        })
      ).toEqual({ kind: "ready", identity: IDENTITY, accountTenants: [] });
    });

    it("still loads the tenant list for a customer on the account hub", () => {
      expect(
        resolveHttpShellSession({
          hasTenantSlug: false,
          me: ok(SESSION),
          accountTenants: ok([TENANT]),
        })
      ).toEqual({ kind: "ready", identity: IDENTITY, accountTenants: [TENANT] });
    });

    it("recognises a platform grant as an administrator and a tenant grant as a customer", () => {
      expect(isPlatformAdminSnapshot(PLATFORM_GRANTS)).toBe(true);
      expect(isPlatformAdminSnapshot(TENANT_GRANTS)).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("lets an admin open platform and super-admin routes that carry slugs", () => {
      for (const workspace of ["platform", "super-admin"] as const) {
        expect(
          resolveAdminOutcome({ platformAdmin: true, workspace, hasTenantSlug: true })
        ).toBeNull();
      }
    });

    it("sends no slug to the customer portal on a platform route", () => {
      const tenantConfig = resolveShellRouteScope(
        { tenantSlug: "harbor-shop" as TenantSlug },
        { workspace: "platform", isProfile: false }
      );
      expect(tenantConfig).toMatchObject({ hasTenantSlug: false, tenantSlug: "", portalTarget: {} });
      const officeConfig = resolveShellRouteScope(
        { tenantSlug: "harbor-shop" as TenantSlug, officeSlug: "main" as OfficeSlug },
        { workspace: "platform", isProfile: false }
      );
      expect(officeConfig).toMatchObject({ hasTenantSlug: false, tenantSlug: "", portalTarget: {} });
      expect(officeConfig.adminRoute).toBe(true);
    });

    it("still resolves customer slugs through the portal", () => {
      const target = { tenantSlug: "harbor-shop" as TenantSlug, officeSlug: "main" as OfficeSlug };
      for (const workspace of ["tenant", "office", "office-config"] as const) {
        expect(resolveShellRouteScope(target, { workspace, isProfile: false })).toMatchObject({
          adminRoute: false,
          hasTenantSlug: true,
          tenantSlug: "harbor-shop",
          portalTarget: target,
        });
      }
    });

    it("sends an admin on an account route to /platform/tenants", () => {
      expect(
        resolveAdminOutcome({ platformAdmin: true, workspace: "qrew-account", hasTenantSlug: false })
      ).toEqual({ kind: "redirect", to: "/platform/tenants" });
    });

    it("explains the denial for an admin on a tenant or office route", () => {
      expect(
        resolveAdminOutcome({ platformAdmin: true, workspace: "tenant", hasTenantSlug: true })
      ).toEqual({ kind: "denied" });
      expect(
        resolveAdminOutcome({ platformAdmin: true, workspace: "office", hasTenantSlug: true })
      ).toEqual({ kind: "denied" });
      expect(
        resolveAdminOutcome({ platformAdmin: true, workspace: "office-config", hasTenantSlug: true })
      ).toEqual({ kind: "denied" });
    });

    it("leaves platform, super-admin and profile routes alone for an admin", () => {
      for (const workspace of ["platform", "super-admin"] as const) {
        expect(
          resolveAdminOutcome({ platformAdmin: true, workspace, hasTenantSlug: false })
        ).toBeNull();
      }
    });

    it("never redirects a customer", () => {
      expect(
        resolveAdminOutcome({ platformAdmin: false, workspace: "qrew-account", hasTenantSlug: false })
      ).toBeNull();
    });

    it("signs out of the tenant portal only on /t/{slug} routes", () => {
      expect(tenantPortalSlug("/t/harbor-shop/sign-in")).toBe("harbor-shop");
      expect(tenantPortalSlug("/tenant/harbor-shop/overview")).toBeNull();
      expect(tenantPortalSlug("/platform/tenants")).toBeNull();
    });
  });

  describe("error cases", () => {
    it("turns /tenants 403 PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED into an admin session, not an error", () => {
      const session = resolveHttpShellSession({
        hasTenantSlug: false,
        me: ok(SESSION),
        accountTenants: ADMIN_DENIED,
      });
      expect(session).toEqual({
        kind: "ready",
        identity: IDENTITY,
        accountTenants: [],
        platformAdmin: true,
      });
      expect(isPlatformAdminDenied(ADMIN_DENIED.error)).toBe(true);
    });

    it("keeps any other /tenants failure as an error", () => {
      expect(
        resolveHttpShellSession({
          hasTenantSlug: false,
          me: ok(SESSION),
          accountTenants: failedWith(500, "INTERNAL_ERROR"),
        })
      ).toMatchObject({ kind: "error", source: "universal" });
      expect(isPlatformAdminDenied(new ApiError({ status: 403, code: "FORBIDDEN", message: "x" }))).toBe(
        false
      );
    });

    it("describes known codes in plain words and never shows the raw API text", () => {
      const denied = describeShellError(ADMIN_DENIED.error);
      expect(denied).toContain("Platform administrators");
      expect(denied).not.toContain("raw api text");
      expect(describeShellError(failedWith(0, "NETWORK_ERROR").error)).toContain("connection");
      expect(describeShellError(failedWith(503, "UNAVAILABLE").error)).toContain("trouble");
      expect(describeShellError(failedWith(403, "FORBIDDEN").error)).toContain("access");
      expect(describeShellError(new Error("boom"))).toContain("Something went wrong");
      expect(describeShellError(null)).toContain("sign out");
    });
  });
});
