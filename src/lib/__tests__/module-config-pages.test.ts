import { describe, expect, it } from "vitest";
import {
  ACTIVE_OFFICE_MODULE_KEYS,
  MODULE_CONFIG_SCHEMAS,
} from "@/contracts";
import { hasOnlyNavLabel } from "../module-labels";

describe("module configure pages", () => {
  describe("happy paths", () => {
    it("shows the noun fields for feature modules", () => {
      for (const key of ["products", "orders", "invoices"] as const) {
        expect(hasOnlyNavLabel(key)).toBe(false);
      }
    });
  });

  describe("edge cases", () => {
    it("offers only the fields each module's contract accepts", () => {
      for (const key of ACTIVE_OFFICE_MODULE_KEYS) {
        const labels = hasOnlyNavLabel(key)
          ? { nav: "Custom" }
          : { nav: "Custom", singular: "One", plural: "Many" };
        expect(MODULE_CONFIG_SCHEMAS[key].safeParse({ labels }).success, key).toBe(true);
      }
    });
  });

  describe("error cases", () => {
    it("hides nouns exactly where the contract refuses them", () => {
      for (const key of ACTIVE_OFFICE_MODULE_KEYS) {
        const accepted = MODULE_CONFIG_SCHEMAS[key].safeParse({ labels: { singular: "One" } }).success;
        expect(accepted, key).toBe(!hasOnlyNavLabel(key));
      }
    });
  });
});
