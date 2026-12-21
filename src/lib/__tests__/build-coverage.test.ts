import { describe, expect, it } from "vitest";
import type { AccessSnapshotDto } from "@/contracts";
import {
  getBuildCoverageEntries,
  isViewLive,
  isViewUnderConstruction,
  resolveCanonicalCoverageKey,
  ROUTE_VIEW_ALIASES,
} from "../build-coverage";
import { DataStore } from "../data-store";
import { HTTP_ALLOWED_VIEWS } from "../http-route-availability";
import { evaluateRoutePolicy, getRoutePolicy, ROUTE_POLICIES } from "../route-policies";
import { DEFAULT_CONTEXT_IDS, WORKSPACE_BLANK_TITLES } from "../routes";
import { SEED_IDS } from "../seed-ids";
import type { WorkspaceId } from "../types";
import { buildWorkspaceContext, getSidebarConfig } from "../workspace-config";

const FUTURE = "2099-01-01T00:00:00.000Z";

function makeSnapshot(permissions: AccessSnapshotDto["grants"][number]["permissions"]): AccessSnapshotDto {
  return {
    catalogVersion: "1.0.0",
    subject: {
      userId: SEED_IDS.user.sakib,
      email: "sakib@qrew.io",
      name: "Sakib",
    },
    grants: permissions.length > 0 ? [{ scope: { type: "platform" }, permissions }] : [],
    entitlements: [],
    issuedAt: "2026-12-10T00:00:00.000Z",
    expiresAt: FUTURE,
  };
}

