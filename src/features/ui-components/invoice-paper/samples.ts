import type { InvoiceDocument } from "@/lib/formula";
import {
  buildLongSample,
  COL_DESC,
  COL_QTY,
  COL_RATE,
  COL_SL,
  computeFromDoc,
  CONST_VAT_RATE,
  GRAND_TOTAL_ID,
  HDR_CONTACT,
  HDR_MODE,
  HDR_NOTES,
  HDR_PORT,
  HDR_REF,
  type InvoicePaperSample,
  type InvoicePaperSampleId,
  SEC_1,
  SEC_1_BASE,
  SEC_1_CHARGE_DISC,
  SEC_1_CHARGE_VAT,
  SEC_2,
  SEC_2_BASE,
  STANDARD_COLUMNS,
  uid,
} from "./sample-shared";

export type { InvoicePaperSample, InvoicePaperSampleId };

function buildShortSample(): InvoicePaperSample {
  const doc: InvoiceDocument = {
    header: {
      cols: 5,
      rows: 2,
      cells: [
        {
          id: HDR_REF,
          row: 0,
          col: 0,
          rowspan: 1,
          colspan: 2,
          label: "Consignment Ref",
          source: { kind: "text", text: "AWB-2026-88412" },
        },
        {
          id: HDR_MODE,
          row: 0,
          col: 2,
          rowspan: 1,
          colspan: 1,
          label: "Mode",
          source: { kind: "text", text: "Air Freight" },
        },
        {
          id: HDR_NOTES,
          row: 0,
          col: 3,
          rowspan: 2,
          colspan: 2,
          label: "Delivery Address",
          source: {
            kind: "text",
            text: "House 14, Road 7, Dhanmondi, Dhaka 1205 — বাংলাদেশ",
          },
        },
        {
          id: HDR_PORT,
          row: 1,
          col: 0,
          rowspan: 1,
          colspan: 2,
          label: "Port of Discharge",
          source: { kind: "text", text: "Hazrat Shahjalal Int'l (DAC)" },
        },
        {
          id: HDR_CONTACT,
          row: 1,
          col: 2,
          rowspan: 1,
          colspan: 1,
          label: "Contact",
          source: { kind: "text", text: "+880 1711-000111" },
        },
      ],
    },
    constants: [{ id: CONST_VAT_RATE, label: "VAT 15%", value: "0.15" }],
    columns: STANDARD_COLUMNS,
    sections: [
      {
        id: SEC_1,
        title: "Customs & Freight Clearance (কাস্টমস ও ফ্রেইট)",
        baseId: SEC_1_BASE,
        rows: [
          {
            id: uid(101),
            origin: "template",
            locked: false,
            formula: null,
            cells: {
              [COL_SL]: "1",
              [COL_DESC]: "Air Freight Charge — Dhaka Express (ঢাকা এক্সপ্রেস)",
              [COL_QTY]: "4",
              [COL_RATE]: "2500",
            },
          },
          {
            id: uid(102),
            origin: "template",
            locked: false,
            formula: null,
            cells: {
              [COL_SL]: "2",
              [COL_DESC]: "Customs Documentation & Examination Fee",
              [COL_QTY]: "2",
              [COL_RATE]: "1250",
            },
          },
        ],
        charges: [
          {
            id: SEC_1_CHARGE_VAT,
            label: "VAT (15%)",
            formula: `{{$tok:${SEC_1_BASE}}} * {{$tok:${CONST_VAT_RATE}}}`,
          },
          {
            id: SEC_1_CHARGE_DISC,
            label: "Contract Discount",
            formula: "-500",
          },
        ],
        subtotal: { label: "Section A Subtotal", formula: null },
      },
      {
        id: SEC_2,
        title: "Local Delivery & Handling",
        baseId: SEC_2_BASE,
        rows: [
          {
            id: uid(103),
            origin: "custom",
            locked: false,
            formula: null,
            cells: {
              [COL_SL]: "3",
              [COL_DESC]: "Last-mile Van Delivery (Dhanmondi)",
              [COL_QTY]: "1",
              [COL_RATE]: "1800",
            },
          },
        ],
        charges: [],
        subtotal: { label: "Section B Subtotal", formula: null },
      },
    ],
    reservedRows: [],
    grandTotal: { id: GRAND_TOTAL_ID, label: "Grand Total", formula: null },
  };

  return {
    id: "short",
    label: "Short (Issued)",
    description: "5-col spanned header, Bangla text, charges, subtotals, column totals, Revision 2",
    invoice: computeFromDoc(doc, {
      currency: "BDT",
      minorDigits: 2,
      billedTo: "Bengal Knitwear Ltd. (বেঙ্গল নিটওয়্যার)",
      issueDate: "2026-04-09",
      dueDate: "2026-04-23",
      paymentTerms: "Net 14 days via bank transfer or BEFTN to Chittagong Trade Hub.",
    }),
    meta: {
      officeName: "Chittagong Trade Hub",
      templateName: "Standard Freight & Clearance Invoice",
      invoiceNumber: "INV-2026-0042",
      issueDate: "2026-04-09",
      dueDate: "2026-04-23",
      paymentTerms: "Net 14 days via bank transfer or BEFTN to Chittagong Trade Hub.",
      status: "issued",
      revision: 2,
    },
  };
}

