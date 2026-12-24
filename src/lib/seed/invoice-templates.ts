import type { InvoiceDocument, Row, Section } from "@/lib/formula";
import { SEED_IDS } from "../seed-ids";

/** A seed template of the mock's invoice template API. The mock publishes each as version 1. */
export interface InvoiceTemplateSeed {
  id: string;
  officeId: string;
  name: string;
  code: string;
  description: string;
  isDefault: boolean;
  createdAt: string;
  document: InvoiceDocument;
}

type RowSeed = [key: string, description: string, amount: string];
interface SectionSeed {
  key: string;
  title: string;
  rows: RowSeed[];
  charges?: [key: string, label: string, rate: string][];
}

const token = (id: string) => `{{$tok:${id}}}`;

/** Stable UUIDv7 ids: the same key of the same template always gets the same one. */
function idsOf(template: number) {
  const seen = new Map<string, string>();
  return (key: string): string => {
    let id = seen.get(key);
    if (!id) {
      const serial = String(seen.size + 1).padStart(12, "0");
      id = `01960000-0000-7${String(template).padStart(3, "0")}-8000-${serial}`;
      seen.set(key, id);
    }
    return id;
  };
}

function documentOf(
  template: number,
  header: [label: string, value: string][],
  constants: [id: string, label: string, value: string][],
  sections: SectionSeed[],
  reserved: RowSeed[] = [],
): InvoiceDocument {
  const id = idsOf(template);
  const description = id("column:description");
  const amountColumn = id("column:amount");
  const column = {
    width: null,
    options: [],
    formula: null,
    totaled: false,
    decimals: null,
  } satisfies Partial<InvoiceDocument["columns"][number]>;

  const row = (section: string, [key, text, amount]: RowSeed): Row => ({
    id: id(`row:${section}:${key}`),
    origin: "template",
    locked: false,
    cells: { [description]: text, [amountColumn]: amount },
    formula: null,
  });

  const section = ({ key, title, rows, charges = [] }: SectionSeed): Section => ({
    id: id(`section:${key}`),
    baseId: id(`base:${key}`),
    title,
    rows: rows.map((seed) => row(key, seed)),
    charges: charges.map(([chargeKey, label, rate]) => ({
      id: id(`charge:${chargeKey}`),
      label,
      formula: `${token(id(`base:${key}`))} * ${token(id(`constant:${rate}`))}`,
    })),
    subtotal: { label: "Section Total", formula: null },
  });

  return {
    header: {
      cols: 2,
      rows: Math.max(1, Math.ceil(header.length / 2)),
      cells: header.map(([label, value], index) => ({
        id: id(`header:${index}`),
        row: Math.floor(index / 2),
        col: index % 2,
        rowspan: 1,
        colspan: 1,
        label,
        source:
          label === "Client"
            ? { kind: "client", field: "name" }
            : { kind: "input", type: "text", defaultValue: value },
      })),
    },
    constants: constants.map(([key, label, value]) => ({ id: id(`constant:${key}`), label, value })),
    columns: [
      { ...column, id: id("column:serial"), label: "SL", type: "serial", role: null, align: "left" },
      {
        ...column,
        id: description,
        label: "Description",
        type: "text",
        role: "description",
        align: "left",
      },
      {
        ...column,
        id: amountColumn,
        label: "Amount",
        type: "number",
        role: "amount",
        align: "right",
        totaled: true,
      },
    ],
    sections: sections.map(section),
    grandTotal: { id: id("total"), label: "TOTAL", formula: null },
    reservedRows: reserved.map((seed) => ({ ...row("reserved", seed), origin: "reserved" })),
  };
}

const VAT: [string, string, string] = ["vat_rate", "VAT rate", "0.15"];
const SOURCE_TAX: [string, string, string] = ["source_tax_rate", "Source tax rate", "0.08"];

