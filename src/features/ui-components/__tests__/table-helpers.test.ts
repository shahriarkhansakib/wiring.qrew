import { describe, expect, it } from "vitest";
import {
  computeFloatingMenuVars,
  createColRecord,
  mergeVisibleColOrder,
} from "../table/table-helpers";
import type { AllColKey } from "../table/types";

describe("UI Components Table layout and menu helpers", () => {
  describe("happy paths", () => {
    it("initializes every filterable column key with the provided default value", () => {
      expect(createColRecord(false)).toEqual({
        recordId: false,
        spentBy: false,
        category: false,
        amount: false,
        date: false,
        archivedAt: false,
        file: false,
      });
      expect(createColRecord("")).toEqual({
        recordId: "",
        spentBy: "",
        category: "",
        amount: "",
        date: "",
        archivedAt: "",
        file: "",
      });
    });

    it("merges reordered visible columns back while keeping hidden columns in place", () => {
      const baseOrder: AllColKey[] = [
        "recordId",
        "spentBy",
        "category",
        "amount",
        "date",
        "archivedAt",
        "file",
        "actions",
      ];
      // Simulate archivedAt hidden in the Active tab and moving file before spentBy
      const reorderedVisible: AllColKey[] = [
        "recordId",
        "file",
        "spentBy",
        "category",
        "amount",
        "date",
        "actions",
      ];

      expect(mergeVisibleColOrder(reorderedVisible, baseOrder)).toEqual([
        "recordId",
        "file",
        "spentBy",
        "category",
        "amount",
        "archivedAt",
        "date",
        "actions",
      ]);
    });

    it("positions floating menus below and left-aligned when ample viewport space exists", () => {
      const vars = computeFloatingMenuVars(
        { top: 100, bottom: 132, left: 200, right: 320 },
        { width: 1440, height: 900 },
        312,
      );

      expect(vars).toEqual({
        "--local-menu-top": "138px",
        "--local-menu-bottom": "auto",
        "--local-menu-left": "200px",
        "--local-menu-right": "auto",
        "--local-menu-min-width": "312px",
      });
    });
  });

  describe("edge cases", () => {
    it("flips floating menu upward and right-aligns near viewport edges", () => {
      const vars = computeFloatingMenuVars(
        { top: 760, bottom: 792, left: 1280, right: 1420 },
        { width: 1440, height: 900 },
        312,
      );

      expect(vars).toEqual({
        "--local-menu-top": "auto",
        "--local-menu-bottom": "146px",
        "--local-menu-left": "auto",
        "--local-menu-right": "20px",
        "--local-menu-min-width": "312px",
      });
    });

    it("clamps floating menu width on narrow mobile viewports (360px)", () => {
      const vars = computeFloatingMenuVars(
        { top: 80, bottom: 112, left: 4, right: 120 },
        { width: 360, height: 800 },
        400,
      );

      expect(vars["--local-menu-min-width"]).toBe("336px");
      expect(vars["--local-menu-left"]).toBe("12px");
      expect(vars["--local-menu-right"]).toBe("auto");
    });

    it("preserves base order unchanged when reordered visible list is empty", () => {
      const baseOrder: AllColKey[] = ["recordId", "spentBy", "actions"];
      expect(mergeVisibleColOrder([], baseOrder)).toEqual(baseOrder);
    });
  });

  describe("error cases", () => {
    it("falls back safely when viewport or menuWidth are non-positive or NaN", () => {
      const vars = computeFloatingMenuVars(
        { top: 50, bottom: 80, left: 20, right: 100 },
        { width: Number.NaN, height: 0 },
        -50,
      );

      expect(vars).toEqual({
        "--local-menu-top": "86px",
        "--local-menu-bottom": "auto",
        "--local-menu-left": "20px",
        "--local-menu-right": "auto",
        "--local-menu-min-width": "200px",
      });
    });

    it("does not inject undefined when reordered visible list is shorter than base visible count", () => {
      const baseOrder: AllColKey[] = ["recordId", "spentBy", "category"];
      expect(mergeVisibleColOrder(["spentBy"], baseOrder)).toEqual([
        "recordId",
        "spentBy",
        "category",
      ]);
    });
  });
});
