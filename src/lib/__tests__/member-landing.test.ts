import { describe, expect, it } from "vitest";
import { OFFICE_PERMISSION_KEYS } from "@/contracts";
import { officeHomePath } from "../member-landing";

const office = (...permissions: string[]) => ({ slug: "main", permissions });

describe("officeHomePath", () => {
  describe("happy paths", () => {
    it("opens orders for a role that can read them", () => {
      const staff = office(
        OFFICE_PERMISSION_KEYS.ecommerceProductsRead,
        OFFICE_PERMISSION_KEYS.ecommerceOrdersRead,
      );
      expect(officeHomePath("shop", staff, "http")).toBe("/office/shop/main/orders");
    });
  });

  describe("edge cases", () => {
    it("opens the first view a role without orders can read", () => {
      const staff = office(OFFICE_PERMISSION_KEYS.ecommerceProductsRead);
      expect(officeHomePath("shop", staff, "http")).toBe("/office/shop/main/products");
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