function buildVoidSample(): InvoicePaperSample {
  const doc: InvoiceDocument = {
    header: {
      cols: 2,
      rows: 1,
      cells: [
        { id: HDR_REF, row: 0, col: 0, rowspan: 1, colspan: 1, label: "Order Ref", source: { kind: "text", text: "ORD-2026-0091" } },
        { id: HDR_MODE, row: 0, col: 1, rowspan: 1, colspan: 1, label: "Currency", source: { kind: "text", text: "USD" } },
      ],
    },
    constants: [],
    columns: STANDARD_COLUMNS,
    sections: [
      {
        id: SEC_1,
        title: "Consulting Services",
        baseId: SEC_1_BASE,
        rows: [
          {
            id: uid(201),
            origin: "template",
            locked: true,
            formula: null,
            cells: { [COL_SL]: "1", [COL_DESC]: "Supply Chain Audit & Customs Advisory", [COL_QTY]: "10", [COL_RATE]: "125" },
          },
        ],
        charges: [],
        subtotal: { label: "Subtotal", formula: null },
      },
    ],
    reservedRows: [],
    grandTotal: { id: GRAND_TOTAL_ID, label: "Grand Total", formula: null },
  };

  return {
    id: "void",
    label: "Void",
    description: "Voided invoice with VOID mark, Revision 1, and void reason banner",
    invoice: computeFromDoc(doc, {
      currency: "USD",
      minorDigits: 2,
      billedTo: "Apex Sourcing International",
      issueDate: "2026-04-02",
      dueDate: "2026-04-16",
      paymentTerms: "Due on receipt.",
    }),
    meta: {
      officeName: "Dhaka Corporate Desk",
      templateName: "Advisory Services Invoice",
      invoiceNumber: "INV-2026-0019",
      issueDate: "2026-04-02",
      dueDate: "2026-04-16",
      paymentTerms: "Due on receipt.",
      status: "void",
      revision: 1,
      voidReason: "Superseded by revised PO #PO-4490 with updated billing entity.",
    },
  };
}

function buildMinimalSample(): InvoicePaperSample {
  const doc: InvoiceDocument = {
    header: { cols: 1, rows: 1, cells: [] },
    constants: [],
    columns: STANDARD_COLUMNS,
    sections: [
      { id: SEC_1, title: "Empty Section", baseId: SEC_1_BASE, rows: [], charges: [], subtotal: { label: "Subtotal", formula: null } },
    ],
    reservedRows: [],
    grandTotal: { id: GRAND_TOTAL_ID, label: "Grand Total", formula: null },
  };

  return {
    id: "minimal",
    label: "Minimal (Missing optional)",
    description: "Missing due date, client, payment terms, invoice number, and empty section",
    invoice: computeFromDoc(doc, {
      currency: "BDT",
      minorDigits: 2,
      billedTo: null,
      issueDate: null,
      dueDate: null,
      paymentTerms: null,
    }),
    meta: {
      officeName: "Sylhet Branch",
      templateName: "Quick Receipt",
      invoiceNumber: null,
      issueDate: null,
      dueDate: null,
      paymentTerms: null,
      status: "draft",
      revision: 0,
      voidReason: null,
    },
  };
}

export const INVOICE_PAPER_SAMPLES: InvoicePaperSample[] = [
  buildShortSample(),
  buildLongSample(),
  buildVoidSample(),
  buildMinimalSample(),
];
