import { describe, expect, it } from "vitest";
import { OFFICE_PERMISSION_KEYS } from "@/contracts";
import { officeHomePath } from "../member-landing";

const office = (...permissions: string[]) => ({ slug: "main", permissions });

describe("officeHomePath", () => {
  describe("happy paths", () => {
    it("opens dashboard for a role that can read orders", () => {
      const staff = office(
        OFFICE_PERMISSION_KEYS.ecommerceProductsRead,
        OFFICE_PERMISSION_KEYS.ecommerceOrdersRead,
      );
      expect(officeHomePath("shop", staff, "http")).toBe("/office/shop/main/dashboard");
    });
  });

  describe("edge cases", () => {
    it("opens dashboard for a role without orders that can read products", () => {
      const staff = office(OFFICE_PERMISSION_KEYS.ecommerceProductsRead);
      expect(officeHomePath("shop", staff, "http")).toBe("/office/shop/main/dashboard");
    });

    it("opens suppliers in mock mode and falls back to no-access in http mode when only suppliers is granted", () => {
      const staff = office(OFFICE_PERMISSION_KEYS.ecommerceSuppliersRead);
      expect(officeHomePath("shop", staff, "mock")).toBe("/office/shop/main/suppliers");
      expect(officeHomePath("shop", staff, "http")).toBe("/t/shop/workspace");
    });

    it("falls back to the no-access workspace route when a role has no readable view at all", () => {
      const noAccessStaff = office();
      expect(officeHomePath("shop", noAccessStaff, "http")).toBe("/t/shop/workspace");
      expect(officeHomePath("shop", noAccessStaff, "mock")).toBe("/t/shop/workspace");
    });

    it("keeps the default view outside http mode", () => {
      const staff = office(OFFICE_PERMISSION_KEYS.ecommerceProductsRead);
      expect(officeHomePath("shop", staff, "mock")).toBe("/office/shop/main/dashboard");
    });
  });

  describe("error cases", () => {
    it("falls back to the default view when no permission is known", () => {
      expect(officeHomePath("shop", { slug: "main" }, "http")).toMatch(/^\/office\/shop\/main\//);
    });
  });
});
