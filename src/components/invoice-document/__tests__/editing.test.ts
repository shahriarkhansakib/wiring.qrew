import { describe, expect, it } from "vitest";
import { createSampleInvoiceDocument } from "@/features/ui-components/invoice-document/sample-invoice-document";
import { describeFieldPath, saveErrorReasons } from "../ops/field-path";
import { createHistory, pushHistory, redoHistory, replacePresent, undoHistory } from "../ops/history";
import {
  completeDocumentNumbers,
  completeHeaderNumbers,
  sanitizeTransientNumeric,
} from "../ops/numeric-input";
import { isStaleDocument } from "../useDocumentAutosave";

const LIMIT = 50;

function withCell(value: string) {
  const document = createSampleInvoiceDocument();
  const column = document.columns.find((c) => c.type === "number")!;
  const row = document.sections[0]!.rows[0]!;
  row.cells[column.id] = value;
  return { document, column, row };
}

describe("typing in an invoice document", () => {
  describe("happy paths", () => {
    it("completes half-typed numbers", () => {
      expect(sanitizeTransientNumeric(".5")).toBe("0.5");
      expect(sanitizeTransientNumeric("12.")).toBe("12");
      expect(sanitizeTransientNumeric("-.5")).toBe("-0.5");
      expect(sanitizeTransientNumeric("12.50")).toBe("12.50");
    });

    it("makes typing in one place one undo step", () => {
      let history = createHistory("");
      for (const text of ["1", "12", "120"]) history = pushHistory(history, text, LIMIT, "cell:a");
      history = pushHistory(history, "120 kg", LIMIT, "cell:b");
      expect(history.past).toEqual(["", "120"]);
      expect(undoHistory(undoHistory(history)).present).toBe("");
    });

    it("names the cell a save was refused for", () => {
      const { document, column } = withCell("1");
      const title = document.sections[0]!.title;
      expect(
        saveErrorReasons(
          [{ field: `document.sections.0.rows.0.cells.${column.id}`, message: "Not a number" }],
          document,
        ),
      ).toEqual([`${title}, row 1, ${column.label}: Not a number`]);
      expect(describeFieldPath("exchangeRate", document)).toBe("Exchange rate");
    });
  });

  describe("edge cases", () => {
    it("keeps the same document when no number is half-typed", () => {
      const { document } = withCell("12.5");
      expect(completeDocumentNumbers(document)).toBe(document);
    });

    it("completes only the cell that needs it, and not in place", () => {
      const { document, column } = withCell("7.");
      const next = completeDocumentNumbers(document);
      expect(next.sections[0]!.rows[0]!.cells[column.id]).toBe("7");
      expect(document.sections[0]!.rows[0]!.cells[column.id]).toBe("7.");
    });

    it("leaves text header values alone", () => {
      const document = createSampleInvoiceDocument();
      const text = document.header.cells.find(
        (c) => c.source.kind === "input" && c.source.type === "text",
      );
      if (text) expect(completeHeaderNumbers(document, { [text.id]: "12." })[text.id]).toBe("12.");
      expect(completeHeaderNumbers(document, {})).toEqual({});
    });

    it("starts a new step after an undo, in the same place too", () => {
      let history = pushHistory(createHistory("a"), "ab", LIMIT, "cell");
      history = pushHistory(undoHistory(history), "ac", LIMIT, "cell");
      expect(history.past).toEqual(["a"]);
      expect(history.present).toBe("ac");
    });

    it("keeps redo when only what the server decides changes", () => {
      const undone = undoHistory(pushHistory(createHistory("a"), "b"));
      expect(redoHistory(replacePresent(undone, "a*")).present).toBe("b");
    });
  });

  describe("error cases", () => {
    it("returns what is not a number unchanged, for the server's reason to show", () => {
      expect(sanitizeTransientNumeric("abc")).toBe("abc");
      expect(sanitizeTransientNumeric("1.2.3")).toBe("1.2.3");
    });

    it("treats a document that can no longer be saved as stale", () => {
      for (const code of [
        "INVOICE_NOT_DRAFT",
        "INVOICE_NOT_ISSUED",
        "INVOICE_ALREADY_VOID",
        "RECORD_ARCHIVED",
      ]) {
        expect(isStaleDocument({ code }), code).toBe(true);
      }
      expect(isStaleDocument({ code: "VALIDATION_ERROR" })).toBe(false);
      expect(isStaleDocument(null)).toBe(false);
    });
  });
});
