import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { TenantPortalAccessContextDto } from "@/contracts";
import { tenantAccessLinks } from "@/components/shell/tenant-access-links";
import { resolveTenantWorkspaceState } from "../tenant-workspace-state";

const member = {
  entryScope: "office",
  canReturnToUniversalHub: false,
  membership: { permissions: [] },
} as unknown as TenantPortalAccessContextDto;
const owner = {
  entryScope: "tenant",
  canReturnToUniversalHub: true,
  membership: { permissions: ["tenant:read"] },
} as unknown as TenantPortalAccessContextDto;

const main = { name: "Main Store", slug: "main", status: "active" as const, permissions: [] };
const loaded = <T,>(data: T) => ({ data, error: null });
const failed = (status: number) => ({
  data: undefined,
  error: new ApiError({ status, code: "X", message: "Request failed" }),
});
const pending = { data: undefined, error: null };

describe("tenant workspace page", () => {
  describe("happy paths", () => {
    it("redirects a member to their office and an owner to the overview", () => {
      expect(resolveTenantWorkspaceState("shop", loaded(member), loaded([main]))).toEqual({
        kind: "redirect",
        to: expect.stringMatching(/^\/office\/shop\/main\//),
      });
      expect(resolveTenantWorkspaceState("shop", loaded(owner), pending)).toEqual({
        kind: "redirect",
        to: "/tenant/shop/overview",
      });
    });
  });

  describe("edge cases", () => {
    it("says so when no office is assigned", () => {
      expect(resolveTenantWorkspaceState("shop", loaded(member), loaded([]))).toEqual({
        kind: "none",
      });
    });

    it("waits for both queries", () => {
      expect(resolveTenantWorkspaceState("shop", pending, pending).kind).toBe("loading");
      expect(resolveTenantWorkspaceState("shop", loaded(member), pending).kind).toBe("loading");
    });
  });

  describe("error cases", () => {
    it("shows an error, never the overview, when my-offices fails", () => {
      expect(resolveTenantWorkspaceState("shop", loaded(member), failed(503))).toEqual({
        kind: "error",
        message: "Request failed",
      });
    });

    it("leaves a 401 to the sign-in redirect", () => {
      expect(resolveTenantWorkspaceState("shop", failed(401), pending).kind).toBe("loading");
    });
  });
});

describe("403 page links on tenant routes", () => {
  describe("happy paths", () => {
    it("offers a member their offices only", () => {
      expect(
        tenantAccessLinks({ tenantSlug: "shop", access: member, offices: [main] }).map(
          (l) => l.label,
        ),
      ).toEqual(["Open Main Store"]);
    });
  });

  describe("edge cases", () => {
    it("adds the overview and the hub for an owner", () => {
      expect(
        tenantAccessLinks({ tenantSlug: "shop", access: owner, officeSlug: "main", offices: [main] })
          .map((l) => l.label),
      ).toEqual(["Back to Main Store", "Open tenant overview", "Go to the Qrew home page"]);
    });
  });

  describe("error cases", () => {
    it("offers nothing when the session is unknown", () => {
      expect(tenantAccessLinks({ tenantSlug: "shop" })).toEqual([]);
    });
  });
});
