import { describe, expect, it } from "vitest";
import { InvoiceDocumentSchema } from "@/contracts/qrew1/invoices";
import { uuidV7 } from "@/lib/uuid-v7";
import { classifyInvoiceChanges } from "../invoices-changes";
import { SEED_DOC_IDS as D, serviceTemplateDocument } from "./invoice-fixtures";

const stored = serviceTemplateDocument(1);
const edit = (change: (doc: ReturnType<typeof serviceTemplateDocument>) => void) => {
  const doc = structuredClone(stored);
  change(doc);
  return classifyInvoiceChanges(stored, doc);
};

describe("classifyInvoiceChanges", () => {
  describe("happy paths", () => {
    it("needs no extra key for values", () => {
      expect(edit((d) => (d.sections[0]!.rows[0]!.cells[D.quantity] = "5")).keys).toEqual([]);
    });

    it.each([
      ["office.invoice.rows.reserved", (d: typeof stored) => d.sections[0]!.rows.push({ ...d.reservedRows[0]!, id: uuidV7() })],
      ["office.invoice.rows.arrange", (d: typeof stored) => d.sections[0]!.rows.reverse()],
      ["office.invoice.structure.formulas", (d: typeof stored) => (d.constants[0]!.value = "0.2")],
      ["office.invoice.structure.sections", (d: typeof stored) => (d.sections[0]!.title = "Other")],
      ["office.invoice.structure.columns", (d: typeof stored) => (d.columns[1]!.label = "Item")],
    ])("needs %s", (key, change) => {
      expect(edit(change).keys).toEqual([key]);
    });
  });

  describe("edge cases", () => {
    it("treats a claimed reserved row that matches nothing as one-off", () => {
      const result = edit((d) =>
        d.sections[0]!.rows.push({ id: uuidV7(), origin: "reserved", locked: true, cells: { [D.rate]: "9" }, formula: null }),
      );
      expect(result.keys).toEqual(["office.invoice.rows.custom"]);
      expect(result.document.sections[0]!.rows.at(-1)).toMatchObject({ origin: "custom", locked: false });
    });

    it("lets a column go with its values, locked rows and the catalog included", () => {
      const result = edit((d) => {
        d.columns = d.columns.filter((c) => c.id !== D.description);
        for (const row of [...d.sections[0]!.rows, ...d.reservedRows]) delete row.cells[D.description];
      });
      expect(result.lockedRowId).toBeNull();
      expect(result.keys).toEqual(["office.invoice.structure.columns"]);
      expect(result.document.reservedRows.every((r) => !(D.description in r.cells))).toBe(true);
      expect(InvoiceDocumentSchema.safeParse(result.document).success).toBe(true);
    });

    it("asks for the formula key when a line with its own formula comes back", () => {
      const row = { id: uuidV7(), origin: "template" as const, locked: false, cells: {}, formula: "2 * 3" };
      expect(edit((d) => d.sections[0]!.rows.push(row)).keys.toSorted()).toEqual([
        "office.invoice.rows.custom",
        "office.invoice.structure.formulas",
      ]);
    });

    it("knows a reserved line by its description, not by what the client claims", () => {
      const copy = (description: string) => {
        const row = { ...structuredClone(stored.reservedRows[0]!), id: uuidV7(), origin: "custom" as const };
        row.cells = { ...row.cells, [D.rate]: "5", [D.description]: description };
        return edit((d) => d.sections[0]!.rows.push(row)).keys;
      };
      expect(copy("Travel")).toEqual(["office.invoice.rows.reserved"]);
      expect(copy("Taxi")).toEqual(["office.invoice.rows.custom"]);
    });

    it("keeps the stored catalog", () => {
      expect(edit((d) => (d.reservedRows = [])).document.reservedRows).toEqual(stored.reservedRows);
    });
  });

  describe("error cases", () => {
    it("reports a changed locked row, whatever the client claims", () => {
      const result = edit((d) => {
        d.sections[0]!.rows[1]!.locked = false;
        d.sections[0]!.rows[1]!.cells[D.rate] = "0";
      });
      expect(result.lockedRowId).toBe(D.serviceFee);
      expect(result.document.sections[0]!.rows[1]!.locked).toBe(true);
    });

    it("needs rows.custom to remove a template row", () => {
      expect(edit((d) => d.sections[0]!.rows.shift()).keys).toEqual(["office.invoice.rows.custom"]);
    });
  });
});
