import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  activateDropdownEntry,
  computeDropdownPosition,
  type DropdownMenuEntry,
  type RectLike,
} from "../dropdown-menu";

function makeRect(overrides: Partial<RectLike> = {}): RectLike {
  const left = overrides.left ?? 100;
  const top = overrides.top ?? 100;
  const width = overrides.width ?? 32;
  const height = overrides.height ?? 32;
  return {
    top,
    left,
    width,
    height,
    right: overrides.right ?? left + width,
    bottom: overrides.bottom ?? top + height,
  };
}

describe("DropdownMenu", () => {
  describe("happy paths", () => {
    it("positions below trigger with left alignment by default", () => {
      const pos = computeDropdownPosition(
        makeRect({ left: 120, top: 80, width: 32, height: 32 }),
        { width: 200, height: 140 },
        { width: 1280, height: 800 },
      );

      expect(pos).toEqual({
        top: 118,
        left: 120,
        placement: "bottom",
        effectiveAlign: "left",
        triggerVisible: true,
      });
    });

    it("aligns panel right edge with trigger right edge when align='right'", () => {
      const pos = computeDropdownPosition(
        makeRect({ left: 500, top: 80, width: 32, height: 32 }),
        { width: 200, height: 140 },
        { width: 1280, height: 800 },
        { align: "right" },
      );

      expect(pos).toEqual({
        top: 118,
        left: 332,
        placement: "bottom",
        effectiveAlign: "right",
        triggerVisible: true,
      });
    });

    it("activates an enabled menu item and signals menu close", () => {
      const onSelect = vi.fn();
      const entry: DropdownMenuEntry = {
        id: "edit",
        label: "Edit",
        onSelect,
      };

      expect(activateDropdownEntry(entry)).toBe(true);
      expect(onSelect).toHaveBeenCalledTimes(1);
    });

    it("renders trigger with menu ARIA attributes when closed", () => {
      const html = renderToStaticMarkup(
        React.createElement(DropdownMenu, {
          trigger: React.createElement("button", { type: "button" }, "Actions"),
          items: [{ id: "edit", label: "Edit", onSelect: () => {} }],
        }),
      );

      expect(html).toContain('aria-haspopup="menu"');
      expect(html).toContain('aria-expanded="false"');
      expect(html).not.toContain('role="menu"');
    });
  });

  describe("edge cases", () => {
    it("flips align='right' to left when trigger is near the left viewport edge", () => {
      const pos = computeDropdownPosition(
        makeRect({ left: 16, top: 100, width: 32, height: 32 }),
        { width: 200, height: 140 },
        { width: 1280, height: 800 },
        { align: "right" },
      );

      expect(pos.effectiveAlign).toBe("left");
      expect(pos.left).toBe(16);
    });

    it("flips align='left' to right when trigger is near the right viewport edge", () => {
      const pos = computeDropdownPosition(
        makeRect({ left: 1220, top: 100, width: 32, height: 32 }),
        { width: 200, height: 140 },
        { width: 1280, height: 800 },
        { align: "left" },
      );

      expect(pos.effectiveAlign).toBe("right");
      expect(pos.left).toBe(1052);
    });

    it("flips upward when overflowing the bottom and more space exists above", () => {
      const pos = computeDropdownPosition(
        makeRect({ left: 200, top: 720, width: 32, height: 32 }),
        { width: 200, height: 160 },
        { width: 1280, height: 800 },
      );

      expect(pos.placement).toBe("top");
      expect(pos.top).toBe(554);
    });

    it("keeps bottom placement and clamps when space below is greater than or equal to space above", () => {
      const pos = computeDropdownPosition(
        makeRect({ left: 200, top: 120, width: 32, height: 32 }),
        { width: 200, height: 400 },
        { width: 1280, height: 300 },
      );

      expect(pos.placement).toBe("bottom");
      expect(pos.top).toBe(8);
    });

    it("clamps cleanly inside a narrow 375px mobile viewport", () => {
      const pos = computeDropdownPosition(
        makeRect({ left: 8, top: 60, width: 32, height: 32 }),
        { width: 370, height: 120 },
        { width: 375, height: 812 },
        { align: "right" },
      );

      expect(pos.left).toBe(8);
    });

    it("marks triggerVisible false when scrolled completely outside viewport and true when partially visible", () => {
      const scrolledAbove = computeDropdownPosition(
        makeRect({ left: 100, top: -40, width: 32, height: 32 }),
        { width: 200, height: 120 },
        { width: 1280, height: 800 },
      );
      expect(scrolledAbove.triggerVisible).toBe(false);

      const scrolledBelow = computeDropdownPosition(
        makeRect({ left: 100, top: 805, width: 32, height: 32 }),
        { width: 200, height: 120 },
        { width: 1280, height: 800 },
      );
      expect(scrolledBelow.triggerVisible).toBe(false);

      const partiallyVisible = computeDropdownPosition(
        makeRect({ left: 100, top: -16, width: 32, height: 32 }),
        { width: 200, height: 120 },
        { width: 1280, height: 800 },
      );
      expect(partiallyVisible.triggerVisible).toBe(true);
    });
  });

  describe("error cases", () => {
    it("does not activate disabled items or separators", () => {
      const onSelect = vi.fn();
      const disabledEntry: DropdownMenuEntry = {
        id: "delete",
        label: "Delete",
        disabled: true,
        onSelect,
      };
      const separatorEntry: DropdownMenuEntry = {
        type: "separator",
        id: "sep-1",
      };

      expect(activateDropdownEntry(disabledEntry)).toBe(false);
      expect(activateDropdownEntry(separatorEntry)).toBe(false);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it("does not throw during SSR when document.body is unavailable", () => {
      expect(() =>
        renderToStaticMarkup(
          React.createElement(DropdownMenu, {
            trigger: React.createElement("button", { type: "button" }, "Menu"),
            items: [{ id: "open", label: "Open", onSelect: () => {} }],
          }),
        ),
      ).not.toThrow();
    });

    it("returns finite fallback coordinates when viewport dimensions are zero or negative", () => {
      const pos = computeDropdownPosition(
        makeRect({ left: 50, top: 40, width: 32, height: 32 }),
        { width: 200, height: 120 },
        { width: 0, height: -100 },
      );

      expect(Number.isFinite(pos.top)).toBe(true);
      expect(Number.isFinite(pos.left)).toBe(true);
      expect(pos.placement).toBe("bottom");
    });
  });
});
