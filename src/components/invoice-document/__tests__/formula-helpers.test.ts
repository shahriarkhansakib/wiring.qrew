import { describe, expect, it } from "vitest";
import { engineDocumentFor } from "@/lib/invoice-file-values";
import { createSampleInvoiceDocument } from "@/features/ui-components/invoice-document/sample-invoice-document";
import { computeDocument, validateDocument } from "@/lib/formula";
import { updateCharge, updateColumn } from "../ops/document-ops";
import {
  buildTokenLabels,
  commitDisplayFormula,
  displayFormula,
  findFormulaUsages,
  formatDocumentError,
} from "../ops/formula-helpers";

describe("invoice document formula-helpers", () => {
  describe("happy paths", () => {
    it("renders and parses formulas by display name and preserves formulas on rename", () => {
      const doc = createSampleInvoiceDocument();
      const amountCol = doc.columns.find((c) => c.role === "amount")!;
      const qtyCol = doc.columns.find((c) => c.label === "Qty")!;

      const labelsBefore = buildTokenLabels(doc);
      const rendered = displayFormula(amountCol.formula, labelsBefore);
      expect(rendered.ok).toBe(true);
      if (rendered.ok) {
        expect(rendered.value).toBe("[Qty] * [Unit Price]");
        const parsed = commitDisplayFormula(rendered.value, labelsBefore);
        expect(parsed.ok).toBe(true);
        if (parsed.ok) {
          expect(parsed.value).toBe(amountCol.formula);
        }
      }

      const renamed = updateColumn(doc, qtyCol.id, { label: "Quantity" });
      const labelsAfter = buildTokenLabels(renamed);
      const renderedAfter = displayFormula(amountCol.formula, labelsAfter);
      expect(renderedAfter.ok).toBe(true);
      if (renderedAfter.ok) {
        expect(renderedAfter.value).toBe("[Quantity] * [Unit Price]");
      }
      expect(renamed.columns.find((c) => c.id === amountCol.id)!.formula).toBe(amountCol.formula);
    });

    it("lists all formula usages before deleting a referenced token", () => {
      const doc = createSampleInvoiceDocument();
      const qtyCol = doc.columns.find((c) => c.label === "Qty")!;
      const usages = findFormulaUsages(doc, [qtyCol.id]);
      expect(usages.length).toBe(1);
      expect(usages[0]!.label).toContain("Amount");
    });
  });

  describe("edge cases", () => {
    it("treats blank or '=' input as null formula", () => {
      const doc = createSampleInvoiceDocument();
      const labels = buildTokenLabels(doc);
      expect(commitDisplayFormula("   ", labels)).toEqual({ ok: true, value: null });
      expect(commitDisplayFormula(" = ", labels)).toEqual({ ok: true, value: null });
    });
  });

  describe("error cases", () => {
    it("reports unknown name, cycle, and division by zero with readable messages", () => {
      const doc = createSampleInvoiceDocument();
      const labels = buildTokenLabels(doc);

      const unknown = commitDisplayFormula("[Does Not Exist] * 2", labels);
      expect(unknown.ok).toBe(false);
      if (!unknown.ok) {
        expect(unknown.error.code).toBe("UNKNOWN_NAME");
      }

      const sec = doc.sections[0]!;
      const charge = sec.charges[0]!;
      const cyclicDoc = updateCharge(doc, sec.id, charge.id, {
        formula: `{{$tok:${charge.id}}} + 1`,
      });
      const validationErrors = validateDocument(engineDocumentFor(cyclicDoc), { kind: "general" });
      expect(validationErrors.some((e) => e.code === "CYCLE")).toBe(true);
      const cycleMsg = formatDocumentError(validationErrors[0]!, buildTokenLabels(cyclicDoc));
      expect(cycleMsg).toContain("Circular reference:");

      const divZeroDoc = updateCharge(doc, sec.id, charge.id, { formula: "100 / 0" });
      const divRes = computeDocument(engineDocumentFor(divZeroDoc), { minorDigits: 2 });
      expect(divRes.ok).toBe(false);
      if (!divRes.ok) {
        expect(divRes.error.code).toBe("DIVISION_BY_ZERO");
        expect(formatDocumentError(divRes.error, labels)).toBe("Division by zero.");
      }
    });
  });
});
