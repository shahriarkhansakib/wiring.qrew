import { describe, expect, it, vi } from "vitest";
import {
  defaultOfficeView,
  HTTP_ALLOWED_VIEWS,
  isRouteAvailableInMode,
  resolveHttpDisallowedViewRedirect,
} from "../http-route-availability";
import { getRoutePolicy, ROUTE_POLICIES } from "../route-policies";
import type { WorkspaceId } from "../types";

describe("http-route-availability", () => {
  describe("happy paths", () => {
    it("allows the views that call a real Qrew endpoint in http mode", () => {
      const allowed: [WorkspaceId, string][] = [
        ["qrew-account", "hub"],
        ["platform", "overview"],
        ["platform", "tenants"],
        ["platform", "coverage"],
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
        ["office", "files"],
        ["office", "financials"],
        ["office", "wallets"],
        ["office", "requisitions"],
        ["office", "expenses"],
        ["office", "finances"],
        ["office-config", "overview"],
        ["office-config", "roles"],
        ["office-config", "roles-permissions"],
        ["office-config", "wallets-config"],
        ["office-config", "expenses-config"],
        ["office-config", "finances-config"],
        ["office-admin", "overview"],
        ["office-admin", "staffs-management"],
        ["office-admin", "staff"],
        ["office-admin", "roles"],
        ["office-admin", "roles-permissions"],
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
    it("defaults the office to dashboard in http, mock, and hybrid modes", async () => {
      expect(defaultOfficeView("http")).toBe("dashboard");
      expect(isRouteAvailableInMode("office", defaultOfficeView("http"), "http")).toBe(true);
      expect(getRoutePolicy("office", defaultOfficeView("http"), false, "http")).not.toBeNull();
      expect(defaultOfficeView("mock")).toBe("dashboard");
      expect(defaultOfficeView("hybrid")).toBe("dashboard");

      vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
      vi.resetModules();
      const { routes, parseRouteFromPathname } = await import("../routes");
      const defaultRoute = routes.office("sst" as never, "chittagong" as never);
      expect(defaultRoute.endsWith("/dashboard")).toBe(true);
      const parsed = parseRouteFromPathname("/office/sst/chittagong");
      expect(parsed.workspace).toBe("office");
      expect(isRouteAvailableInMode("office", parsed.view, "http")).toBe(true);
      vi.unstubAllEnvs();
      vi.resetModules();
    });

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

    it("redirects disallowed http-mode views to their workspace default view", () => {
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
          "office-config",
          "workflows",
          { tenantSlug: "test-shop", officeSlug: "main" },
          "http"
        )
      ).toBe("/office-config/test-shop/main/overview");
      expect(
        resolveHttpDisallowedViewRedirect(
          "office-admin",
          "invoice",
          { tenantSlug: "test-shop", officeSlug: "main" },
          "http"
        )
      ).toBe("/office-admin/test-shop/main/overview");
      expect(
        resolveHttpDisallowedViewRedirect("qrew-account", "tenants", {}, "http")
      ).toBe("/account/hub");
      expect(
        resolveHttpDisallowedViewRedirect("platform", "audit-log", {}, "http")
      ).toBe("/platform/overview");
      expect(
        resolveHttpDisallowedViewRedirect("tenant", "settings", { tenantSlug: "test-shop" }, "http")
      ).toBe("/tenant/test-shop/overview");
      expect(
        resolveHttpDisallowedViewRedirect(
          "office",
          "orders",
          { tenantSlug: "test-shop", officeSlug: "main" },
          "http"
        )
      ).toBeNull();
      expect(
        resolveHttpDisallowedViewRedirect(
          "office",
          "staffs",
          { tenantSlug: "test-shop", officeSlug: "main" },
          "mock"
        )
      ).toBeNull();
      expect(
        resolveHttpDisallowedViewRedirect("office", "staffs", {}, "http")
      ).toBeNull();
    });
  });

  describe("error cases", () => {
    it("denies unlisted and newly added screens in http mode", () => {
      const denied: [WorkspaceId, string][] = [
        ["office", "staffs"],
        ["office-admin", "invoice"],
        ["office-admin", "delivery-settings"],
        ["office-admin", "payment-settings"],
        ["tenant-super-admin", "settings"],
        ["platform", "audit-log"],
        ["platform", "archive"],
        ["office-config", "workflows"],
        ["office-config", "theme"],
        ["super-admin", "overview"],
        ["department", "overview"],
        ["member", "overview"],
        ["docs", "database-schema"],
        ["office", "brand-new-view"],
      ];
      for (const [workspace, view] of denied) {
        expect(isRouteAvailableInMode(workspace, view, "http"), `${workspace}/${view}`).toBe(false);
        expect(getRoutePolicy(workspace, view, false, "http")).toBeNull();
      }
    });
  });
});
