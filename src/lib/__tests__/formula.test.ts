import { describe, expect, it } from "vitest";
import { InvoiceDocumentSchema } from "@/contracts/qrew1/invoices";
import { computeDocument, type InvoiceDocument } from "@/lib/formula";

const id = (n: number) => `01890000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const token = (n: number) => `{{$tok:${id(n)}}}`;
const [DESCRIPTION, QTY, RATE, AMOUNT, SECTION, BASE, VAT, TOTAL] = [1, 2, 3, 4, 5, 6, 7, 8];

const column = (n: number, type: "text" | "number", extra: Partial<InvoiceDocument["columns"][number]> = {}) => ({
  id: id(n),
  label: `Column ${n}`,
  type,
  role: null,
  align: "left" as const,
  width: null,
  options: [],
  formula: null,
  totaled: false,
  decimals: null,
  ...extra,
});

const row = (n: number, qty: string, rate: string) => ({
  id: id(n),
  origin: "template" as const,
  locked: false,
  cells: { [id(DESCRIPTION)]: "Item", [id(QTY)]: qty, [id(RATE)]: rate },
  formula: null,
});

function invoice(vatFormula = `${token(BASE)} * 0.15`): InvoiceDocument {
  return {
    header: { cols: 1, rows: 1, cells: [] },
    constants: [],
    columns: [
      column(DESCRIPTION, "text", { role: "description" }),
      column(QTY, "number"),
      column(RATE, "number"),
      column(AMOUNT, "number", { role: "amount", formula: `${token(QTY)} * ${token(RATE)}`, totaled: true }),
    ],
    sections: [
      {
        id: id(SECTION),
        title: "Goods",
        rows: [row(20, "3", "100.50"), row(21, "2", "19.99")],
        charges: [{ id: id(VAT), label: "VAT", formula: vatFormula }],
        baseId: id(BASE),
        subtotal: { label: "Subtotal", formula: null },
      },
    ],
    reservedRows: [],
    grandTotal: { id: id(TOTAL), label: "Total", formula: null },
  };
}

describe("copied formula engine", () => {
  describe("happy paths", () => {
    it("computes a sample invoice the contract accepts, in decimal arithmetic", () => {
      const document = invoice();
      expect(InvoiceDocumentSchema.safeParse(document).error).toBeUndefined();

      const result = computeDocument(document, { minorDigits: 2 });
      if (!result.ok) throw new Error(result.error.message);
      expect(result.value.sections[0].base).toBe("341.48");
      expect(result.value.grandTotal.amount).toBe("392.70");
      expect(result.value.totalMinor).toBe(39270);
    });
  });

  describe("edge cases", () => {
    it("keeps 0.1 + 0.2 exact where floating point would not", () => {
      const result = computeDocument(invoice("0.1 + 0.2"), { minorDigits: 2 });
      if (!result.ok) throw new Error(result.error.message);
      expect(result.value.sections[0].charges[0].amount).toBe("0.30");
    });
  });

  describe("error cases", () => {
    it("reports an unknown token instead of a total", () => {
      expect(computeDocument(invoice(token(999)), { minorDigits: 2 }).ok).toBe(false);
    });
  });
});
