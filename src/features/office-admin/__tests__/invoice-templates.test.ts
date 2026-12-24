import { describe, expect, it } from "vitest";
import { addCharge, addColumn, addConstant, addRow, deleteColumn } from "@/components/invoice-document";
import type { InvoiceDocument } from "@/contracts";
import { INVOICE_TEMPLATES_SEED } from "@/lib/seed/invoice-templates";
import {
  buildPreviewInvoice,
  changedDraftParts,
  conflictingSeries,
  describeProblemPlace,
  diffTemplateDocuments,
  numberingDetailErrors,
  problemAnchor,
  problemMessage,
  refusedChange,
  templateCapabilities,
  templateFieldErrors,
  toNumberingRequest,
} from "../invoice-templates/template-helpers";

const seed = () => structuredClone(INVOICE_TEMPLATES_SEED[0]!.document) as InvoiceDocument;
const preview = (document: InvoiceDocument) =>
  buildPreviewInvoice(document, { currency: "USD", today: "2026-12-21" });
const NO_KEYS = { layout: false, rows: false, reservedItems: false, headerFields: false };

describe("invoice template builder helpers", () => {
  describe("happy paths", () => {
    it("computes a preview of every seed template", () => {
      for (const template of INVOICE_TEMPLATES_SEED) {
        const result = preview(template.document as InvoiceDocument);
        expect(result.ok, template.name).toBe(true);
      }
    });

    it("lists a new column, constant, row and charge as changes", () => {
      const before = seed();
      const section = before.sections[1]!;
      let after = addColumn(before, { label: "Remarks", type: "text" }).document as InvoiceDocument;
      after = addConstant(after, "Levy", "0.1").document as InvoiceDocument;
      after = addRow(after, section.id, { origin: "template" }).document as InvoiceDocument;
      after = addCharge(after, section.id, "VAT", `{{$tok:${section.baseId}}} * 0.15`)
        .document as InvoiceDocument;

      const added = diffTemplateDocuments(before, after).filter((c) => c.kind === "added");
      expect(added.map((c) => c.label)).toEqual([
        "Constant: Levy",
        "Column: Remarks",
        "Row: (no description)",
        "Charge: VAT",
      ]);
    });

    it("finds no change when the database only reordered the keys", () => {
      const reorder = (value: unknown): unknown =>
        Array.isArray(value)
          ? value.map(reorder)
          : value && typeof value === "object"
            ? Object.fromEntries(
                Object.entries(value).reverse().map(([key, part]) => [key, reorder(part)]),
              )
            : value;
      expect(diffTemplateDocuments(seed(), reorder(seed()) as InvoiceDocument)).toEqual([]);
    });

    it("maps every key to the parts it may change", () => {
      expect(templateCapabilities({ ...NO_KEYS, rows: true })).toMatchObject({
        rows: true,
        formulas: true,
        values: true,
        columns: false,
        headerFields: false,
      });
      expect(templateCapabilities({ ...NO_KEYS, layout: true })).toMatchObject({
        columns: true,
        sections: true,
        constants: true,
        rows: false,
      });
    });
  });

  describe("edge cases", () => {
    it("lets someone with only the header key edit only the header table", () => {
      const capabilities = templateCapabilities({ ...NO_KEYS, headerFields: true });
      expect(Object.entries(capabilities).filter(([, on]) => on)).toEqual([["headerFields", true]]);
    });

    it("reports no change for an identical document and one for a reorder", () => {
      const document = seed();
      expect(diffTemplateDocuments(document, seed())).toEqual([]);
      const reordered = { ...document, columns: [...document.columns].reverse() };
      expect(diffTemplateDocuments(document, reordered)).toHaveLength(1);
    });

    it("sends the default format for a blank field and picks the series a conflict is shown on", () => {
      const saved = toNumberingRequest({
        draft: { format: " ", resetPeriod: "never" },
        issued: { format: "", resetPeriod: "yearly" },
      });
      expect(saved.issued.format).toBe("{PREFIX}-{YYYY}-{SEQ:4}");
      expect(conflictingSeries(saved, { ...saved, issued: { ...saved.issued, format: "X{SEQ}" } }))
        .toEqual(["issued"]);
      expect(conflictingSeries(saved, saved)).toEqual(["draft", "issued"]);
    });
  });

  describe("error cases", () => {
    it("says where a problem is and which element to jump to", () => {
      const document = seed();
      const section = document.sections[0]!;
      const location = {
        kind: "charge" as const,
        sectionId: section.id,
        chargeId: section.charges[0]!.id,
      };
      expect(describeProblemPlace(location, document)).toBe("AS PER PORT TARIFF, charge Vat");
      expect(problemAnchor(location)).toBe(`charge:${section.id}:${section.charges[0]!.id}`);
      expect(problemAnchor({ kind: "document" })).toBeNull();
    });

    it("names the items in a problem, or says one is gone", () => {
      const known = "01960000-0000-7000-8000-000000000001";
      const gone = "01960000-0000-7000-8000-000000000002";
      expect(problemMessage(`Unknown token '${gone}' in ${known}`, { [known]: "Rate" })).toBe(
        "Unknown token 'a deleted item' in Rate",
      );
    });

    it("refuses an edit that reaches a part the person cannot change", () => {
      const before = seed();
      const notes = addColumn(before, { label: "Remarks", type: "text" })
        .document as InvoiceDocument;
      expect(changedDraftParts(before, notes)).toEqual(["layout"]);
      expect(refusedChange(before, notes, { ...NO_KEYS, layout: true })).toBeNull();

      const description = before.columns.find((c) => c.role === "description")!;
      const dropped = deleteColumn(before, description.id).document as InvoiceDocument;
      expect(changedDraftParts(before, dropped)).toEqual(["layout"]);

      const added = addRow(before, before.sections[0]!.id, { origin: "reserved" })
        .document as InvoiceDocument;
      expect(refusedChange(before, added, { ...NO_KEYS, reservedItems: true })).toContain(
        "rows, charges and formulas",
      );
    });

    it("does not add a constant that is not a plain number", () => {
      const before = seed();
      for (const value of ["15%", "1,000", ""]) {
        const result = addConstant(before, "Levy", value);
        expect(result.error, value).toBeDefined();
        expect(result.document).toBe(before);
      }
    });

    it("explains why a preview cannot be computed", () => {
      const document = seed();
      document.grandTotal.formula = "{{$tok:missing}}";
      expect(preview(document)).toMatchObject({ ok: false });
    });

    it("puts a taken code and a number conflict on the code, and details on their fields", () => {
      for (const code of ["TEMPLATE_CODE_TAKEN", "INVOICE_NUMBER_FORMAT_CONFLICT"]) {
        expect(templateFieldErrors({ code, message: "Taken" })).toEqual({ code: "Taken" });
      }
      expect(
        templateFieldErrors({
          code: "VALIDATION_ERROR",
          message: "Invalid",
          details: [{ field: "name", message: "Too long" }],
        }),
      ).toEqual({ name: "Too long" });
      expect(templateFieldErrors({ code: "INTERNAL_ERROR", message: "Boom" })).toEqual({
        form: "Boom",
      });
      expect(numberingDetailErrors([{ field: "issued.format", message: "No" }])).toEqual({
        issued: { format: "No" },
      });
    });

    it("recomputes preview totals with ephemeral overrides without mutating the draft or locked/calculated cells", () => {
      let doc = seed();
      const amountCol = doc.columns.find((c) => c.role === "amount")!;
      // Add a calculated column to verify calculated cells ignore direct overrides.
      const calcColRes = addColumn(doc, {
        label: "Double",
        type: "number",
        formula: `{{$tok:${amountCol.id}}} * 2`,
      });
      doc = calcColRes.document;
      const calcColId = calcColRes.columnId!;
      const firstRow = doc.sections[0]!.rows[0]!;
      const originalVal = firstRow.cells[amountCol.id];

      const baseline = preview(doc);
      expect(baseline.ok).toBe(true);
      const updated = buildPreviewInvoice(doc, {
        currency: "USD",
        today: "2026-04-01",
        cellOverrides: {
          [firstRow.id]: {
            [amountCol.id]: "987",
            [calcColId]: "999999",
          },
        },
      });
      expect(updated.ok).toBe(true);
      if (baseline.ok && updated.ok) {
        expect(updated.invoice.grandTotal.amount).not.toBe(baseline.invoice.grandTotal.amount);
        expect(updated.invoice.sections[0]!.rows[0]!.cells[calcColId]).toBe("1974");
      }
      // Original document remains untouched.
      expect(doc.sections[0]!.rows[0]!.cells[amountCol.id]).toBe(originalVal);

      // Transient numeric input '-' does not break preview computation.
      const transient = buildPreviewInvoice(doc, {
        currency: "USD",
        today: "2026-04-01",
        cellOverrides: { [firstRow.id]: { [amountCol.id]: "-" } },
      });
      expect(transient.ok).toBe(true);
    });
  });
});
