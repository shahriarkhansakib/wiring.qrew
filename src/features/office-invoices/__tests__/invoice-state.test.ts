import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { InvoiceDocument, InvoiceDto } from "@/contracts/qrew1/invoices";
import { addsReservedRow, currentResult, toPayload, typedHeaderValues, withServerRowFlags } from "../draft-state";
import {
  buildAuthorNameMap,
  creatableTemplates,
  problemLocationSummary,
  safePdfFilename,
  toCapabilities,
  toDraft,
  toRevisionCapabilities,
  toSaveError,
  todayIsoDate,
} from "../invoice-helpers";

const D = { clientName: "c", poNumber: "po", quantity: "q", rate: "r" };
const column = (id: string, formula: string | null, role: "amount" | null) => ({
  id,
  label: id,
  type: "number" as const,
  role,
  align: "right" as const,
  width: null,
  options: [],
  formula,
  totaled: false,
  decimals: null,
});
const header = (id: string, col: number, source: InvoiceDocument["header"]["cells"][number]["source"]) =>
  ({ id, row: 0, col, rowspan: 1, colspan: 1, label: id, source });

/** Two units are needed for a total: quantity (blank) x 1500. */
function document(): InvoiceDocument {
  return {
    header: {
      cols: 2,
      rows: 1,
      cells: [
        header(D.clientName, 0, { kind: "client", field: "name" }),
        header(D.poNumber, 1, { kind: "input", type: "text", defaultValue: "" }),
      ],
    },
    constants: [],
    columns: [column(D.quantity, null, null), column(D.rate, null, null), column("a", "{{$tok:q}} * {{$tok:r}}", "amount")],
    sections: [
      {
        id: "s",
        title: "Services",
        rows: [{ id: "row", origin: "template", locked: false, cells: { [D.rate]: "1500" }, formula: null }],
        charges: [],
        baseId: "base",
        subtotal: { label: "Subtotal", formula: null },
      },
    ],
    reservedRows: [],
    grandTotal: { id: "t", label: "Total", formula: null },
  };
}

const ALL = {
  update: true,
  rowsReserved: true,
  rowsCustom: true,
  rowsArrange: true,
  formulas: true,
  sections: true,
  columns: true,
};

const saved = {
  currency: "USD",
  draftNumber: "DRAFT-SRV-0001",
  issuedNumber: null,
  billedTo: "Rupsha Exports",
  computed: null,
  document: document(),
  headerValues: {},
  clientId: null,
  recipientName: "Rupsha Exports",
  issueDate: null,
  dueDate: null,
  paymentTerms: null,
  exchangeRate: null,
} as unknown as InvoiceDto;

const template = (name: string, latestVersionNo: number, isDefault: boolean, status = "active") =>
  ({ kind: "general", name, latestVersionNo, isDefault, status }) as Parameters<typeof creatableTemplates>[0][number];