describe("build-coverage", () => {
  describe("happy paths", () => {
    it("derives entries for every canonical registered view with status matching HTTP_ALLOWED_VIEWS", () => {
      const entries = getBuildCoverageEntries();
      expect(entries.length).toBeGreaterThan(0);

      for (const entry of entries) {
        const expectedStatus = HTTP_ALLOWED_VIEWS[entry.workspace]?.includes(entry.view)
          ? "live"
          : "under-construction";
        expect(entry.status, entry.id).toBe(expectedStatus);
        expect(entry.route.startsWith("/")).toBe(true);
        expect(entry.viewLabel.length).toBeGreaterThan(0);
        expect(entry.workspaceLabel.length).toBeGreaterThan(0);
      }

      const coverageEntry = entries.find((e) => e.id === "platform/coverage");
      expect(coverageEntry).toBeDefined();
      expect(coverageEntry?.status).toBe("live");
      expect(coverageEntry?.route).toBe("/platform/coverage");

      const accountHubEntry = entries.find((e) => e.id === "qrew-account/hub");
      expect(accountHubEntry?.viewLabel).toBe("Account Hub");
      expect(entries.some((e) => e.id === "qrew-account/tenants")).toBe(false);
      expect(entries.some((e) => e.workspace === "docs")).toBe(false);
    });

    it("marks Live views as not under construction and mock-only views as under construction", () => {
      expect(isViewLive("platform", "tenants")).toBe(true);
      expect(isViewLive("platform", "coverage")).toBe(true);
      expect(isViewUnderConstruction("platform", "tenants")).toBe(false);
      expect(isViewUnderConstruction("platform", "coverage")).toBe(false);

      expect(isViewLive("platform", "archive")).toBe(false);
      expect(isViewLive("office", "files")).toBe(true);
      expect(isViewLive("office", "financials")).toBe(false);
      expect(isViewUnderConstruction("platform", "archive")).toBe(true);
      expect(isViewUnderConstruction("office", "files")).toBe(false);
      expect(isViewUnderConstruction("office", "financials")).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("flips a view from under-construction to live when added to HTTP_ALLOWED_VIEWS", () => {
      const before = getBuildCoverageEntries();
      expect(before.find((e) => e.id === "platform/archive")?.status).toBe("under-construction");
      expect(isViewUnderConstruction("platform", "archive")).toBe(true);

      const extendedAllowed = {
        ...HTTP_ALLOWED_VIEWS,
        platform: [...(HTTP_ALLOWED_VIEWS.platform ?? []), "archive"],
      };
      const after = getBuildCoverageEntries(extendedAllowed);
      expect(after.find((e) => e.id === "platform/archive")?.status).toBe("live");
      expect(isViewUnderConstruction("platform", "archive", false, extendedAllowed)).toBe(false);
    });

    it("never marks profile, landing, or docs workspaces as under construction", () => {
      expect(isViewUnderConstruction("platform", "profile", true)).toBe(false);
      expect(isViewUnderConstruction("super-admin", "profile", false)).toBe(false);
      expect(isViewUnderConstruction("landing", "overview")).toBe(false);
      expect(isViewUnderConstruction("tenant-landing", "overview")).toBe(false);
      expect(isViewUnderConstruction("docs", "api-contracts")).toBe(false);
      expect(isViewUnderConstruction("docs", "ui-components/design-system")).toBe(false);
    });

    it("attaches underConstruction to sidebar items matching mock-only vs Live views", () => {
      const store = new DataStore();
      const ctx = buildWorkspaceContext(store, "platform", "overview", {
        tenantId: DEFAULT_CONTEXT_IDS.tenantId,
        officeId: DEFAULT_CONTEXT_IDS.officeId,
        deptId: DEFAULT_CONTEXT_IDS.deptId,
        userId: DEFAULT_CONTEXT_IDS.memberId,
      });
      const sidebar = getSidebarConfig(ctx);

      const tenantsItem = sidebar.items.find((i) => i.href.endsWith("/platform/tenants"));
      const coverageItem = sidebar.items.find((i) => i.href.endsWith("/platform/coverage"));
      const archiveItem = sidebar.items.find((i) => i.href.endsWith("/platform/archive"));

      expect(tenantsItem?.underConstruction).toBe(false);
      expect(coverageItem?.underConstruction).toBe(false);
      expect(archiveItem?.underConstruction).toBe(true);
    });
  });

  describe("error cases", () => {
    it("fails if any registered view in ROUTE_POLICIES or WORKSPACE_BLANK_TITLES is missing from coverage", () => {
      const entries = getBuildCoverageEntries();
      const byId = new Set(entries.map((e) => e.id));

      for (const [rawWorkspace, policies] of Object.entries(ROUTE_POLICIES)) {
        const workspace = rawWorkspace as WorkspaceId;
        if (workspace === "docs") continue;
        for (const view of Object.keys(policies ?? {})) {
          const canonical = resolveCanonicalCoverageKey(workspace, view);
          expect(
            byId.has(canonical),
            `Registered view ${workspace}/${view} (canonical ${canonical}) is missing from build coverage`
          ).toBe(true);
          if (ROUTE_VIEW_ALIASES[`${workspace}/${view}`]) {
            expect(byId.has(ROUTE_VIEW_ALIASES[`${workspace}/${view}`])).toBe(true);
          }
        }
      }

      for (const [rawWorkspace, views] of Object.entries(WORKSPACE_BLANK_TITLES)) {
        const workspace = rawWorkspace as WorkspaceId;
        for (const view of Object.keys(views)) {
          const canonical = resolveCanonicalCoverageKey(workspace, view);
          expect(
            byId.has(canonical),
            `Blank title view ${workspace}/${view} is missing from build coverage`
          ).toBe(true);
        }
      }
    });

    it("denies /platform/coverage when platform permission is missing", () => {
      const policy = getRoutePolicy("platform", "coverage");
      expect(policy).not.toBeNull();

      const unauthorized = makeSnapshot(["office.ecommerce.product.read"]);
      expect(evaluateRoutePolicy(policy, unauthorized, {})).toEqual({
        allowed: false,
        reason: "no-grant",
      });

      const authorized = makeSnapshot(["platform.read"]);
      expect(evaluateRoutePolicy(policy, authorized, {})).toEqual({ allowed: true });
    });
  });
});
