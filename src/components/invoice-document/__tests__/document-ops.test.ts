import { describe, expect, it } from "vitest";
import { engineDocumentFor } from "@/lib/invoice-file-values";
import { InvoiceDocumentSchema } from "@/contracts/qrew1/invoices";
import {
  createSampleInvoiceDocument,
  createStressTestDocument,
} from "@/features/ui-components/invoice-document/sample-invoice-document";
import { computeDocument } from "@/lib/formula";
import {
  addCharge,
  addColumn,
  addConstant,
  addReservedRow,
  addRow,
  addSection,
  deleteColumn,
  insertReservedRowIntoSection,
  moveRow,
  reorderColumn,
  toggleRowLocked,
  updateColumn,
  updateReservedRow,
  updateRowCell,
} from "../ops/document-ops";
import { canRedo, canUndo, createHistory, pushHistory, redoHistory, undoHistory } from "../ops/history";

describe("invoice document ops & history", () => {
  describe("happy paths", () => {
    it("adds a Tax % column, column formula, second section, and VAT charge and updates totals", () => {
      let doc = createSampleInvoiceDocument();
      const amountCol = doc.columns.find((c) => c.role === "amount")!;
      const qtyCol = doc.columns.find((c) => c.label === "Qty")!;
      const rateCol = doc.columns.find((c) => c.label === "Unit Price")!;

      const taxColRes = addColumn(doc, { label: "Tax %", type: "number", align: "right", totaled: false });
      expect(taxColRes.columnId).toBeDefined();
      doc = taxColRes.document;

      doc = updateColumn(doc, amountCol.id, {
        formula: `{{$tok:${qtyCol.id}}} * {{$tok:${rateCol.id}}} * (1 + {{$tok:${taxColRes.columnId}}} / 100)`,
      });

      const sec2Res = addSection(doc, "Materials");
      expect(sec2Res.sectionId).toBeDefined();
      doc = sec2Res.document;

      const rowRes = addRow(doc, sec2Res.sectionId!, {
        cells: { [qtyCol.id]: "2", [rateCol.id]: "100", [taxColRes.columnId!]: "10" },
      });
      doc = rowRes.document;

      const sec2 = doc.sections.find((s) => s.id === sec2Res.sectionId)!;
      const vatRes = addCharge(doc, sec2.id, "VAT", `{{$tok:${sec2.baseId}}} * 0.15`);
      doc = vatRes.document;

      expect(InvoiceDocumentSchema.safeParse(doc).success).toBe(true);
      const computed = computeDocument(engineDocumentFor(doc), { minorDigits: 2 });
      expect(computed.ok).toBe(true);
      if (computed.ok) {
        expect(computed.value.sections[1]!.base).toBe("220.00");
        expect(computed.value.sections[1]!.charges[0]!.amount).toBe("33.00");
        expect(computed.value.sections[1]!.subtotal.amount).toBe("253.00");
      }
    });

    it("inserts reserved rows with fresh UUIDv7 ids and supports undo/redo", () => {
      const initial = createSampleInvoiceDocument();
      let history = createHistory(initial);

      const reservedId = initial.reservedRows[0]!.id;
      const secId = initial.sections[0]!.id;
      const inserted = insertReservedRowIntoSection(initial, reservedId, secId);
      expect(inserted.rowId).toBeDefined();
      expect(inserted.rowId).not.toBe(reservedId);

      history = pushHistory(history, inserted.document);
      expect(canUndo(history)).toBe(true);
      expect(canRedo(history)).toBe(false);

      history = undoHistory(history);
      expect(history.present.sections[0]!.rows.length).toBe(initial.sections[0]!.rows.length);
      expect(canRedo(history)).toBe(true);

      history = redoHistory(history);
      expect(history.present.sections[0]!.rows.length).toBe(initial.sections[0]!.rows.length + 1);
    });
  });

  describe("edge cases", () => {
    it("handles 300 rows and cell edits responsively", () => {
      const doc = createStressTestDocument(300);
      const descCol = doc.columns.find((c) => c.role === "description")!;
      const secId = doc.sections[0]!.id;
      const rowId = doc.sections[0]!.rows[150]!.id;

      const start = performance.now();
      const updated = updateRowCell(doc, secId, rowId, descCol.id, "Updated line 151");
      const computed = computeDocument(engineDocumentFor(updated), { minorDigits: 2 });
      const elapsed = performance.now() - start;

      expect(computed.ok).toBe(true);
      expect(elapsed).toBeLessThan(1000);
    });

    it("moves rows across sections, toggles lock, reorders columns, and manages constants/reserved", () => {
      let doc = createSampleInvoiceDocument();
      const sec1 = doc.sections[0]!.id;
      const sec2 = addSection(doc, "Phase 2");
      doc = sec2.document;

      const rowId = doc.sections[0]!.rows[0]!.id;
      doc = moveRow(doc, sec1, rowId, sec2.sectionId!);
      expect(doc.sections[1]!.rows.some((r) => r.id === rowId)).toBe(true);

      doc = toggleRowLocked(doc, sec2.sectionId!, rowId);
      expect(doc.sections[1]!.rows[0]!.locked).toBe(true);

      const colId = doc.columns[2]!.id;
      doc = reorderColumn(doc, colId, 3);
      expect(doc.columns[3]!.id).toBe(colId);

      doc = addConstant(doc, "Discount", "0.05").document;
      doc = addReservedRow(doc, { cells: {} }).document;
      expect(InvoiceDocumentSchema.safeParse(doc).success).toBe(true);
    });
  });

  describe("error cases", () => {
    it("refuses to delete the sole amount column", () => {
      const doc = createSampleInvoiceDocument();
      const amountCol = doc.columns.find((c) => c.role === "amount")!;
      const res = deleteColumn(doc, amountCol.id);
      expect(res.error).toBeDefined();
      expect(res.document.columns.some((c) => c.id === amountCol.id)).toBe(true);
    });
    it("updates a reserved row's cells, formula, and locked state and moves a row into an empty section", () => {
      let doc = createSampleInvoiceDocument();
      const descCol = doc.columns.find((c) => c.role === "description")!;
      const qtyCol = doc.columns.find((c) => c.label === "Qty")!;

      const addedRes = addReservedRow(doc, {
        cells: { [descCol.id]: "Setup Fee", [qtyCol.id]: "1" },
        locked: false,
      });
      doc = addedRes.document;
      const reservedId = addedRes.rowId!;

      doc = updateReservedRow(doc, reservedId, {
        cells: { [descCol.id]: "Onboarding Fee", [qtyCol.id]: "2" },
        formula: null,
        locked: true,
      });
      const updated = doc.reservedRows.find((r) => r.id === reservedId)!;
      expect(updated.cells[descCol.id]).toBe("Onboarding Fee");
      expect(updated.cells[qtyCol.id]).toBe("2");
      expect(updated.locked).toBe(true);

      const emptySecRes = addSection(doc, "Empty Section");
      doc = emptySecRes.document;
      const srcSec = doc.sections[0]!;
      const movedRowId = srcSec.rows[0]!.id;
      doc = moveRow(doc, srcSec.id, movedRowId, emptySecRes.sectionId!, 0);
      expect(doc.sections.find((s) => s.id === emptySecRes.sectionId)?.rows.map((r) => r.id)).toEqual([
        movedRowId,
      ]);
    });
  });
});
