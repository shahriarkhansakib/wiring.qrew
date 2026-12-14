import { describe, expect, it, vi } from "vitest";
import { useMyOffices, useTenantWorkspaceOffices } from "@/api";
import { useHttpRouteOutcome } from "../useRouteResolution";
import { signOutTenantSlug } from "../useShellSignOut";
import type { RouteTarget } from "@/lib/route-resolver";

const T = "01960a10-0000-7000-8000-000000000001";
const O = "01960a20-0000-7000-8000-000000000002";

vi.mock("@/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api")>()),
  useTenantPortalSummary: vi.fn(() => ({
    data: { id: T, name: "Shop", slug: "shop", status: "active" },
    error: null,
    isPending: false,
  })),
  useMyOffices: vi.fn(() => ({
    data: [{ id: O, tenantId: T, slug: "main" }],
    error: null,
    isPending: false,
  })),
  useTenantWorkspaceOffices: vi.fn(),
}));

const target = { tenantSlug: "shop", officeSlug: "main" } as unknown as RouteTarget;

describe("staff office routes", () => {
  describe("happy paths", () => {
    it("resolves the office through my-offices and never lists all offices", () => {
      expect(useHttpRouteOutcome(target).outcome).toEqual({
        kind: "resolved",
        resolution: { found: true, ids: { tenantId: T, officeId: O } },
      });
      expect(useMyOffices).toHaveBeenCalledWith(T);
      expect(useTenantWorkspaceOffices).not.toHaveBeenCalled();
    });
  });

  describe("edge cases", () => {
    it("ends a member session on a path outside /t/", () => {
      expect(signOutTenantSlug(undefined, "/office/shop/main/orders", "shop")).toBe("shop");
    });
  });

  describe("error cases", () => {
    it("ends the universal session when there is no member session", () => {
      expect(signOutTenantSlug(undefined, "/office/shop/main/orders", null)).toBeNull();
      expect(signOutTenantSlug(null, "/t/shop/workspace", null)).toBeNull();
    });
  });
});
