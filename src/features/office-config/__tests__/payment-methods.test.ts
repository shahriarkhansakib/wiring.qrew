import { describe, expect, it } from "vitest";
import type { PaymentMethodDto } from "@/contracts";
import { buildReorderedMethodIds } from "../PaymentMethodsSection";

const METHODS: PaymentMethodDto[] = [
  { id: "01900000-0000-7000-8000-000000000001", name: "Cash", status: "active", sortOrder: 0 },
  { id: "01900000-0000-7000-8000-000000000002", name: "Card", status: "active", sortOrder: 1 },
  { id: "01900000-0000-7000-8000-000000000003", name: "Cheque", status: "archived", sortOrder: 2 },
];

describe("PaymentMethodsSection helpers", () => {
  describe("happy paths", () => {
    it("swaps adjacent items when moving up or down and preserves all IDs", () => {
      expect(buildReorderedMethodIds(METHODS, 1, -1)).toEqual([
        METHODS[1]!.id,
        METHODS[0]!.id,
        METHODS[2]!.id,
      ]);
      expect(buildReorderedMethodIds(METHODS, 0, 1)).toEqual([
        METHODS[1]!.id,
        METHODS[0]!.id,
        METHODS[2]!.id,
      ]);
    });
  });

  describe("edge cases", () => {
    it("returns null when moving out of bounds", () => {
      expect(buildReorderedMethodIds(METHODS, 0, -1)).toBeNull();
      expect(buildReorderedMethodIds(METHODS, 2, 1)).toBeNull();
    });
  });

  describe("error cases", () => {
    it("returns null for invalid negative or out-of-range indices", () => {
      expect(buildReorderedMethodIds(METHODS, -1, 1)).toBeNull();
      expect(buildReorderedMethodIds(METHODS, 99, -1)).toBeNull();
    });
  });
});
