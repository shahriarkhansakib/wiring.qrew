/**
 * What a `file` document reads from its file: header cells and `EXP_<TOKEN>` expense totals.
 * The pure part of Qrew's `invoices/domain/file-values.ts` (Qrew#166), shared by the mock backend
 * and the editors. The engine knows no `file` source, so such a cell reaches it as an `input` one.
 */
import { DecimalStringSchema, type InvoiceProblem } from "@/contracts/qrew1/invoices";
import {
  dependencies,
  EXPENSE_TOKEN_PREFIX,
  type HeaderCell as EngineHeaderCell,
  type HeaderSource as EngineHeaderSource,
  type InvoiceDocument as EngineDocument,
} from "@/lib/formula";
import { currencyExponent } from "@/lib/money";

export type HeaderSource = EngineHeaderSource | { kind: "file"; field: string };
export type HeaderCell = Omit<EngineHeaderCell, "source"> & { source: HeaderSource };
/** The engine's document, plus the `file` header source. */
export type InvoiceDocument = Omit<EngineDocument, "header"> & {
  header: Omit<EngineDocument["header"], "cells"> & { cells: HeaderCell[] };
};

export const BUILT_IN_FILE_FIELDS = [
  { key: "number", label: "Number" },
  { key: "title", label: "Title" },
  { key: "stage", label: "Stage" },
  { key: "client_name", label: "Client" },
] as const;

export type BuiltInFileField = (typeof BUILT_IN_FILE_FIELDS)[number]["key"];

export function isBuiltInFileField(field: string): field is BuiltInFileField {
  return BUILT_IN_FILE_FIELDS.some((f) => f.key === field);
}

/** The live values of the invoice's file. */
export interface InvoiceFileValues {
  readonly number: string;
  readonly title: string;
  readonly stage: string;
  readonly clientName: string | null;
  readonly fields: Readonly<Record<string, unknown>>;
  /** `EXP_<TOKEN>` to a decimal string, for every expense category of the office. */
  readonly expenses: Readonly<Record<string, string>>;
}

export function fileFieldText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return Array.isArray(value) ? value.map(fileFieldText).join(", ") : String(value);
}

export function isNumericValue(value: string): boolean {
  return DecimalStringSchema.safeParse(value.trim()).success;
}

/** The token ids the formulas name. Reserved rows are not computed, so they are optional. */
export function referencedTokens(
  document: InvoiceDocument,
  { reserved = false }: { readonly reserved?: boolean } = {},
): Set<string> {
  const rows = [
    ...document.sections.flatMap((s) => s.rows),
    ...(reserved ? document.reservedRows : []),
  ];
  const formulas = [
    ...document.columns.map((c) => c.formula),
    ...rows.map((r) => r.formula),
    ...document.sections.flatMap((s) => [...s.charges.map((c) => c.formula), s.subtotal.formula]),
    document.grandTotal.formula,
  ];
  const tokens = new Set<string>();
  for (const formula of formulas) {
    if (formula === null) continue;
    const found = dependencies(formula);
    if (found.ok) for (const id of found.value) tokens.add(id);
  }
  return tokens;
}

export function expenseTokens(tokens: ReadonlySet<string>): string[] {
  return [...tokens].filter((token) => token.startsWith(EXPENSE_TOKEN_PREFIX));
}

export function fileCellFields(document: InvoiceDocument): string[] {
  return document.header.cells.flatMap((cell) =>
    cell.source.kind === "file" ? [cell.source.field] : [],
  );
}

/** A file header cell or an `EXP_` token: only a `file` document may hold either. */
export function usesFileValues(document: InvoiceDocument): boolean {
  return (
    fileCellFields(document).length > 0 ||
    expenseTokens(referencedTokens(document, { reserved: true })).length > 0
  );
}

/** A `file` cell becomes an `input` cell: numeric when `isNumber` says so, so a formula can read it. */
export function toEngineDocument(
  document: InvoiceDocument,
  isNumber: (cellId: string, field: string) => boolean,
): EngineDocument {
  return {
    ...document,
    header: {
      ...document.header,
      cells: document.header.cells.map((cell): EngineHeaderCell => {
        const { source } = cell;
        if (source.kind !== "file") return { ...cell, source };
        const type = isNumber(cell.id, source.field) ? "number" : "text";
        return { ...cell, source: { kind: "input", type, defaultValue: "" } };
      }),
    },
  };
}

/**
 * The engine document for the values at hand. With no value for a file cell, as in the template
 * builder, every custom field may turn out to be a number.
 */
export function engineDocumentFor(
  document: InvoiceDocument,
  headerValues: Readonly<Record<string, string>> = {},
): EngineDocument {
  return toEngineDocument(document, (cellId, field) =>
    Object.hasOwn(headerValues, cellId)
      ? isNumericValue(headerValues[cellId]!)
      : !isBuiltInFileField(field),
  );
}

export interface FilledFileCells {
  readonly problems: InvoiceProblem[];
  /** A formula reads a cell with no number in it, so nothing can be computed. */
  readonly blocked: boolean;
}

/**
 * Puts the value of every `file` cell into `headerValues`; `printed` values win over the file.
 * A missing custom field is a problem on its cell; it stops the computation only when a formula
 * reads the cell, as a non-number does.
 */
export function fillFileCells(
  document: InvoiceDocument,
  headerValues: Record<string, string>,
  file: InvoiceFileValues | null,
  printed: Readonly<Record<string, string>> = {},
): FilledFileCells {
  const read = referencedTokens(document);
  const problems: InvoiceProblem[] = [];
  let blocked = false;
  for (const cell of document.header.cells) {
    if (cell.source.kind !== "file") continue;
    const { field } = cell.source;
    const builtIn = isBuiltInFileField(field);
    const kept = Object.hasOwn(printed, cell.id) ? printed[cell.id] : undefined;
    let value = kept ?? "";
    let missing = false;
    if (kept === undefined && file) {
      if (builtIn) value = fileFieldText(field === "client_name" ? file.clientName : file[field]);
      else if (Object.hasOwn(file.fields, field)) value = fileFieldText(file.fields[field]);
      missing = !builtIn && value.trim() === "";
    }
    headerValues[cell.id] = value;

    const used = read.has(cell.id);
    if (missing) {
      problems.push({
        code: "FILE_VALUE_MISSING",
        message: `The file has no value for '${field}'`,
        location: { kind: "header", cellId: cell.id },
      });
      blocked ||= used;
    } else if (used && !builtIn && !isNumericValue(value)) {
      problems.push({
        code: "FILE_VALUE_NOT_NUMERIC",
        message: `The file value of '${field}' is not a number`,
        location: { kind: "header", cellId: cell.id },
      });
      blocked = true;
    }
  }
  return { problems, blocked };
}

/** An integer of minor units as a decimal string, with no floating point on the way. */
export function minorToDecimal(minor: number, currency: string): string {
  const places = currencyExponent(currency);
  const digits = String(Math.abs(minor)).padStart(places + 1, "0");
  const whole = digits.slice(0, digits.length - places);
  const fraction = places === 0 ? "" : `.${digits.slice(-places)}`;
  return `${minor < 0 ? "-" : ""}${whole}${fraction}`;
}
