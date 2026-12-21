import { describe, expect, it } from "vitest";
import type { Row } from "@/lib/formula";
import { canDeleteRow, canEditRowCells } from "../ops/row-permissions";
import { INVOICE_EDITOR_CAPABILITIES, READ_ONLY_CAPABILITIES } from "../types";

const row = (origin: Row["origin"], locked = false): Row => ({
  id: "01900000-0000-7000-8000-000000000001",
  origin,
  locked,
  cells: {},
  formula: null,
});

describe("row permissions", () => {
  describe("happy paths", () => {
    it("lets a full invoice editor change and delete every unlocked row", () => {
      for (const origin of ["template", "reserved", "custom"] as const) {
        expect(canEditRowCells(row(origin), INVOICE_EDITOR_CAPABILITIES)).toBe(true);
        expect(canDeleteRow(row(origin), INVOICE_EDITOR_CAPABILITIES)).toBe(true);
      }
    });
  });

  describe("edge cases", () => {
    const valuesOnly = { ...READ_ONLY_CAPABILITIES, values: true };

    it("lets a values-only member fill in cells without deleting rows", () => {
      expect(canEditRowCells(row("template"), valuesOnly)).toBe(true);
      expect(canEditRowCells(row("reserved"), valuesOnly)).toBe(true);
      expect(canDeleteRow(row("template"), valuesOnly)).toBe(false);
      expect(canDeleteRow(row("reserved"), valuesOnly)).toBe(false);
    });

    it("keeps one-off rows for those with their key", () => {
      expect(canEditRowCells(row("custom"), valuesOnly)).toBe(false);
      expect(canEditRowCells(row("custom"), { ...valuesOnly, oneOffRows: true })).toBe(true);
    });

    it("lets an invoice drop a locked catalog row but not a locked template row", () => {
      expect(canDeleteRow(row("reserved", true), INVOICE_EDITOR_CAPABILITIES)).toBe(true);
      expect(canDeleteRow(row("template", true), INVOICE_EDITOR_CAPABILITIES)).toBe(false);
    });
  });

  describe("error cases", () => {
    it("never edits a locked row, and changes nothing when read-only", () => {
      expect(canEditRowCells(row("template", true), INVOICE_EDITOR_CAPABILITIES)).toBe(false);
      expect(canEditRowCells(row("template"), READ_ONLY_CAPABILITIES)).toBe(false);
      expect(canDeleteRow(row("template"), READ_ONLY_CAPABILITIES)).toBe(false);
    });
  });
});
