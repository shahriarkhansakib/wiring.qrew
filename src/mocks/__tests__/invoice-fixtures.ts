import { DEFAULT_INVOICE_NUMBERING, type InvoiceDocument } from "@/contracts/qrew1/invoices";
import type { DataStore } from "@/lib/data-store";
import { getInvoiceTemplateState } from "../invoice-template-state";

/** A fictional two-version template for tests. Ids are fixed so versions share rows and columns. */

export const id = (n: number) => `0195b000-0000-7000-8000-${String(n).padStart(12, "0")}`;

export const SEED_TEMPLATE_IDS = {
  service: id(1),
  draftOnly: id(2),
} as const;

export const SEED_DOC_IDS = {
  clientName: id(101),
  clientPhone: id(102),
  poNumber: id(103),
  vat: id(110),
  serial: id(120),
  description: id(121),
  quantity: id(122),
  rate: id(123),
  amount: id(124),
  section: id(130),
  sectionBase: id(131),
  design: id(132),
  serviceFee: id(133),
  support: id(134),
  vatCharge: id(135),
  total: id(136),
  travel: id(140),
  courier: id(141),
} as const;

const ref = (token: string) => `{{$tok:${token}}}`;

const column = (
  columnId: string,
  label: string,
  type: "serial" | "text" | "number",
  extra: Partial<InvoiceDocument["columns"][number]> = {},
): InvoiceDocument["columns"][number] => ({
  id: columnId,
  label,
  type,
  role: null,
  align: type === "number" ? "right" : "left",
  width: null,
  options: [],
  formula: null,
  totaled: false,
  decimals: null,
  ...extra,
});

function row(
  rowId: string,
  description: string,
  quantity: string,
  rate: string,
  locked = false,
): InvoiceDocument["sections"][number]["rows"][number] {
  const cells: Record<string, string> = { [SEED_DOC_IDS.description]: description };
  if (quantity) cells[SEED_DOC_IDS.quantity] = quantity;
  if (rate) cells[SEED_DOC_IDS.rate] = rate;
  return { id: rowId, origin: "template", locked, cells, formula: null };
}

export function serviceTemplateDocument(versionNo: 1 | 2): InvoiceDocument {
  const d = SEED_DOC_IDS;
  const rows = [row(d.design, "Design work", "", "1500"), row(d.serviceFee, "Service fee", "1", "500", true)];
  if (versionNo === 2) rows[0] = row(d.support, "Monthly support", "1", "2500");
  return {
    header: {
      cols: 3,
      rows: 1,
      cells: [
        { id: d.clientName, row: 0, col: 0, rowspan: 1, colspan: 1, label: "Client", source: { kind: "client", field: "name" } },
        { id: d.clientPhone, row: 0, col: 1, rowspan: 1, colspan: 1, label: "Phone", source: { kind: "client", field: "phone" } },
        { id: d.poNumber, row: 0, col: 2, rowspan: 1, colspan: 1, label: "PO number", source: { kind: "input", type: "text", defaultValue: "" } },
      ],
    },
    constants: [{ id: d.vat, label: "VAT rate", value: versionNo === 1 ? "0.1" : "0.15" }],
    columns: [
      column(d.serial, "#", "serial", { align: "center" }),
      column(d.description, "Description", "text", { role: "description" }),
      column(d.quantity, "Qty", "number"),
      column(d.rate, "Rate", "number"),
      column(d.amount, "Amount", "number", {
        role: "amount",
        formula: `${ref(d.quantity)} * ${ref(d.rate)}`,
        totaled: true,
      }),
    ],
    sections: [
      {
        id: d.section,
        title: "Services",
        rows,
        charges: [{ id: d.vatCharge, label: "VAT", formula: `${ref(d.sectionBase)} * ${ref(d.vat)}` }],
        baseId: d.sectionBase,
        subtotal: { label: "Services subtotal", formula: null },
      },
    ],
    reservedRows: [
      { ...row(d.travel, "Travel", "1", "800"), origin: "reserved" },
      { ...row(d.courier, "Courier", "", "150"), origin: "reserved" },
    ],
    grandTotal: { id: d.total, label: "Total", formula: null },
  };
}

/** Publishes the next version of a template in the mock, creating the template on first use. */
export function publishTemplate(db: DataStore, officeId: string, templateId: string): void {
  const state = getInvoiceTemplateState(db, officeId);
  const at = "2026-03-01T10:00:00.000Z";
  let template = state.templates.find((t) => t.id === templateId);
  if (!template) {
    template = {
      id: templateId,
      kind: "general",
      name: templateId === SEED_TEMPLATE_IDS.service ? "Service invoice" : "Unpublished layout",
      code: templateId === SEED_TEMPLATE_IDS.service ? "SRV" : "NEW",
      description: "",
      status: "active",
      isDefault: false,
      documentType: "bill",
      currency: null,
      numberSeriesId: null,
      latestVersionNo: 0,
      lockVersion: 0,
      createdAt: at,
      updatedAt: at,
      document: serviceTemplateDocument(1),
      numbering: structuredClone(DEFAULT_INVOICE_NUMBERING),
      defaultPaymentTerms: "Payable within 15 days",
      defaultDueDays: 15,
    };
    state.templates.push(template);
    if (templateId === SEED_TEMPLATE_IDS.draftOnly) return;
  }
  const versionNo = template.latestVersionNo + 1;
  template.latestVersionNo = versionNo;
  state.versions.push({
    id: id(200 + versionNo),
    templateId,
    versionNo,
    note: null,
    publishedBy: null,
    publishedAt: at,
    document: serviceTemplateDocument(versionNo === 1 ? 1 : 2),
  });
}
