import { describe, expect, it } from "vitest";
import type { AccessSnapshotDto } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { isDemoPersonasEnabled } from "../PersonaModal";
import { checkRouteGuardAccess, shouldRedirectUnauthenticated } from "../RouteGuard";
import { resolveHttpDisallowedViewRedirect } from "@/lib/http-route-availability";

function futureIso(offsetMs: number = 15 * 60 * 1000): string {
  return new Date(Date.now() + offsetMs).toISOString();
}

function makeSnapshot(overrides: Partial<AccessSnapshotDto> = {}): AccessSnapshotDto {
  return {
    catalogVersion: "1.0.0",
    subject: {
      userId: SEED_IDS.user.sakib,
      email: "sakib@qrew.io",
      name: "Sakib",
    },
    grants: [],
    entitlements: [],
    issuedAt: new Date().toISOString(),
    expiresAt: futureIso(),
    ...overrides,
  };
}

describe("RouteGuard & persona gating", () => {
  describe("happy paths", () => {
    it("allows Platform Owner on platform/tenants and super-admin/platform-access", () => {
      const snapshot = makeSnapshot({
        grants: [
          {
            scope: { type: "platform" },
            permissions: ["platform.tenant.read", "platform.member.add"],
          },
        ],
      });

      expect(checkRouteGuardAccess(snapshot, "platform", "tenants", {})).toEqual({ allowed: true });
      expect(checkRouteGuardAccess(snapshot, "super-admin", "platform-access", {})).toEqual({
        allowed: true,
      });
    });

    it("allows Office Staff on their assigned office and member workspace", () => {
      const snapshot = makeSnapshot({
        subject: { userId: SEED_IDS.user.nusrat, email: "nusrat@sst.com", name: "Nusrat Jahan" },
        grants: [
          {
            scope: {
              type: "office",
              tenantId: SEED_IDS.tenant.sst,
              officeId: SEED_IDS.office.chittagong,
            },
            permissions: ["office.ops.file.read"],
          },
          {
            scope: {
              type: "member",
              tenantId: SEED_IDS.tenant.sst,
              officeId: SEED_IDS.office.chittagong,
              userId: SEED_IDS.user.nusrat,
            },
            permissions: ["office.workspace.read"],
          },
        ],
        entitlements: [
          {
            tenantId: SEED_IDS.tenant.sst,
            officeId: SEED_IDS.office.chittagong,
            modules: ["ops_files", "workspace_tasks"],
          },
        ],
      });

      expect(
        checkRouteGuardAccess(snapshot, "office", "files", {
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        })
      ).toEqual({ allowed: true });

      expect(
        checkRouteGuardAccess(snapshot, "member", "overview", {
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
          userId: SEED_IDS.user.nusrat,
        })
      ).toEqual({ allowed: true });
    });

    it("enables demo personas in mock mode", () => {
      expect(isDemoPersonasEnabled("mock")).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("returns loading when snapshot is null so RouteGuard shows fallback without flashing", () => {
      expect(checkRouteGuardAccess(null, "platform", "tenants", {})).toEqual({
        allowed: false,
        reason: "loading",
      });
    });

    it("allows /profile for any authenticated user with a valid snapshot", () => {
      const snapshot = makeSnapshot();
      expect(checkRouteGuardAccess(snapshot, "office", "profile", {}, true)).toEqual({
        allowed: true,
      });
    });
  });

  describe("error cases", () => {
    it("blocks Office Staff from /platform/tenants and /super-admin/platform-access with no-grant", () => {
      const officeStaff = makeSnapshot({
        subject: { userId: SEED_IDS.user.nusrat, email: "nusrat@sst.com", name: "Nusrat Jahan" },
        grants: [
          {
            scope: {
              type: "office",
              tenantId: SEED_IDS.tenant.sst,
              officeId: SEED_IDS.office.chittagong,
            },
            permissions: ["office.ops.file.read"],
          },
        ],
      });

      expect(checkRouteGuardAccess(officeStaff, "platform", "tenants", {})).toEqual({
        allowed: false,
        reason: "no-grant",
      });
      expect(checkRouteGuardAccess(officeStaff, "super-admin", "platform-access", {})).toEqual({
        allowed: false,
        reason: "no-grant",
      });
    });

    it("disables demo personas when API_MODE is http", () => {
      expect(isDemoPersonasEnabled("http")).toBe(false);
    });

    it("redirects unauthenticated workspace visits in http mode but not mock mode or public auth paths", () => {
      expect(shouldRedirectUnauthenticated("http", false, null, "/office/sst/chittagong-store/files")).toBe(true);
      expect(shouldRedirectUnauthenticated("http", true, null, "/office/sst/chittagong-store/files")).toBe(false);
      expect(shouldRedirectUnauthenticated("http", false, makeSnapshot(), "/office/sst/chittagong-store/files")).toBe(false);
      expect(shouldRedirectUnauthenticated("http", false, null, "/sign-in")).toBe(false);
      expect(shouldRedirectUnauthenticated("mock", false, null, "/office/sst/chittagong-store/files")).toBe(false);
    });

    it("keeps 403 permission denial on allowed http views while redirecting disallowed views", () => {
      const snapshot = makeSnapshot();
      expect(
        resolveHttpDisallowedViewRedirect(
          "office",
          "staffs",
          { tenantSlug: "test-shop", officeSlug: "main" },
          "http"
        )
      ).toBe("/office/test-shop/main/dashboard");
      expect(
        resolveHttpDisallowedViewRedirect(
          "office",
          "orders",
          { tenantSlug: "test-shop", officeSlug: "main" },
          "http"
        )
      ).toBeNull();
      expect(
        checkRouteGuardAccess(snapshot, "office", "orders", {
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        })
      ).toEqual({ allowed: false, reason: "no-grant" });
    });
  });
});
