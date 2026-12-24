/**
 * Document rules of the invoice template mock, mirroring Qrew's
 * `modules/invoices/domain/{documents,number-overlap}.ts`.
 */
import {
  parseNumberFormat,
  type InvoiceDocument,
  type InvoiceNumbering,
  type InvoiceProblemLocation,
  type NumberFormatPart,
} from "@/contracts";
import { newUuidV7 } from "./office-state";

type Column = InvoiceDocument["columns"][number];

/** A new template: one empty section and the columns SL, Description, Quantity, Rate, Amount. */
export function blankInvoiceDocument(): InvoiceDocument {
  const column = (label: string, type: Column["type"], extra: Partial<Column> = {}): Column => ({
    id: newUuidV7(),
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
  const quantity = column("Quantity", "number");
  const rate = column("Rate", "number");
  const amount = column("Amount", "number", {
    role: "amount",
    formula: `{{$tok:${quantity.id}}} * {{$tok:${rate.id}}}`,
    totaled: true,
  });
  return {
    header: { cols: 1, rows: 1, cells: [] },
    constants: [],
    columns: [
      column("SL", "serial"),
      column("Description", "text", { role: "description" }),
      quantity,
      rate,
      amount,
    ],
    sections: [
      {
        id: newUuidV7(),
        title: "",
        rows: [],
        charges: [],
        baseId: newUuidV7(),
        subtotal: { label: "Subtotal", formula: null },
      },
    ],
    reservedRows: [],
    grandTotal: { id: newUuidV7(), label: "Total", formula: null },
  };
}

const TOKEN_REF = /\{\{\$tok:([A-Za-z0-9_-]+)\}\}/g;

/** The same document under new ids, with formulas and cells pointing at the copies. */
export function copyInvoiceDocument(document: InvoiceDocument): InvoiceDocument {
  const ids = new Map<string, string>();
  const fresh = (id: string) => {
    const next = newUuidV7();
    ids.set(id.toLowerCase(), next);
    return next;
  };
  // Every id is assigned before any formula is rewritten: a formula may point forward.
  const copy = structuredClone(document);
  const rows = [...copy.sections.flatMap((s) => s.rows), ...copy.reservedRows];
  for (const item of [...copy.header.cells, ...copy.constants, ...copy.columns, ...rows]) {
    item.id = fresh(item.id);
  }
  for (const section of copy.sections) {
    section.id = fresh(section.id);
    section.baseId = fresh(section.baseId);
    for (const charge of section.charges) charge.id = fresh(charge.id);
  }
  copy.grandTotal.id = fresh(copy.grandTotal.id);

  /** Ids that name nothing in the document, such as the exchange rate, stay. */
  const renamed = (id: string) => ids.get(id.toLowerCase()) ?? id;
  const rewrite = (formula: string) =>
    formula.replace(TOKEN_REF, (_match, id: string) => `{{$tok:${renamed(id)}}}`);
  const rewriteNullable = (formula: string | null) => (formula === null ? null : rewrite(formula));

  for (const column of copy.columns) column.formula = rewriteNullable(column.formula);
  for (const row of rows) {
    row.formula = rewriteNullable(row.formula);
    row.cells = Object.fromEntries(
      Object.entries(row.cells).map(([id, value]) => [renamed(id), value]),
    );
  }
  for (const section of copy.sections) {
    for (const charge of section.charges) charge.formula = rewrite(charge.formula);
    section.subtotal.formula = rewriteNullable(section.subtotal.formula);
  }
  copy.grandTotal.formula = rewriteNullable(copy.grandTotal.formula);
  return copy;
}

/** A dot path to the place a problem is in, using document ids. */
export function problemPath(location: InvoiceProblemLocation): string {
  const row = (sectionId: string | null, rowId: string) =>
    sectionId === null ? `reservedRows.${rowId}` : `sections.${sectionId}.rows.${rowId}`;
  switch (location.kind) {
    case "document":
      return "document";
    case "header":
      return `header.cells.${location.cellId}`;
    case "constant":
      return `constants.${location.constantId}`;
    case "column":
      return `columns.${location.columnId}`;
    case "row":
      return row(location.sectionId, location.rowId);
    case "cell":
      return `${row(location.sectionId, location.rowId)}.cells.${location.columnId}`;
    case "charge":
      return `sections.${location.sectionId}.charges.${location.chargeId}`;
    case "base":
      return `sections.${location.sectionId}.base`;
    case "subtotal":
      return `sections.${location.sectionId}.subtotal`;
    case "grandTotal":
      return "grandTotal";
  }
}

/** One character of a number: any of `chars`; a `repeats` one may occur again. */
interface Atom {
  readonly chars: string;
  readonly repeats: boolean;
}

const DIGITS = "0123456789";
const one = (chars: string): Atom => ({ chars, repeats: false });
const literal = (text: string): Atom[] => [...text.toLowerCase()].map(one);
const digits = (count: number): Atom[] => Array.from({ length: count }, () => one(DIGITS));

function partAtoms(part: NumberFormatPart, prefix: string): Atom[] {
  switch (part.kind) {
    case "literal":
      return literal(part.text);
    case "prefix":
      return literal(prefix);
    case "year":
      return digits(part.digits);
    case "month":
      return [one("01"), one(DIGITS)];
    case "monthName": {
      const letters = one("abcdefghijklmnopqrstuvwxyz");
      return [letters, letters, letters];
    }
    case "day":
      return [one("0123"), one(DIGITS)];
    case "seq":
      return [...digits(part.padding - 1), { chars: DIGITS, repeats: true }];
    case "fileNo":
      return [{ chars: DIGITS, repeats: true }];
  }
}

function atomsOf(format: string, prefix: string): Atom[] {
  const parsed = parseNumberFormat(format);
  return parsed.ok ? parsed.parts.flatMap((part) => partAtoms(part, prefix)) : [];
}

function steps(atoms: readonly Atom[], at: number): { next: number; chars: string }[] {
  const moves: { next: number; chars: string }[] = [];
  const last = atoms[at - 1];
  if (last?.repeats) moves.push({ next: at, chars: last.chars });
  const atom = atoms[at];
  if (atom) moves.push({ next: at + 1, chars: atom.chars });
  return moves;
}

/** Whether some text matches both: a walk over the pairs of positions. */
function overlap(a: readonly Atom[], b: readonly Atom[]): boolean {
  const seen = new Set<string>();
  const queue: [number, number][] = [[0, 0]];
  for (const [i, j] of queue) {
    if (i === a.length && j === b.length) return true;
    for (const left of steps(a, i)) {
      for (const right of steps(b, j)) {
        const key = `${left.next}:${right.next}`;
        if (!seen.has(key) && [...left.chars].some((c) => right.chars.includes(c))) {
          seen.add(key);
          queue.push([left.next, right.next]);
        }
      }
    }
  }
  return false;
}

/** Whether two templates could ever print the same number, per series. */
export function numberingsConflict(
  a: { code: string; numbering: InvoiceNumbering },
  b: { code: string; numbering: InvoiceNumbering },
): boolean {
  return (["draft", "issued"] as const).some((series) =>
    overlap(
      atomsOf(a.numbering[series].format, a.code),
      atomsOf(b.numbering[series].format, b.code),
    ),
  );
}
