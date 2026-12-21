import { describe, expect, it } from "vitest";
import { InvoiceDocumentSchema, MAX_INVOICE_HEADER_COLS } from "@/contracts/qrew1/invoices";
import { createSampleInvoiceDocument } from "@/features/ui-components/invoice-document/sample-invoice-document";
import {
  clearHeaderCell,
  deleteHeaderCol,
  deleteHeaderRow,
  getHeaderCellCapabilities,
  insertHeaderCol,
  insertHeaderRow,
  mergeHeaderCell,
  moveHeaderCell,
  splitHeaderCell,
  swapHeaderCells,
  updateHeaderCell,
} from "../ops/header-ops";

describe("invoice document header-ops", () => {
  describe("happy paths", () => {
    it("inserts rows and columns and keeps the document valid", () => {
      const doc = createSampleInvoiceDocument();
      const withRow = insertHeaderRow(doc, doc.header.rows);
      expect(withRow.error).toBeUndefined();
      expect(withRow.document.header.rows).toBe(3);

      const withCol = insertHeaderCol(withRow.document, withRow.document.header.cols);
      expect(withCol.error).toBeUndefined();
      expect(withCol.document.header.cols).toBe(3);
      expect(InvoiceDocumentSchema.safeParse(withCol.document).success).toBe(true);
    });

    it("merges right and splits back into unit cells", () => {
      const doc = createSampleInvoiceDocument();
      const topLeftId = doc.header.cells[0]!.id;
      const merged = mergeHeaderCell(doc, topLeftId, "right");
      const mergedCell = merged.header.cells.find((c) => c.id === topLeftId)!;
      expect(mergedCell.colspan).toBe(2);
      expect(InvoiceDocumentSchema.safeParse(merged).success).toBe(true);

      const split = splitHeaderCell(merged, topLeftId);
      expect(split.header.cells.find((c) => c.id === topLeftId)!.colspan).toBe(1);
      expect(split.header.cells.length).toBe(4);
      expect(InvoiceDocumentSchema.safeParse(split).success).toBe(true);
    });

    it("moves and swaps header cells and updates cell source", () => {
      const doc = createSampleInvoiceDocument();
      const c0 = doc.header.cells[0]!;
      const c1 = doc.header.cells[1]!;

      const moved = moveHeaderCell(doc, c0.id, "right");
      expect(moved.header.cells.find((c) => c.col === 1 && c.row === 0)!.id).toBe(c0.id);

      const swapped = swapHeaderCells(doc, c0.id, c1.id);
      expect(swapped.header.cells.find((c) => c.col === 0 && c.row === 0)!.id).toBe(c1.id);

      const updated = updateHeaderCell(doc, c0.id, {
        label: "Tax Rate",
        source: { kind: "input", type: "number", defaultValue: "0.15" },
      });
      expect(updated.header.cells.find((c) => c.id === c0.id)!.source.kind).toBe("input");
    });
  });

  describe("edge cases", () => {
    it("clears a cell to empty and reports accurate capabilities", () => {
      const doc = createSampleInvoiceDocument();
      const c0 = doc.header.cells[0]!;
      const caps = getHeaderCellCapabilities(doc.header, c0.id);
      expect(caps.canMergeRight).toBe(true);
      expect(caps.canMergeLeft).toBe(false);
      expect(caps.canSplit).toBe(false);

      const cleared = clearHeaderCell(doc, c0.id);
      expect(cleared.header.cells.find((c) => c.id === c0.id)!.source.kind).toBe("empty");
    });

    it("deletes a row and column when more than 1 exist", () => {
      const doc = createSampleInvoiceDocument();
      const delRow = deleteHeaderRow(doc, 1);
      expect(delRow.error).toBeUndefined();
      expect(delRow.document.header.rows).toBe(1);

      const delCol = deleteHeaderCol(delRow.document, 1);
      expect(delCol.error).toBeUndefined();
      expect(delCol.document.header.cols).toBe(1);
    });
  });

  describe("error cases", () => {
    it("refuses to exceed MAX_INVOICE_HEADER_COLS or delete the last row/column", () => {
      let doc = createSampleInvoiceDocument();
      while (doc.header.cols < MAX_INVOICE_HEADER_COLS) {
        doc = insertHeaderCol(doc, doc.header.cols).document;
      }
      const overflow = insertHeaderCol(doc, doc.header.cols);
      expect(overflow.error).toBeDefined();

      const singleRow = deleteHeaderRow(createSampleInvoiceDocument(), 1).document;
      expect(deleteHeaderRow(singleRow, 0).error).toBeDefined();

      const singleCol = deleteHeaderCol(singleRow, 1).document;
      expect(deleteHeaderCol(singleCol, 0).error).toBeDefined();
    });
  });
});
