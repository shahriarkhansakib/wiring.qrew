import { describe, expect, it } from "vitest";
import { isRouteAvailableInMode } from "../http-route-availability";
import { getRoutePolicy } from "../route-policies";

describe("http-route-availability", () => {
  describe("happy paths", () => {
    it("hides screens without a Qrew backend in http mode", () => {
      expect(isRouteAvailableInMode("super-admin", "theme-settings", "http")).toBe(false);
      expect(isRouteAvailableInMode("platform", "plans-entitlements", "http")).toBe(false);
      expect(isRouteAvailableInMode("office-config", "qrewflow", "http")).toBe(false);
      expect(isRouteAvailableInMode("office-config", "invoice-templates", "http")).toBe(false);
      expect(isRouteAvailableInMode("office", "suppliers", "http")).toBe(false);
      expect(isRouteAvailableInMode("department", "overview", "http")).toBe(false);
      expect(isRouteAvailableInMode("member", "overview", "http")).toBe(false);
    });

    it("keeps the sign-in -> product -> order -> analytics path available", () => {
      expect(isRouteAvailableInMode("qrew-account", "hub", "http")).toBe(true);
      expect(isRouteAvailableInMode("office", "products", "http")).toBe(true);
      expect(isRouteAvailableInMode("office", "orders", "http")).toBe(true);
      expect(isRouteAvailableInMode("office", "overview", "http")).toBe(true);
      expect(isRouteAvailableInMode("platform", "tenants", "http")).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("hides nothing in mock and hybrid mode", () => {
      for (const mode of ["mock", "hybrid"] as const) {
        expect(isRouteAvailableInMode("super-admin", "overview", mode)).toBe(true);
        expect(isRouteAvailableInMode("office", "suppliers", mode)).toBe(true);
      }
    });
  });

  describe("error cases", () => {
    it("makes getRoutePolicy fail closed for hidden views in http mode only", () => {
      expect(getRoutePolicy("super-admin", "overview", false, "http")).toBeNull();
      expect(getRoutePolicy("office", "suppliers", false, "http")).toBeNull();
      expect(getRoutePolicy("super-admin", "overview", false, "mock")).not.toBeNull();
    });

    it("keeps the profile page reachable in http mode", () => {
      expect(getRoutePolicy("super-admin", "profile", true, "http")).toEqual({
        kind: "authenticated",
      });
    });
  });
});
