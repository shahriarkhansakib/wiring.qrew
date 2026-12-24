import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { READ_ONLY_CAPABILITIES } from "@/components/invoice-document";
import type { ComputedInvoice } from "@/contracts/qrew1/invoices";
import { canUseEditMode } from "../invoice-helpers";
import { invoiceWarnings } from "../invoice-warnings";
import { InvoiceModeTabs } from "../InvoiceModeTabs";

const computed = (totalMinor: number, lines: number) =>
  ({ totalMinor, sections: [{ rows: Array(lines).fill({}) }] }) as unknown as ComputedInvoice;
const FINE = {
  clientId: null,
  recipientName: "Rupsha Exports",
  computed: computed(100, 1),
  formulaWarnings: [],
  problems: [],
};
const missing = (rowId: string) => ({
  code: "ROW_NOT_ON_INVOICE" as const,
  message: "'Port dues' is not on this invoice, so it counts as 0",
  location: { kind: "row" as const, sectionId: "s", rowId },
});

describe("invoice warnings and modes", () => {
  describe("happy paths", () => {
    it("has nothing to say about a complete invoice", () => {
      expect(invoiceWarnings(FINE)).toEqual([]);
    });

    it("names what is missing", () => {
      expect(invoiceWarnings({ ...FINE, recipientName: " " })).toEqual(["There is no recipient."]);
      expect(invoiceWarnings({ ...FINE, computed: computed(0, 2) })).toEqual(["The total is 0."]);
      expect(invoiceWarnings({ ...FINE, computed: computed(0, 0) })).toEqual(["There are no lines."]);
    });
  });

  describe("edge cases", () => {
    it("says once that a line counts as 0, however many formulas name it", () => {
      expect(invoiceWarnings({ ...FINE, formulaWarnings: [missing("a"), missing("b")] })).toEqual([
        "'Port dues' is not on this invoice, so it counts as 0.",
      ]);
    });

    it("opens Edit only for what Fill cannot do", () => {
      const caps = { ...READ_ONLY_CAPABILITIES, values: true, reservedRows: true, oneOffRows: true };
      expect(canUseEditMode(caps)).toBe(false);
      for (const key of ["arrange", "formulas", "sections", "columns"] as const) {
        expect(canUseEditMode({ ...caps, [key]: true })).toBe(true);
      }
    });

    it("shows no tabs when there is only one mode", () => {
      const tabs = (modes: ("fill" | "edit")[]) =>
        renderToStaticMarkup(
          React.createElement(InvoiceModeTabs, { modes, active: "fill", onChange: () => {} }),
        );
      expect(tabs(["fill"])).toBe("");
      expect(tabs(["fill", "edit"])).toContain("Edit");
    });
  });

  describe("error cases", () => {
    it("leaves errors to the error list while the invoice does not compute", () => {
      const problem = {
        code: "FILE_VALUE_MISSING",
        message: "The file has no value for 'grt'",
        location: { kind: "header" as const, cellId: "c" },
      };
      expect(invoiceWarnings({ ...FINE, problems: [problem] })).toEqual([`${problem.message}.`]);
      expect(invoiceWarnings({ ...FINE, computed: null, problems: [problem] })).toEqual([]);
    });
  });
});
