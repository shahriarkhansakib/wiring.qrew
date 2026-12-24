import { describe, expect, it } from "vitest";
import type { InvoiceDto } from "@/contracts/qrew1/invoices";
import { INVOICE_TEMPLATES_SEED } from "@/lib/seed/invoice-templates";
import { missingTokens, rowLabel, rowLabels, templateRowsOf } from "../invoice-template-rows";

const template = () => structuredClone(INVOICE_TEMPLATES_SEED[0]!.document);
const computed = {} as InvoiceDto["computed"];

describe("invoice template rows", () => {
  describe("happy paths", () => {
    it("names every section row, never the reserved ones", () => {
      const document = template();
      const labels = rowLabels(document);
      expect(Object.keys(labels)).toHaveLength(10);
      expect(Object.values(labels)).toContain("Agency Fee");
      expect(labels[document.reservedRows[0]!.id]).toBeUndefined();
    });

    it("knows a row that was removed before the page was opened, without its name", () => {
      const document = template();
      const [first] = document.sections[0]!.rows.splice(0, 1);
      document.grandTotal.formula = `{{$tok:${first!.id}}}`;
      expect(missingTokens(document)).toEqual([first!.id]);
      expect(templateRowsOf({ document, computed })[first!.id]).toBe("");
    });
  });

  describe("edge cases", () => {
    it("falls back to the first filled cell, then to nothing", () => {
      const { columns, sections } = template();
      const row = sections[0]!.rows[0]!;
      const description = columns.find((c) => c.role === "description")!.id;
      expect(rowLabel({ ...row, cells: { ...row.cells, [description]: " " } }, columns)).toBe("1085");
      expect(rowLabel({ ...row, cells: {} }, columns)).toBe("");
    });

    it("leaves out rows the invoice added itself", () => {
      const document = template();
      const row = document.sections[0]!.rows[0]!;
      row.origin = "custom";
      expect(templateRowsOf({ document, computed })[row.id]).toBeUndefined();
    });
  });

  describe("error cases", () => {
    it("does not vouch for an unknown id when the server could not compute", () => {
      const document = template();
      document.grandTotal.formula = "{{$tok:nobody}}";
      expect(templateRowsOf({ document, computed: null })).not.toHaveProperty("nobody");
    });
  });
});