export const INVOICE_TEMPLATES_SEED: InvoiceTemplateSeed[] = [
  {
    id: "c83a9a64-0a8d-73db-85d9-aff0cc6fca11",
    officeId: SEED_IDS.office.chittagong,
    name: "PDA",
    code: "PDA",
    description: "Proforma Disbursement Account for Chittagong Port calls",
    isDefault: true,
    createdAt: "2026-10-10T00:00:00.000Z",
    document: documentOf(1,
      [
        ["Name Of Vessel", "MV Banglar Samriddhi"],
        ["Client", ""],
        ["Port", "Chittagong Port"],
        ["Terminal", "NCT Berth 4"],
        ["Arrival", "2026-11-20"],
        ["Departure", "2026-11-25"],
        ["GRT", "3500"],
        ["NRT", "1800"],
      ],
      [VAT, SOURCE_TAX],
      [
        {
          key: "port",
          title: "AS PER PORT TARIFF",
          rows: [
            ["port_dues", "PORT DUES", "1085"],
            ["pilot", "PILOT-1 UNIT MANDATORY PAY", "1230"],
            ["tug", "PORT TUG HIRE 1 UNIT MANDATORY PAY", "800"],
          ],
          charges: [["port_vat", "Vat", "vat_rate"]],
        },
        {
          key: "tariff",
          title: "AS PER TARIFF",
          rows: [
            ["levy", "Levy Fund", "16.53"],
            ["light", "Light Dues", "185.95"],
            ["ward", "IN /OUT WARD AND MMD NOC CHARGE", "30.17"],
            ["waiver", "Waiver Clearance", "20.66"],
          ],
        },
        {
          key: "private",
          title: "PRIVATE SERVICE",
          rows: [
            ["private_pilot", "PRIVATE PILOT IN/OUT WARD", "0"],
            ["private_tug", "TUG BOAT 2 UNITS 2200-2400 HP BERTHING & UNBERTHING", "0"],
            ["agency", "Agency Fee", "500"],
          ],
          charges: [
            ["private_tax", "Source Tax", "source_tax_rate"],
            ["private_vat", "Vat", "vat_rate"],
          ],
        },
      ],
      [
        ["night", "Night navigation charge", ""],
        ["water", "Fresh water supply", "120"],
        ["garbage", "Garbage collection", "45"],
      ],
    ),
  },
  {
    id: "95b48295-1588-77fc-9485-58963f0ef16e",
    officeId: SEED_IDS.office.chittagong,
    name: "FDA",
    code: "FDA",
    description: "Final Disbursement Account for completed vessel clearance",
    isDefault: false,
    createdAt: "2026-09-15T00:00:00.000Z",
    document: documentOf(2,
      [
        ["Name Of Vessel", "MV Banglar Agradoot"],
        ["Client", ""],
        ["Port", "Chittagong Port"],
        ["Voyage No", "V-2026-07"],
      ],
      [],
      [
        {
          key: "port",
          title: "AS PER PORT TARIFF",
          rows: [
            ["port_dues", "PORT DUES", "1302"],
            ["pilot", "PILOT-1 UNIT MANDATORY PAY", "1230"],
          ],
        },
      ],
    ),
  },
  {
    id: "13911ac7-e9bd-7560-a41f-e0c509a0ec6a",
    officeId: SEED_IDS.office.chittagong,
    name: "Expense billing",
    code: "EXP",
    description: "Standard operational field expense billing",
    isDefault: false,
    createdAt: "2026-09-20T00:00:00.000Z",
    document: documentOf(3,
      [
        ["Client", ""],
        ["Terminal", "Fleet Anchorage B"],
      ],
      [],
      [
        {
          key: "operations",
          title: "OPERATIONAL EXPENSES",
          rows: [
            ["fuel", "Tugboat Marine Diesel Bunkering", "2400"],
            ["crew", "Deck Crew Shift Allowance", "650"],
          ],
        },
      ],
    ),
  },
  {
    id: "31464009-c301-70e6-8f83-95e257b181d3",
    officeId: SEED_IDS.office.chittagong,
    name: "Freight retainer",
    code: "RET",
    description: "Standard container freight retainer billing",
    isDefault: false,
    createdAt: "2026-10-01T00:00:00.000Z",
    document: documentOf(4,
      [
        ["Client", ""],
        ["Terminal", "CCT Berth 2"],
      ],
      [],
      [
        {
          key: "retainer",
          title: "AS PER TARIFF",
          rows: [["retainer", "Quarterly Terminal Access Retainer", "5000"]],
        },
      ],
    ),
  },
];
