import { describe, expect, it } from "vitest";
import { HTTP_ALLOWED_VIEWS, isRouteAvailableInMode } from "../http-route-availability";
import { getRoutePolicy, ROUTE_POLICIES } from "../route-policies";
import type { WorkspaceId } from "../types";

describe("http-route-availability", () => {
  describe("happy paths", () => {
    it("allows the views that call a real Qrew endpoint in http mode", () => {
      const allowed: [WorkspaceId, string][] = [
        ["qrew-account", "hub"],
        ["qrew-account", "tenants"],
        ["platform", "tenants"],
        ["tenant", "overview"],
        ["tenant", "offices"],
        ["tenant", "members"],
        ["tenant", "roles"],
        ["office", "dashboard"],
        ["office", "overview"],
        ["office", "products"],
        ["office", "inventory"],
        ["office", "orders"],
        ["office", "clients"],
        ["office-config", "roles"],
        ["office-config", "roles-permissions"],
      ];
      for (const [workspace, view] of allowed) {
        expect(isRouteAvailableInMode(workspace, view, "http"), `${workspace}/${view}`).toBe(true);
      }
    });

    it("keeps the profile page reachable in http mode", () => {
      expect(isRouteAvailableInMode("super-admin", "profile", "http", true)).toBe(true);
      expect(getRoutePolicy("super-admin", "profile", true, "http")).toEqual({
        kind: "authenticated",
      });
    });
  });

  describe("edge cases", () => {
    it("allows everything in mock and hybrid mode", () => {
      for (const mode of ["mock", "hybrid"] as const) {
        expect(isRouteAvailableInMode("super-admin", "overview", mode)).toBe(true);
        expect(isRouteAvailableInMode("office", "suppliers", mode)).toBe(true);
      }
    });

    it("decides every ROUTE_POLICIES key: allow-listed keys keep a policy, the rest are denied", () => {
      for (const [workspace, policies] of Object.entries(ROUTE_POLICIES)) {
        for (const view of Object.keys(policies ?? {})) {
          const id = workspace as WorkspaceId;
          const allowed = HTTP_ALLOWED_VIEWS[id]?.includes(view) ?? false;
          expect(isRouteAvailableInMode(id, view, "http"), `${workspace}/${view}`).toBe(allowed);
          const policy = getRoutePolicy(id, view, false, "http");
          if (allowed) {
            expect(policy, `${workspace}/${view} keeps its policy`).not.toBeNull();
          } else {
            expect(policy, `${workspace}/${view} is denied`).toBeNull();
          }
        }
      }
    });

    it("only allow-lists views that have a route policy or a known alias", () => {
      const aliases = new Set(["office/customers"]);
      for (const [workspace, views] of Object.entries(HTTP_ALLOWED_VIEWS)) {
        for (const view of views ?? []) {
          const known =
            ROUTE_POLICIES[workspace as WorkspaceId]?.[view] !== undefined ||
            aliases.has(`${workspace}/${view}`);
          expect(known, `${workspace}/${view} has no route policy`).toBe(true);
        }
      }
    });
  });

  describe("error cases", () => {
    it("denies unlisted and newly added screens in http mode", () => {
      const denied: [WorkspaceId, string][] = [
        ["office", "files"],
        ["office", "financials"],
        ["office", "staffs"],
        ["office-admin", "invoice"],
        ["tenant-super-admin", "settings"],
        ["platform", "audit-log"],
        ["platform", "overview"],
        ["platform", "archive"],
        ["office-config", "products-config"],
        ["super-admin", "overview"],
        ["department", "overview"],
        ["member", "overview"],
        ["docs", "api-contracts"],
        ["office", "brand-new-view"],
      ];
      for (const [workspace, view] of denied) {
        expect(isRouteAvailableInMode(workspace, view, "http"), `${workspace}/${view}`).toBe(false);
        expect(getRoutePolicy(workspace, view, false, "http")).toBeNull();
      }
    });
  });
});
