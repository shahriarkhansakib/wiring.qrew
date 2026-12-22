import { describe, expect, it } from "vitest";
import {
  engineDocumentFor,
  fillFileCells,
  minorToDecimal,
  usesFileValues,
  type InvoiceDocument,
  type InvoiceFileValues,
} from "../invoice-file-values";

const file: InvoiceFileValues = {
  number: "F-7",
  title: "Shipment",
  stage: "Open",
  clientName: null,
  fields: { weight: 12, fragile: true, tags: ["a", "b"], note: "heavy" },
  expenses: {},
};

const document = (...fields: string[]): InvoiceDocument => ({
  header: {
    cols: 1,
    rows: Math.max(1, fields.length),
    cells: fields.map((field, row) => ({
      id: field,
      row,
      col: 0,
      rowspan: 1,
      colspan: 1,
      label: field,
      source: { kind: "file", field },
    })),
  },
  constants: [],
  columns: [],
  sections: [],
  reservedRows: [],
  grandTotal: { id: "total", label: "Total", formula: null },
});

describe("invoice file values", () => {
  describe("happy paths", () => {
    it("fills file cells with printed text", () => {
      const headerValues: Record<string, string> = {};
      const result = fillFileCells(
        document("number", "weight", "fragile", "tags", "client_name"),
        headerValues,
        file,
      );
      expect(result).toEqual({ problems: [], blocked: false });
      expect(headerValues).toEqual({
        number: "F-7",
        weight: "12",
        fragile: "Yes",
        tags: "a, b",
        client_name: "",
      });
    });

    it("writes minor units as the currency's decimal", () => {
      expect(minorToDecimal(150050, "BDT")).toBe("1500.50");
      expect(minorToDecimal(0, "JPY")).toBe("0");
    });

    it("gives the engine a number input for a numeric value and text otherwise", () => {
      const cells = engineDocumentFor(document("weight", "note"), { weight: "12", note: "heavy" })
        .header.cells;
      expect(cells.map((c) => c.source)).toEqual([
        expect.objectContaining({ kind: "input", type: "number" }),
        expect.objectContaining({ kind: "input", type: "text" }),
      ]);
    });
  });

  describe("edge cases", () => {
    it("keeps the printed value of a frozen cell over the file's", () => {
      const headerValues: Record<string, string> = {};
      fillFileCells(document("title"), headerValues, file, { title: "As issued" });
      expect(headerValues.title).toBe("As issued");
    });

    it("sees an expense token in a formula as using file values", () => {
      const plain = document();
      expect(usesFileValues(plain)).toBe(false);
      plain.grandTotal.formula = "{{$tok:EXP_FUEL}}";
      expect(usesFileValues(plain)).toBe(true);
    });
  });

  describe("error cases", () => {
    it("reports a custom field the file has no value for, on its cell", () => {
      const result = fillFileCells(document("volume"), {}, file);
      expect(result.problems).toContainEqual(
        expect.objectContaining({
          code: "FILE_VALUE_MISSING",
          location: { kind: "header", cellId: "volume" },
        }),
      );
    });
  });
});
