import { describe, expect, it } from "vitest";
import { engineDocumentFor } from "@/lib/invoice-file-values";
import { createSampleInvoiceDocument } from "@/features/ui-components/invoice-document/sample-invoice-document";
import { computeDocument, EXCHANGE_RATE_TOKEN, FUNCTION_NAMES, parseFormula } from "@/lib/formula";
import {
  addColumn,
  addConstant,
  addRow,
  updateCharge,
  updateColumn,
  updateConstant,
  updateRowFormula,
  updateSection,
} from "../ops/document-ops";
import {
  applyAutocompleteToken,
  backspaceAtCursor,
  deleteTokenOrWordBeforeCursor,
  filterAutocompleteTokens,
  formatTokenReference,
  getAutocompleteContext,
  insertAtCursor,
} from "../ops/formula-editing";
import { buildTokenLabels, commitDisplayFormula } from "../ops/formula-helpers";
import {
  buildTokenPool,
  FORMULA_FUNCTIONS,
  getCyclicTokenReasons,
} from "../ops/formula-tokens";
import { updateHeaderCell } from "../ops/header-ops";

describe("formula-bar and token-pool helpers", () => {
  describe("happy paths", () => {
    it("builds token pool with live computed values for all categories", () => {
      let doc = createSampleInvoiceDocument();
      const numHeader = doc.header.cells.find(
        (c) => c.source.kind === "input" && c.source.type === "number",
      );
      if (!numHeader) {
        const firstCell = doc.header.cells[0]!;
        doc = updateHeaderCell(doc, firstCell.id, {
          label: "Discount Pct",
          source: { kind: "input", type: "number", defaultValue: "5" },
        });
      }

      const constRes = addConstant(doc, "Tax Rate", "0.15");
      doc = constRes.document;

      const labels = buildTokenLabels(doc);
      const compRes = computeDocument(engineDocumentFor(doc), {
        minorDigits: 2,
        invoiceFields: { exchange_rate: "1.25" },
      });
      expect(compRes.ok).toBe(true);
      const computed = compRes.ok ? compRes.value : null;

      const pool = buildTokenPool(doc, labels, computed, {
        invoiceFields: { exchange_rate: "1.25" },
      });

      expect(pool.constants.some((c) => c.name === "Tax Rate" && c.liveValue === "0.15")).toBe(true);
      expect(pool.headerFields[0]?.id).toBe(EXCHANGE_RATE_TOKEN);
      expect(pool.headerFields[0]?.liveValue).toBe("1.25");
      expect(pool.headerFields.length).toBeGreaterThanOrEqual(2);
      expect(pool.numberColumns.length).toBeGreaterThan(0);
      expect(pool.sections.length).toBeGreaterThan(0);
      expect(pool.sections[0]!.rows.length).toBeGreaterThan(0);
      expect(pool.sections[0]!.rows[0]!.liveValue).not.toBeNull();
      expect(pool.sections[0]!.sectionTokens.some((t) => t.subLabel === "Base" && t.liveValue !== null)).toBe(true);
      expect(pool.sections[0]!.sectionTokens.some((t) => t.subLabel === "Subtotal" && t.liveValue !== null)).toBe(true);
      expect(pool.grandTotal.liveValue).toBe(computed?.grandTotal.amount ?? null);
    });

    it("inserts text and autocomplete tokens at exact cursor position", () => {
      const mid = insertAtCursor("[Qty] * 2", 6, 6, "+ ");
      expect(mid).toEqual({ value: "[Qty] + * 2", cursor: 8 });

      const replaced = insertAtCursor("[Qty] * [Rate]", 8, 14, formatTokenReference("Unit Price"));
      expect(replaced).toEqual({ value: "[Qty] * [Unit Price]", cursor: 20 });

      const ctx = getAutocompleteContext("[Qty] * [Uni", 12);
      expect(ctx.active).toBe(true);
      if (ctx.active) {
        const applied = applyAutocompleteToken("[Qty] * [Uni]", ctx, "Unit Price");
        expect(applied).toEqual({ value: "[Qty] * [Unit Price]", cursor: 20 });
      }
    });

    it("filters autocomplete tokens case-insensitively with prefix matches first", () => {
      const doc = createSampleInvoiceDocument();
      const labels = buildTokenLabels(doc);
      const compRes = computeDocument(engineDocumentFor(doc), { minorDigits: 2 });
      const pool = buildTokenPool(doc, labels, compRes.ok ? compRes.value : null);

      const matches = filterAutocompleteTokens(pool.allTokens, "qty");
      expect(matches.length).toBeGreaterThan(0);
      expect(matches[0]!.name).toBe("Qty");

      const subMatches = filterAutocompleteTokens(pool.allTokens, "subtotal");
      expect(subMatches.some((t) => t.subLabel === "Subtotal")).toBe(true);
    });

    it("exposes only supported @qrew/formula functions in keypad metadata", () => {
      expect(FORMULA_FUNCTIONS.map((f) => f.name)).toEqual([...FUNCTION_NAMES]);
    });
  });

  describe("edge cases", () => {
    it("detects direct self-reference and indirect multi-hop cycles with readable paths", () => {
      let doc = createSampleInvoiceDocument();
      const sec = doc.sections[0]!;
      const colA = addColumn(doc, { label: "Col A", type: "number" });
      doc = colA.document;
      const colB = addColumn(doc, {
        label: "Col B",
        type: "number",
        formula: `{{$tok:${colA.columnId!}}} + 1`,
      });
      doc = colB.document;
      const colC = addColumn(doc, {
        label: "Col C",
        type: "number",
        formula: `{{$tok:${colB.columnId!}}} * 2`,
      });
      doc = colC.document;

      const labels = buildTokenLabels(doc);
      const reasons = getCyclicTokenReasons(
        doc,
        { kind: "column", columnId: colA.columnId! },
        labels,
      );

      expect(reasons.get(colA.columnId!)).toBe("Cannot reference itself");
      expect(reasons.get(colB.columnId!)).toContain("Would create circular reference:");
      expect(reasons.get(colC.columnId!)).toContain("Would create circular reference:");
      expect(reasons.get(colC.columnId!)).toContain("Col A");
      expect(reasons.get(colC.columnId!)).toContain("Col C");

      // Grand total -> section subtotal -> section base -> row -> amount column cycle
      const amountCol = doc.columns.find((c) => c.role === "amount")!;
      const amountReasons = getCyclicTokenReasons(
        doc,
        { kind: "column", columnId: amountCol.id },
        labels,
      );
      expect(amountReasons.has(sec.baseId)).toBe(true);
      expect(amountReasons.has(sec.id)).toBe(true);
      expect(amountReasons.has(doc.grandTotal.id)).toBe(true);
    });

    it("detects row-to-amount-column and charge-to-subtotal cycles", () => {
      let doc = createSampleInvoiceDocument();
      const sec = doc.sections[0]!;
      const row = sec.rows[0]!;
      const amountCol = doc.columns.find((c) => c.role === "amount")!;
      const charge = sec.charges[0]!;
      doc = updateSection(doc, sec.id, {
        subtotalFormula: `{{$tok:${sec.baseId}}} + {{$tok:${charge.id}}}`,
      });

      const labels = buildTokenLabels(doc);
      const rowReasons = getCyclicTokenReasons(
        doc,
        { kind: "row", sectionId: sec.id, rowId: row.id },
        labels,
      );
      expect(rowReasons.has(amountCol.id)).toBe(true);
      expect(rowReasons.has(sec.baseId)).toBe(true);

      const chargeReasons = getCyclicTokenReasons(
        doc,
        { kind: "charge", sectionId: sec.id, chargeId: charge.id },
        labels,
      );
      expect(chargeReasons.has(sec.id)).toBe(true);
      expect(chargeReasons.has(doc.grandTotal.id)).toBe(true);
    });

    it("updates token pool and cycle warnings immediately on rename while keeping token ids intact", () => {
      let doc = createSampleInvoiceDocument();
      const sec = doc.sections[0]!;
      const constRes = addConstant(doc, "Old Fee", "10");
      doc = constRes.document;
      const qtyCol = doc.columns.find((c) => c.label === "Qty")!;
      const amountCol = doc.columns.find((c) => c.role === "amount")!;
      const originalFormula = amountCol.formula;

      doc = updateColumn(doc, qtyCol.id, { label: "Renamed Quantity" });
      doc = updateConstant(doc, constRes.constantId!, { label: "New Fee" });
      doc = updateSection(doc, sec.id, { title: "Labor Phase" });

      const labels = buildTokenLabels(doc);
      const pool = buildTokenPool(doc, labels, null);

      expect(pool.numberColumns.some((c) => c.name === "Renamed Quantity")).toBe(true);
      expect(pool.constants.some((c) => c.name === "New Fee")).toBe(true);
      expect(pool.sections[0]!.title).toBe("Labor Phase");
      expect(doc.columns.find((c) => c.id === amountCol.id)!.formula).toBe(originalFormula);
    });

    it("deletes full [Token] references and ignores plain numbers in autocomplete", () => {
      expect(backspaceAtCursor("[Qty] + 1", 9, 9)).toEqual({ value: "[Qty] + ", cursor: 8 });
      expect(deleteTokenOrWordBeforeCursor("[Qty] * [Unit]] Price]", 22, 22)).toEqual({
        value: "[Qty] * ",
        cursor: 8,
      });

      expect(getAutocompleteContext("100 + 25", 8)).toEqual({ active: false });
      const identCtx = getAutocompleteContext("SUM(qt", 6);
      expect(identCtx.active).toBe(true);
      if (identCtx.active) {
        expect(identCtx.query).toBe("qt");
        expect(identCtx.hasOpenBracket).toBe(false);
      }
    });
  });

  describe("error cases", () => {
    it("rejects unknown tokens or invalid expressions without mutating the document", () => {
      const doc = createSampleInvoiceDocument();
      const labels = buildTokenLabels(doc);
      const snapshot = JSON.stringify(doc);

      const badUnknown = commitDisplayFormula("[Missing Token] + 1", labels);
      expect(badUnknown.ok).toBe(false);

      const badSyntax = parseFormula("SUM(");
      expect(badSyntax.ok).toBe(false);

      expect(JSON.stringify(doc)).toBe(snapshot);
    });

    it("handles null computed document gracefully when document has an evaluation error", () => {
      let doc = createSampleInvoiceDocument();
      const sec = doc.sections[0]!;
      const rowRes = addRow(doc, sec.id, { cells: {} });
      doc = updateRowFormula(rowRes.document, sec.id, rowRes.rowId!, "1 / 0");
      const charge = sec.charges[0]!;
      doc = updateCharge(doc, sec.id, charge.id, { formula: "100 / 0" });

      const compRes = computeDocument(engineDocumentFor(doc), { minorDigits: 2 });
      expect(compRes.ok).toBe(false);

      const labels = buildTokenLabels(doc);
      const pool = buildTokenPool(doc, labels, null);
      expect(pool.grandTotal.liveValue).toBeNull();
      expect(pool.sections[0]!.subtotalValue).toBeNull();
    });
  });
});
