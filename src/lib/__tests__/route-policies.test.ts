import { describe, expect, it } from "vitest";
import type { AccessSnapshotDto } from "@/contracts";
import { DataStore } from "../data-store";
import { evaluateRoutePolicy, getRoutePolicy, ROUTE_POLICIES } from "../route-policies";
import { DEFAULT_CONTEXT_IDS, WORKSPACE_BLANK_TITLES } from "../routes";
import { SEED_IDS } from "../seed-ids";
import type { WorkspaceId } from "../types";
import { buildWorkspaceContext, getSidebarConfig } from "../workspace-config";

const NOW = Date.parse("2026-12-10T00:00:00.000Z");
const FUTURE = "2026-12-10T01:00:00.000Z";
const PAST = "2026-12-09T23:00:00.000Z";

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
    issuedAt: "2026-12-10T00:00:00.000Z",
    expiresAt: FUTURE,
    ...overrides,
  };
}

describe("route-policies", () => {
  describe("happy paths", () => {
    it("declares a policy for every view in WORKSPACE_BLANK_TITLES", () => {
      for (const [workspace, views] of Object.entries(WORKSPACE_BLANK_TITLES)) {
        for (const view of Object.keys(views)) {
          const policy = getRoutePolicy(workspace as WorkspaceId, view);
          expect(policy, `Missing policy for ${workspace}/${view}`).not.toBeNull();
        }
      }
    });

    it("attaches a policy to every sidebar item and footerAction across all authenticated workspaces", () => {
      const store = new DataStore();
      const workspaces: WorkspaceId[] = [
        "qrew-account",
        "platform",
        "super-admin",
        "tenant",
        "tenant-super-admin",
        "office-config",
        "office",
        "office-admin",
        "department",
        "member",
        "docs",
      ];

      for (const workspace of workspaces) {
        const ctx = buildWorkspaceContext(store, workspace, "overview", {
          tenantId: DEFAULT_CONTEXT_IDS.tenantId,
          officeId: DEFAULT_CONTEXT_IDS.officeId,
          deptId: DEFAULT_CONTEXT_IDS.deptId,
          userId: DEFAULT_CONTEXT_IDS.memberId,
        });
        const config = getSidebarConfig(ctx);
        for (const item of config.items) {
          expect(item.policy, `Missing sidebar item policy for ${workspace}: ${item.href}`).toBeTruthy();
        }
        if (config.footerAction) {
          expect(
            config.footerAction.policy,
            `Missing footerAction policy for ${workspace}: ${config.footerAction.href}`
          ).toBeTruthy();
        }
      }
    });

    it("allows Platform Owner on platform and super-admin routes", () => {
      const snapshot = makeSnapshot({
        grants: [
          {
            scope: { type: "platform" },
            permissions: ["platform:tenants:read", "platform:access:manage", "platform:themes:manage"],
          },
        ],
      });

      expect(
        evaluateRoutePolicy(getRoutePolicy("platform", "tenants"), snapshot, {}, NOW)
      ).toEqual({ allowed: true });
      expect(
        evaluateRoutePolicy(getRoutePolicy("super-admin", "platform-access"), snapshot, {}, NOW)
      ).toEqual({ allowed: true });
    });

    it("allows Office Staff on their assigned office and member routes", () => {
      const snapshot = makeSnapshot({
        subject: { userId: SEED_IDS.user.nusrat, email: "nusrat@sst.com", name: "Nusrat Jahan" },
        grants: [
          {
            scope: {
              type: "office",
              tenantId: SEED_IDS.tenant.sst,
              officeId: SEED_IDS.office.chittagong,
            },
            permissions: ["office:files:read", "office:clients:read"],
          },
          {
            scope: {
              type: "member",
              tenantId: SEED_IDS.tenant.sst,
              officeId: SEED_IDS.office.chittagong,
              userId: SEED_IDS.user.nusrat,
            },
            permissions: ["member:workspace:read"],
          },
        ],
      });

      expect(
        evaluateRoutePolicy(
          getRoutePolicy("office", "files"),
          snapshot,
          { tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong },
          NOW
        )
      ).toEqual({ allowed: true });

      expect(
        evaluateRoutePolicy(
          getRoutePolicy("member", "overview"),
          snapshot,
          {
            tenantId: SEED_IDS.tenant.sst,
            officeId: SEED_IDS.office.chittagong,
            userId: SEED_IDS.user.nusrat,
          },
          NOW
        )
      ).toEqual({ allowed: true });
    });
  });

  describe("edge cases", () => {
    it("allows any-of overview routes when the user holds at least one listed permission", () => {
      const snapshot = makeSnapshot({
        grants: [
          {
            scope: { type: "platform" },
            permissions: ["platform:audit:read"],
          },
        ],
      });

      expect(
        evaluateRoutePolicy(getRoutePolicy("platform", "overview"), snapshot, {}, NOW)
      ).toEqual({ allowed: true });
    });

    it("surfaces not-entitled when a feature-gated policy lacks plan entitlement", () => {
      const snapshot = makeSnapshot({
        grants: [
          {
            scope: { type: "tenant", tenantId: SEED_IDS.tenant.sst },
            permissions: ["tenant:roles:create"],
          },
        ],
        entitlements: [{ tenantId: SEED_IDS.tenant.sst, planKey: "starter", features: [] }],
      });

      const policy = {
        kind: "permission" as const,
        permissions: ["tenant:roles:create"],
        scope: (p: { tenantId?: string }) =>
          p.tenantId ? { type: "tenant" as const, tenantId: p.tenantId } : null,
      };

      expect(
        evaluateRoutePolicy(policy, snapshot, { tenantId: SEED_IDS.tenant.sst }, NOW)
      ).toEqual({ allowed: false, reason: "not-entitled" });
    });

    it("surfaces expired when snapshot.expiresAt is in the past, including authenticated routes", () => {
      const expiredSnapshot = makeSnapshot({ expiresAt: PAST });
      expect(
        evaluateRoutePolicy(getRoutePolicy("platform", "overview", true), expiredSnapshot, {}, NOW)
      ).toEqual({ allowed: false, reason: "expired" });
    });

    it("returns loading when snapshot is null", () => {
      expect(
        evaluateRoutePolicy(getRoutePolicy("platform", "tenants"), null, {}, NOW)
      ).toEqual({ allowed: false, reason: "loading" });
    });
  });

  describe("error cases", () => {
    it("denies Office Staff on platform, super-admin, and other tenant/office routes", () => {
      const officeStaffSnapshot = makeSnapshot({
        subject: { userId: SEED_IDS.user.nusrat, email: "nusrat@sst.com", name: "Nusrat Jahan" },
        grants: [
          {
            scope: {
              type: "office",
              tenantId: SEED_IDS.tenant.sst,
              officeId: SEED_IDS.office.chittagong,
            },
            permissions: ["office:files:read", "office:clients:read"],
          },
        ],
      });

      expect(
        evaluateRoutePolicy(getRoutePolicy("platform", "tenants"), officeStaffSnapshot, {}, NOW)
      ).toEqual({ allowed: false, reason: "no-grant" });

      expect(
        evaluateRoutePolicy(
          getRoutePolicy("super-admin", "platform-access"),
          officeStaffSnapshot,
          {},
          NOW
        )
      ).toEqual({ allowed: false, reason: "no-grant" });

      expect(
        evaluateRoutePolicy(
          getRoutePolicy("office", "files"),
          officeStaffSnapshot,
          { tenantId: SEED_IDS.tenant.apex, officeId: SEED_IDS.office.dhaka },
          NOW
        )
      ).toEqual({ allowed: false, reason: "no-grant" });
    });

    it("fails closed when a route policy is missing", () => {
      const snapshot = makeSnapshot({
        grants: [{ scope: { type: "platform" }, permissions: ["platform:tenants:read"] }],
      });
      expect(getRoutePolicy("platform", "nonexistent-view")).toBeNull();
      expect(
        evaluateRoutePolicy(getRoutePolicy("platform", "nonexistent-view"), snapshot, {}, NOW)
      ).toEqual({ allowed: false, reason: "no-grant" });
      expect(ROUTE_POLICIES.platform?.tenants).toBeDefined();
    });
  });
});