describe("invoice editor state", () => {
  describe("happy paths", () => {
    it("maps keys to capabilities, never the template-only rows key", () => {
      expect(toCapabilities(ALL)).toMatchObject({ values: true, rows: false, headerFields: true, constants: true });
    });

    it("computes totals locally while edits are unsaved", () => {
      const draft = toDraft(saved);
      draft.document.sections[0]!.rows[0]!.cells[D.quantity] = "2";
      expect(currentResult(draft, saved, true, {}).computed?.totalMinor).toBe(300_000);
      expect(currentResult(draft, saved, false, {}).computed).toBeNull();
    });

    it("offers only active published templates, the default first", () => {
      const items = [
        template("B", 1, false),
        template("Draft", 0, false),
        template("Old", 2, false, "archived"),
        template("Z", 1, true),
      ];
      expect(creatableTemplates(items).map((t) => t.name)).toEqual(["Z", "B"]);
    });
  });

  describe("edge cases", () => {
    it("gives a member with only update values and nothing else", () => {
      const only = toCapabilities({
        ...ALL,
        rowsReserved: false,
        rowsCustom: false,
        rowsArrange: false,
        formulas: false,
        sections: false,
        columns: false,
      });
      expect(Object.entries(only).filter(([, on]) => on).map(([key]) => key)).toEqual(["values"]);
      expect(Object.values(toCapabilities({ ...ALL, update: false })).some(Boolean)).toBe(false);
    });

    it("sends blank text as not set and stores only typed header values", () => {
      const draft = { ...toDraft(saved), recipientName: "  ", paymentTerms: "" };
      expect(toPayload(draft)).toMatchObject({ recipientName: null, paymentTerms: null });
      expect(typedHeaderValues(saved.document, { [D.poNumber]: "PO-1", [D.clientName]: "x" })).toEqual({
        [D.poNumber]: "PO-1",
      });
    });

    it("notices an inserted reserved row, not other edits", () => {
      const before = document();
      const after = document();
      expect(addsReservedRow(before, after)).toBe(false);
      after.sections[0]!.rows.push({ id: "new", origin: "reserved", locked: false, cells: {}, formula: null });
      expect(addsReservedRow(before, after)).toBe(true);
    });

    it("takes only the server's row flags, keeping the object when they match", () => {
      const local = document();
      expect(withServerRowFlags(local, saved.document)).toBe(local);
      const server = document();
      server.sections[0]!.rows[0]!.origin = "custom";
      server.sections[0]!.rows[0]!.cells[D.rate] = "1";
      const merged = withServerRowFlags(local, server).sections[0]!.rows[0]!;
      expect(merged.origin).toBe("custom");
      expect(merged.cells[D.rate]).toBe("1500");
    });
  });

  describe("error cases", () => {
    it("places field and locked-row errors beside their cause", () => {
      const view = toSaveError(
        new ApiError({
          status: 422,
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: [
            { field: "exchangeRate", message: "Exchange rate must be above 0" },
            { field: "rows.abc", message: "This row is locked" },
          ],
        }),
        document(),
      );
      expect(view.fields.exchangeRate).toBe("Exchange rate must be above 0");
      expect(view.lockedRowIds).toEqual(["abc"]);
    });

    it("titles a 403 as a change you cannot make", () => {
      const view = toSaveError(new ApiError({ status: 403, code: "FORBIDDEN", message: "You need a key" }), document());
      expect(view.title).toBe("You cannot make this change");
      expect(view.description).toBe("You need a key");
    });
  });

  describe("revision capabilities and lifecycle helpers", () => {
    it("gates revision structure on revise.values + revise.structure + own key", () => {
      const valuesOnly = toRevisionCapabilities({
        ...ALL,
        reviseValues: true,
        reviseStructure: false,
      });
      expect(valuesOnly.values).toBe(true);
      expect(valuesOnly.rows).toBe(false);
      expect(valuesOnly.reservedCatalog).toBe(false);
      expect(valuesOnly.oneOffRows).toBe(false);
      expect(valuesOnly.sections).toBe(false);

      const withStructure = toRevisionCapabilities({
        ...ALL,
        reviseValues: true,
        reviseStructure: true,
        columns: false,
      });
      expect(withStructure.values).toBe(true);
      expect(withStructure.oneOffRows).toBe(true);
      expect(withStructure.sections).toBe(true);
      expect(withStructure.columns).toBe(false);
      expect(withStructure.rows).toBe(false);
      expect(withStructure.reservedCatalog).toBe(false);
    });

    it("formats todayIsoDate, safePdfFilename, and problemLocationSummary", () => {
      expect(todayIsoDate(new Date(2026, 2, 5))).toBe("2026-03-05");
      expect(safePdfFilename("INV/2026:01")).toBe("INV-2026-01.pdf");
      expect(
        problemLocationSummary({
          code: "DIVIDE_BY_ZERO",
          message: "Division by zero",
          location: { kind: "grandTotal" },
        }),
      ).toBe("Grand total");
    });

    it("resolves revision author names by membershipId only when office.member.read is allowed", () => {
      const members = [
        {
          id: "019a0000-0000-7000-8000-000000000001",
          tenantId: "019a0000-0000-7000-8000-000000000010",
          officeId: "019a0000-0000-7000-8000-000000000020",
          officeName: "Chittagong",
          officeSlug: "chittagong",
          membershipId: "019a0000-0000-7000-8000-000000000099",
          userId: "019a0000-0000-7000-8000-000000000050",
          userName: "Ayesha Rahman",
          userEmail: "ayesha@qrew.demo",
          roleId: "019a0000-0000-7000-8000-000000000030",
          roleKey: "office_manager",
          roleName: "Office Manager",
          customRoles: [],
          status: "active" as const,
          createdAt: "2026-03-01T00:00:00.000Z",
        },
      ];
      const map = buildAuthorNameMap(members, true);
      expect(map.get("019a0000-0000-7000-8000-000000000099")).toBe("Ayesha Rahman");
      // Assignment id alone must not match; org owners outside the office have no entry.
      expect(map.get("019a0000-0000-7000-8000-000000000001")).toBeUndefined();
      expect(map.get("019a0000-0000-7000-8000-000000000777")).toBeUndefined();
      // Without permission, no names are exposed.
      expect(buildAuthorNameMap(members, false).size).toBe(0);
    });
  });
});
