import { describe, expect, it } from "vitest";
import type { Row } from "@/lib/formula";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import { INVOICE_TEMPLATES_SEED } from "@/lib/seed/invoice-templates";
import { createHistory, pushHistory, redoHistory, rewriteHistory, undoHistory } from "../ops/history";
import { withoutRow } from "../ops/document-ops";
import { canDeleteRow, canEditRowCells, canRestoreRow, isPermanentDelete } from "../ops/row-permissions";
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

  describe("rows that Qrew would not take back", () => {
    const template = (): InvoiceDocument => structuredClone(INVOICE_TEMPLATES_SEED[0]!.document);
    const filler = { ...READ_ONLY_CAPABILITIES, values: true };
    const autosaved = { canUndo: true, canRedo: false, undo: () => null, redo: () => null, rewriteDocument: () => {} };

    it("needs the formula key to bring back a line with its own formula", () => {
      const document = template();
      const line = document.sections[0]!.rows[0]!;
      const caps = { ...filler, oneOffRows: true };
      expect(canRestoreRow(line, document, caps)).toBe(true);
      line.formula = "2 * 3";
      expect(canDeleteRow(line, caps)).toBe(true);
      expect(canRestoreRow(line, document, caps)).toBe(false);
      expect(canRestoreRow(line, document, { ...caps, formulas: true })).toBe(true);
    });

    it("needs the one-off key to bring back a renamed reserved line", () => {
      const document = template();
      const caps = { ...filler, reservedRows: true };
      const line = structuredClone(document.reservedRows[0]!);
      expect(canRestoreRow(line, document, caps)).toBe(true);
      line.cells[document.columns.find((c) => c.role === "description")!.id] = "Night work";
      expect(canDeleteRow(line, caps)).toBe(true);
      expect(canRestoreRow(line, document, caps)).toBe(false);
      expect(canRestoreRow(line, document, { ...caps, oneOffRows: true })).toBe(true);
    });

    it("is final only on a screen that saves each edit", () => {
      const document = template();
      const line = document.sections[0]!.rows[0]!;
      line.formula = "2 * 3";
      const caps = { ...filler, oneOffRows: true };
      expect(isPermanentDelete(document, line.id, caps, autosaved)).toBe(true);
      expect(isPermanentDelete(document, line.id, caps, { ...autosaved, rewriteDocument: undefined })).toBe(false);
      expect(isPermanentDelete(document, "nobody", caps, autosaved)).toBe(false);
    });

    it("leaves neither undo nor redo a way back to it", () => {
      const document = template();
      const { id } = document.sections[0]!.rows[0]!;
      const renamed = { ...document, grandTotal: { ...document.grandTotal, label: "Sum" } };
      const steps = undoHistory(pushHistory(pushHistory(createHistory(document), renamed), { ...renamed }));
      const next = rewriteHistory(steps, (doc) => withoutRow(doc, id));
      for (const state of [next, undoHistory(next), redoHistory(next)]) {
        expect(JSON.stringify(state.present.sections)).not.toContain(id);
      }
      expect(undoHistory(next).present.grandTotal.label).toBe("TOTAL");
      expect(withoutRow(next.present, id)).toBe(next.present);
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
