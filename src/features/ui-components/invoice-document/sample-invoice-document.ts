import type { InvoiceDocument } from "@/lib/invoice-file-values";
import { uuidV7 } from "@/lib/uuid-v7";

function detId(n: number): string {
  return `01890000-0000-7000-8000-${String(n).padStart(12, "0")}`;
}

export function createSampleInvoiceDocument(): InvoiceDocument {
  const colSl = detId(10);
  const colDesc = detId(11);
  const colQty = detId(12);
  const colRate = detId(13);
  const colAmount = detId(14);
  const secId = detId(20);
  const baseId = detId(21);
  const constVat = detId(30);

  return {
    header: {
      cols: 2,
      rows: 2,
      cells: [
        {
          id: detId(1),
          row: 0,
          col: 0,
          rowspan: 1,
          colspan: 1,
          label: "Issued By",
          source: { kind: "text", text: "Qrew Logistics Ltd." },
        },
        {
          id: detId(2),
          row: 0,
          col: 1,
          rowspan: 1,
          colspan: 1,
          label: "Invoice No.",
          source: { kind: "invoice", field: "number" },
        },
        {
          id: detId(3),
          row: 1,
          col: 0,
          rowspan: 1,
          colspan: 1,
          label: "Client",
          source: { kind: "client", field: "name" },
        },
        {
          id: detId(4),
          row: 1,
          col: 1,
          rowspan: 1,
          colspan: 1,
          label: "Reference",
          source: { kind: "input", type: "text", defaultValue: "PO-2026-041" },
        },
      ],
    },
    constants: [
      { id: constVat, label: "Standard VAT Rate", value: "0.15" },
    ],
    columns: [
      {
        id: colSl,
        label: "SL",
        type: "serial",
        role: null,
        align: "center",
        width: 56,
        options: [],
        formula: null,
        totaled: false,
        decimals: null,
      },
      {
        id: colDesc,
        label: "Description",
        type: "text",
        role: "description",
        align: "left",
        width: 260,
        options: [],
        formula: null,
        totaled: false,
        decimals: null,
      },
      {
        id: colQty,
        label: "Qty",
        type: "number",
        role: null,
        align: "right",
        width: 96,
        options: [],
        formula: null,
        totaled: true,
        decimals: null,
      },
      {
        id: colRate,
        label: "Unit Price",
        type: "number",
        role: null,
        align: "right",
        width: 120,
        options: [],
        formula: null,
        totaled: false,
        decimals: null,
      },
      {
        id: colAmount,
        label: "Amount",
        type: "number",
        role: "amount",
        align: "right",
        width: 130,
        options: [],
        formula: `{{$tok:${colQty}}} * {{$tok:${colRate}}}`,
        totaled: true,
        decimals: null,
      },
    ],
    sections: [
      {
        id: secId,
        title: "Services",
        rows: [
          {
            id: detId(101),
            origin: "template",
            locked: false,
            cells: {
              [colDesc]: "Customs Clearance",
              [colQty]: "2",
              [colRate]: "250.00",
            },
            formula: null,
          },
          {
            id: detId(102),
            origin: "template",
            locked: false,
            cells: {
              [colDesc]: "Port Handling & Inspection",
              [colQty]: "3",
              [colRate]: "120.50",
            },
            formula: null,
          },
          {
            id: detId(103),
            origin: "template",
            locked: true,
            cells: {
              [colDesc]: "Documentation Fee (Fixed)",
              [colQty]: "1",
              [colRate]: "45.00",
            },
            formula: null,
          },
        ],
        charges: [
          {
            id: detId(201),
            label: "Service Fee (5%)",
            formula: `{{$tok:${baseId}}} * 0.05`,
          },
        ],
        baseId,
        subtotal: { label: "Services Subtotal", formula: null },
      },
    ],
    reservedRows: [
      {
        id: detId(301),
        origin: "reserved",
        locked: false,
        cells: {
          [colDesc]: "Express Courier Dispatch",
          [colQty]: "1",
          [colRate]: "65.00",
        },
        formula: null,
      },
      {
        id: detId(302),
        origin: "reserved",
        locked: true,
        cells: {
          [colDesc]: "Warehouse Storage (Per Day)",
          [colQty]: "5",
          [colRate]: "30.00",
        },
        formula: null,
      },
    ],
    grandTotal: {
      id: detId(900),
      label: "Grand Total",
      formula: null,
    },
  };
}

export function createStressTestDocument(rowCount: number = 300): InvoiceDocument {
  const base = createSampleInvoiceDocument();
  const colDesc = base.columns[1]!.id;
  const colQty = base.columns[2]!.id;
  const colRate = base.columns[3]!.id;

  const rows = Array.from({ length: rowCount }, (_, i) => ({
    id: uuidV7(),
    origin: "template" as const,
    locked: false,
    cells: {
      [colDesc]: `Line Item #${i + 1}`,
      [colQty]: String((i % 5) + 1),
      [colRate]: "25.00",
    },
    formula: null,
  }));

  return {
    ...base,
    sections: [
      {
        ...base.sections[0]!,
        rows,
      },
    ],
  };
}
