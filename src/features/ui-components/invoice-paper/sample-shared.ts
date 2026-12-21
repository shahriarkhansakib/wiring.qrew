import type { InvoicePaperMeta } from "@/components/invoice-paper";
import type { ComputedInvoice } from "@/contracts/qrew1/invoices";
import { computeDocument, type InvoiceDocument, type Row } from "@/lib/formula";

export type InvoicePaperSampleId = "short" | "long" | "void" | "minimal";

export interface InvoicePaperSample {
  id: InvoicePaperSampleId;
  label: string;
  description: string;
  invoice: ComputedInvoice;
  meta: InvoicePaperMeta;
}

export function uid(n: number): string {
  return `01960000-0000-7000-8000-${String(n).padStart(12, "0")}`;
}

export const COL_SL = uid(10);
export const COL_DESC = uid(11);
export const COL_QTY = uid(12);
export const COL_RATE = uid(13);
export const COL_AMOUNT = uid(14);

export const CONST_VAT_RATE = uid(20);

export const HDR_REF = uid(30);
export const HDR_MODE = uid(31);
export const HDR_NOTES = uid(32);
export const HDR_PORT = uid(33);
export const HDR_CONTACT = uid(34);

export const SEC_1 = uid(40);
export const SEC_1_BASE = uid(41);
export const SEC_1_CHARGE_VAT = uid(42);
export const SEC_1_CHARGE_DISC = uid(43);

export const SEC_2 = uid(50);
export const SEC_2_BASE = uid(51);

export const GRAND_TOTAL_ID = uid(60);

export const STANDARD_COLUMNS: InvoiceDocument["columns"] = [
  {
    id: COL_SL,
    label: "Sl",
    type: "serial",
    role: null,
    align: "center",
    width: 6,
    options: [],
    formula: null,
    totaled: false,
    decimals: null,
  },
  {
    id: COL_DESC,
    label: "Description",
    type: "text",
    role: "description",
    align: "left",
    width: 44,
    options: [],
    formula: null,
    totaled: false,
    decimals: null,
  },
  {
    id: COL_QTY,
    label: "Qty",
    type: "number",
    role: null,
    align: "right",
    width: 12,
    options: [],
    formula: null,
    totaled: true,
    decimals: 0,
  },
  {
    id: COL_RATE,
    label: "Rate",
    type: "number",
    role: null,
    align: "right",
    width: 18,
    options: [],
    formula: null,
    totaled: false,
    decimals: 2,
  },
  {
    id: COL_AMOUNT,
    label: "Amount",
    type: "number",
    role: "amount",
    align: "right",
    width: 20,
    options: [],
    formula: `{{$tok:${COL_QTY}}} * {{$tok:${COL_RATE}}}`,
    totaled: true,
    decimals: null,
  },
];

export function computeFromDoc(
  doc: InvoiceDocument,
  opts: {
    currency: string;
    minorDigits: number;
    billedTo: string | null;
    issueDate: string | null;
    dueDate: string | null;
    paymentTerms: string | null;
    exchangeRate?: string | null;
    headerValues?: Record<string, string>;
    invoiceFields?: {
      number?: string;
      issue_date?: string;
      due_date?: string;
      payment_terms?: string;
      exchange_rate?: string;
    };
  }
): ComputedInvoice {
  const result = computeDocument(doc, {
    minorDigits: opts.minorDigits,
    headerValues: opts.headerValues,
    invoiceFields: opts.invoiceFields,
  });

  if (!result.ok) {
    throw new Error(`Sample fixture computation failed: ${result.error.message}`);
  }

  return {
    currency: opts.currency,
    billedTo: opts.billedTo,
    issueDate: opts.issueDate,
    dueDate: opts.dueDate,
    paymentTerms: opts.paymentTerms,
    exchangeRate: opts.exchangeRate ?? null,
    ...result.value,
  };
}

export function buildLongSample(): InvoicePaperSample {
  const rowsA: Row[] = [];
  const rowsB: Row[] = [];

  for (let i = 1; i <= 100; i += 1) {
    const row: Row = {
      id: uid(1000 + i),
      origin: "template",
      locked: false,
      formula: null,
      cells: {
        [COL_SL]: String(i),
        [COL_DESC]:
          i % 10 === 0
            ? `Container Handling & Port Wharfage Batch #${i} (বন্দর চার্জ)`
            : `Line Item #${i} — Standard Cargo Processing & Tally`,
        [COL_QTY]: String((i % 5) + 1),
        [COL_RATE]: String(450 + (i % 7) * 50),
      },
    };
    if (i <= 50) {
      rowsA.push(row);
    } else {
      rowsB.push(row);
    }
  }

  const doc: InvoiceDocument = {
    header: {
      cols: 3,
      rows: 1,
      cells: [
        { id: HDR_REF, row: 0, col: 0, rowspan: 1, colspan: 1, label: "Manifest", source: { kind: "text", text: "MNF-2026-100R" } },
        { id: HDR_MODE, row: 0, col: 1, rowspan: 1, colspan: 1, label: "Vessel", source: { kind: "text", text: "MV Padma Express" } },
        { id: HDR_CONTACT, row: 0, col: 2, rowspan: 1, colspan: 1, label: "Port", source: { kind: "text", text: "Chattogram Sea Port" } },
      ],
    },
    constants: [{ id: CONST_VAT_RATE, label: "VAT 15%", value: "0.15" }],
    columns: STANDARD_COLUMNS,
    sections: [
      {
        id: SEC_1,
        title: "Part I — Import Clearance (Items 1–50)",
        baseId: SEC_1_BASE,
        rows: rowsA,
        charges: [{ id: SEC_1_CHARGE_VAT, label: "VAT (15%)", formula: `{{$tok:${SEC_1_BASE}}} * {{$tok:${CONST_VAT_RATE}}}` }],
        subtotal: { label: "Part I Subtotal", formula: null },
      },
      {
        id: SEC_2,
        title: "Part II — Inland Haulage (Items 51–100)",
        baseId: SEC_2_BASE,
        rows: rowsB,
        charges: [],
        subtotal: { label: "Part II Subtotal", formula: null },
      },
    ],
    reservedRows: [],
    grandTotal: { id: GRAND_TOTAL_ID, label: "Grand Total", formula: null },
  };

  return {
    id: "long",
    label: "Long (100 rows)",
    description: "100 rows across 2 sections for multi-page A4 print & repeated heading check",
    invoice: computeFromDoc(doc, {
      currency: "BDT",
      minorDigits: 2,
      billedTo: "Padma Logistics & Shipping Co.",
      issueDate: "2026-04-09",
      dueDate: "2026-05-09",
      paymentTerms: "Net 30 days. Repeated table headings should appear on every printed page.",
    }),
    meta: {
      officeName: "Chittagong Trade Hub",
      templateName: "Bulk Manifest Billing (100 Rows)",
      invoiceNumber: "DRF-2026-0100",
      issueDate: "2026-04-09",
      dueDate: "2026-05-09",
      paymentTerms: "Net 30 days. Repeated table headings should appear on every printed page.",
      status: "draft",
      revision: 0,
    },
  };
}
