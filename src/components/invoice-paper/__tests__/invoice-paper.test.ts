import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ComputedInvoiceSchema, type ComputedInvoice } from "@/contracts/qrew1/invoices";
import { INVOICE_PAPER_SAMPLES } from "@/features/ui-components/invoice-paper/samples";
import {
  buildHeaderGridRows,
  formatCurrencyAmount,
  formatGroupedDecimal,
  InvoicePaper,
} from "../index";

describe("InvoicePaper", () => {
  describe("happy paths", () => {
    it("computes all gallery fixtures via @/lib/formula and validates against ComputedInvoiceSchema", () => {
      for (const sample of INVOICE_PAPER_SAMPLES) {
        const parsed = ComputedInvoiceSchema.safeParse(sample.invoice);
        expect(parsed.success, `Sample "${sample.id}" failed ComputedInvoiceSchema`).toBe(true);
      }
    });

    it("renders title block, header spans, sections, charges, subtotals, column totals, grand total, and terms in order", () => {
      const short = INVOICE_PAPER_SAMPLES.find((s) => s.id === "short")!;
      const html = renderToStaticMarkup(
        React.createElement(InvoicePaper, { invoice: short.invoice, meta: short.meta })
      );

      expect(html).toContain("Chittagong Trade Hub");
      expect(html).toContain("Standard Freight &amp; Clearance Invoice");
      expect(html).toContain("INV-2026-0042");
      expect(html).toContain("2026-04-09");
      expect(html).toContain("2026-04-23");
      expect(html).toContain("Revision 2");
      expect(html).toContain("Amount (BDT)");
      expect(html).toContain("VAT (15%)");
      expect(html).toContain("Contract Discount");
      expect(html).toContain("BDT -500.00");
      expect(html).toContain("Section A Subtotal");
      expect(html).toContain("Section B Subtotal");
      expect(html).toContain("Totals");
      expect(html).toContain(
        formatCurrencyAmount(
          short.invoice.grandTotal.amount,
          short.invoice.currency,
          short.invoice.minorDigits
        )
      );
      expect(html).toContain("Net 14 days via bank transfer or BEFTN to Chittagong Trade Hub.");

      // Order check: title -> header -> section A -> section B -> grand total -> terms
      const titleIdx = html.indexOf("Chittagong Trade Hub");
      const headerIdx = html.indexOf("Consignment Ref");
      const secAIdx = html.indexOf("Section A Subtotal");
      const secBIdx = html.indexOf("Section B Subtotal");
      const grandIdx = html.indexOf("Grand Total");
      const termsIdx = html.indexOf("Payment terms");
      expect(titleIdx).toBeLessThan(headerIdx);
      expect(headerIdx).toBeLessThan(secAIdx);
      expect(secAIdx).toBeLessThan(secBIdx);
      expect(secBIdx).toBeLessThan(grandIdx);
      expect(grandIdx).toBeLessThan(termsIdx);
    });

    it("renders DRAFT and VOID marks and hides Revision when 0 or omitted", () => {
      const longSample = INVOICE_PAPER_SAMPLES.find((s) => s.id === "long")!;
      const draftHtml = renderToStaticMarkup(
        React.createElement(InvoicePaper, { invoice: longSample.invoice, meta: longSample.meta })
      );
      expect(draftHtml).toContain("DRAFT");
      expect(draftHtml).not.toContain("Revision 0");
      expect(draftHtml.match(/>DRAFT</g)).toHaveLength(1);

      const voidSample = INVOICE_PAPER_SAMPLES.find((s) => s.id === "void")!;
      const voidHtml = renderToStaticMarkup(
        React.createElement(InvoicePaper, { invoice: voidSample.invoice, meta: voidSample.meta })
      );
      expect(voidHtml.match(/>VOID</g)).toHaveLength(1);
      expect(voidHtml).toContain("Revision 1");
      expect(voidHtml).toContain("Superseded by revised PO #PO-4490");
    });

    it("formats decimal and currency amounts with thousands grouping and no floating-point drift", () => {
      expect(formatGroupedDecimal("12500", 2)).toBe("12,500.00");
      expect(formatGroupedDecimal("1250000.5", 2)).toBe("1,250,000.50");
      expect(formatGroupedDecimal("-500", 2)).toBe("-500.00");
      expect(formatCurrencyAmount("12500", "BDT", 2)).toBe("BDT 12,500.00");
      expect(formatCurrencyAmount("12500", "JPY", 0)).toBe("JPY 12,500");
      expect(formatCurrencyAmount("999999999999999.99", "BDT", 2)).toBe(
        "BDT 999,999,999,999,999.99"
      );
    });
  });

  describe("edge cases", () => {
    it("shows the marker beside the revision on a revised draft, and none on an issued invoice", () => {
      const { invoice, meta } = INVOICE_PAPER_SAMPLES.find((s) => s.id === "short")!;
      const render = (overrides: Partial<typeof meta>) =>
        renderToStaticMarkup(
          React.createElement(InvoicePaper, { invoice, meta: { ...meta, ...overrides } })
        );
      const revised = render({ status: "draft", revision: 2 });
      expect(revised.match(/>DRAFT</g)).toHaveLength(1);
      expect(revised).toContain("Revision 2");
      expect(render({ status: "issued", revision: 0 })).not.toMatch(/>(DRAFT|VOID)</);
    });

    it("renders all 100 rows and exact formula-computed grand total", () => {
      const longSample = INVOICE_PAPER_SAMPLES.find((s) => s.id === "long")!;
      const html = renderToStaticMarkup(
        React.createElement(InvoicePaper, { invoice: longSample.invoice, meta: longSample.meta })
      );

      expect(html).toContain("Line Item #1 ");
      expect(html).toContain("Container Handling &amp; Port Wharfage Batch #100");
      expect(html).toContain(
        formatCurrencyAmount(
          longSample.invoice.grandTotal.amount,
          longSample.invoice.currency,
          longSample.invoice.minorDigits
        )
      );
    });

    it("preserves 5-column header rowspan and colspan without shifting uncovered slots", () => {
      const short = INVOICE_PAPER_SAMPLES.find((s) => s.id === "short")!;
      const grid = buildHeaderGridRows(short.invoice.header);
      expect(grid).toHaveLength(2);
      // Row 0 has 3 cells (colspan 2 + colspan 1 + rowspan 2 colspan 2 = 5 cols)
      expect(grid[0]).toHaveLength(3);
      // Row 1 has 2 cells (colspan 2 + colspan 1; cols 3..4 covered by row 0's rowspan 2)
      expect(grid[1]).toHaveLength(2);
      expect(grid[0][2].rowspan).toBe(2);
      expect(grid[0][2].colspan).toBe(2);

      const html = renderToStaticMarkup(
        React.createElement(InvoicePaper, { invoice: short.invoice, meta: short.meta })
      );
      expect(html).toContain('rowSpan="2"');
      expect(html).toContain('colSpan="2"');
    });

    it("renders Bangla text verbatim in header, sections, and line items", () => {
      const short = INVOICE_PAPER_SAMPLES.find((s) => s.id === "short")!;
      const html = renderToStaticMarkup(
        React.createElement(InvoicePaper, { invoice: short.invoice, meta: short.meta })
      );

      expect(html).toContain("বাংলাদেশ");
      expect(html).toContain("বেঙ্গল নিটওয়্যার");
      expect(html).toContain("কাস্টমস ও ফ্রেইট");
      expect(html).toContain("ঢাকা এক্সপ্রেস");
    });

    it("renders an empty section (0 rows) cleanly with its title and subtotal", () => {
      const minimal = INVOICE_PAPER_SAMPLES.find((s) => s.id === "minimal")!;
      const html = renderToStaticMarkup(
        React.createElement(InvoicePaper, { invoice: minimal.invoice, meta: minimal.meta })
      );

      expect(html).toContain("Empty Section");
      expect(html).toContain("BDT 0.00");
    });
  });

  describe("error cases", () => {
    it("still marks a draft that has no number, dates or recipient", () => {
      const { invoice, meta } = INVOICE_PAPER_SAMPLES.find((s) => s.id === "short")!;
      const html = renderToStaticMarkup(
        React.createElement(InvoicePaper, {
          invoice: { ...invoice, billedTo: "", issueDate: null, dueDate: null } as ComputedInvoice,
          meta: { ...meta, status: "draft", invoiceNumber: null, issueDate: null, dueDate: null },
        })
      );
      expect(html.match(/>DRAFT</g)).toHaveLength(1);
      expect(html).not.toContain("Invoice #");
    });

    it("omits missing optional values without printing undefined, null, or empty labels", () => {
      const minimal = INVOICE_PAPER_SAMPLES.find((s) => s.id === "minimal")!;
      const html = renderToStaticMarkup(
        React.createElement(InvoicePaper, { invoice: minimal.invoice, meta: minimal.meta })
      );

      expect(html).not.toContain("undefined");
      expect(html).not.toContain("null");
      expect(html).not.toContain("Billed to");
      expect(html).not.toContain("Invoice #");
      expect(html).not.toContain("Issue date");
      expect(html).not.toContain("Due date");
      expect(html).not.toContain("Payment terms");
      expect(html).not.toContain("Void reason");
    });

    it("handles rows with missing cell keys without throwing or printing undefined", () => {
      const short = INVOICE_PAPER_SAMPLES.find((s) => s.id === "short")!;
      const sparseInvoice: ComputedInvoice = {
        ...short.invoice,
        sections: [
          {
            ...short.invoice.sections[0],
            rows: [
              {
                id: short.invoice.sections[0].rows[0].id,
                origin: "custom",
                locked: false,
                cells: {},
              },
            ],
          },
        ],
      };

      const html = renderToStaticMarkup(
        React.createElement(InvoicePaper, { invoice: sparseInvoice, meta: short.meta })
      );
      expect(html).not.toContain("undefined");
      expect(html).not.toContain("null");
    });
  });
});
