import { describe, expect, it, vi } from "vitest";
import {
  COLUMN_WIDTH_PRESETS,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  clampColumnWidth,
  matchColumnWidthPreset,
} from "../ops/column-width";
import { setSkipDeleteConfirm, shouldSkipDeleteConfirm } from "../ops/delete-prefs";
import { isValidNumericInput, sanitizeTransientNumeric } from "../ops/numeric-input";

describe("invoice document builder ergonomics helpers", () => {
  describe("happy paths", () => {
    it("accepts valid numeric input strings and sanitizes transient values", () => {
      for (const val of ["", "0", "42", "3.14", "-12.5", "-", ".", "-."]) {
        expect(isValidNumericInput(val), val).toBe(true);
      }
      expect(sanitizeTransientNumeric("42")).toBe("42");
      expect(sanitizeTransientNumeric("-12.5")).toBe("-12.5");
    });

    it("clamps column widths and matches standard presets", () => {
      expect(clampColumnWidth(140)).toBe(140);
      expect(clampColumnWidth(142.6)).toBe(143);
      expect(matchColumnWidthPreset(null)).toBe("auto");
      for (const preset of COLUMN_WIDTH_PRESETS) {
        expect(matchColumnWidthPreset(preset.width)).toBe(preset.key);
      }
    });

    it("persists per-template delete confirmation preference in localStorage", () => {
      const store = new Map<string, string>();
      vi.stubGlobal("window", {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
        },
      });

      expect(shouldSkipDeleteConfirm("tmpl-a")).toBe(false);
      setSkipDeleteConfirm("tmpl-a", true);
      expect(shouldSkipDeleteConfirm("tmpl-a")).toBe(true);
      expect(shouldSkipDeleteConfirm("tmpl-b")).toBe(false);

      setSkipDeleteConfirm("tmpl-a", false);
      expect(shouldSkipDeleteConfirm("tmpl-a")).toBe(false);
      vi.unstubAllGlobals();
    });
  });

  describe("edge cases", () => {
    it("clamps out-of-range or non-finite column widths to contract bounds", () => {
      expect(clampColumnWidth(10)).toBe(MIN_COLUMN_WIDTH);
      expect(clampColumnWidth(99_999)).toBe(MAX_COLUMN_WIDTH);
      expect(clampColumnWidth(Number.NaN)).toBe(MIN_COLUMN_WIDTH);
      expect(matchColumnWidthPreset(175)).toBe("custom");
    });

    it("sanitizes transient '-', '.', and '-.' to empty string for live computation", () => {
      expect(sanitizeTransientNumeric("-")).toBe("");
      expect(sanitizeTransientNumeric(".")).toBe("");
      expect(sanitizeTransientNumeric("-.")).toBe("");
    });
  });

  describe("error cases", () => {
    it("rejects letters, multiple decimals, and scientific notation in numeric inputs", () => {
      for (const bad of ["abc", "12a", "12.3.4", "1e5", "1,000", "12-3"]) {
        expect(isValidNumericInput(bad), bad).toBe(false);
      }
    });

    it("returns false safely when documentKey is missing or window is undefined", () => {
      expect(shouldSkipDeleteConfirm(undefined)).toBe(false);
      vi.stubGlobal("window", {
        localStorage: {
          getItem: () => {
            throw new Error("blocked");
          },
          setItem: () => {
            throw new Error("blocked");
          },
          removeItem: () => {
            throw new Error("blocked");
          },
        },
      });
      expect(shouldSkipDeleteConfirm("tmpl-a")).toBe(false);
      expect(() => setSkipDeleteConfirm("tmpl-a", true)).not.toThrow();
      vi.unstubAllGlobals();
    });
  });
});
