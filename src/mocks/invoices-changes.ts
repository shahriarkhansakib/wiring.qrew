import type { InvoiceDocument, InvoiceRow } from "@/contracts/qrew1/invoices";

/**
 * What a submitted invoice document changes, as Qrew#126 gates it: each kind of change needs its
 * own key; values need only `office.invoice.general.update`. The server also decides each row's
 * `origin` and `locked`: the client's claim is never trusted.
 */

export type InvoiceChangeKey =
  | "office.invoice.rows.reserved"
  | "office.invoice.rows.custom"
  | "office.invoice.rows.arrange"
  | "office.invoice.structure.formulas"
  | "office.invoice.structure.sections"
  | "office.invoice.structure.columns";

export interface InvoiceChanges {
  /** The keys the change needs on top of `general.update`. */
  keys: InvoiceChangeKey[];
  /** A locked row whose values were changed, if any. */
  lockedRowId: string | null;
  /** The submitted document with the server's `origin` and `locked` on every row. */
  document: InvoiceDocument;
}

const json = (value: unknown) => JSON.stringify(value);

/** Values in a removed column go with the column; only the ones in `columns` are compared. */
function sameCells(a: InvoiceRow["cells"], b: InvoiceRow["cells"], columns: ReadonlySet<string>): boolean {
  const ids = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((id) => columns.has(id));
  return ids.every((id) => (a[id] ?? "") === (b[id] ?? ""));
}

/** A new row counts as reserved when it matches a catalog row; blank catalog cells may be filled. */
function findCatalogRow(row: InvoiceRow, catalog: readonly InvoiceRow[]): InvoiceRow | undefined {
  return catalog.find(
    (entry) =>
      entry.formula === row.formula &&
      Object.entries(entry.cells).every(([id, value]) => value === "" || row.cells[id] === value),
  );
}

/** True when the ids both lists share come in a different order. */
function reordered(before: readonly string[], after: readonly string[]): boolean {
  const inAfter = new Set(after);
  const inBefore = new Set(before);
  return json(before.filter((id) => inAfter.has(id))) !== json(after.filter((id) => inBefore.has(id)));
}

export function classifyInvoiceChanges(
  stored: InvoiceDocument,
  submitted: InvoiceDocument,
): InvoiceChanges {
  const keys = new Set<InvoiceChangeKey>();
  let lockedRowId: string | null = null;

  const storedRows = new Map(
    stored.sections.flatMap((s) => s.rows.map((row) => [row.id, { row, sectionId: s.id }] as const)),
  );
  const keptIds = new Set<string>();
  const columnIds = new Set(submitted.columns.map((c) => c.id));
  const inColumns = (row: InvoiceRow): InvoiceRow => ({
    ...row,
    cells: Object.fromEntries(Object.entries(row.cells).filter(([id]) => columnIds.has(id))),
  });
  const catalogRows = stored.reservedRows.map(inColumns);

  const sections = submitted.sections.map((section) => ({
    ...section,
    rows: section.rows.map((row): InvoiceRow => {
      const previous = storedRows.get(row.id);
      if (!previous) {
        const catalog = row.origin === "reserved" ? findCatalogRow(row, catalogRows) : undefined;
        keys.add(catalog ? "office.invoice.rows.reserved" : "office.invoice.rows.custom");
        return { ...row, origin: catalog ? "reserved" : "custom", locked: catalog?.locked ?? false };
      }
      keptIds.add(row.id);
      const { origin, locked } = previous.row;
      if (previous.sectionId !== section.id) keys.add("office.invoice.rows.arrange");
      if (row.formula !== previous.row.formula) keys.add("office.invoice.structure.formulas");
      if (!sameCells(previous.row.cells, row.cells, columnIds)) {
        if (locked) lockedRowId = row.id;
        else if (origin === "custom") keys.add("office.invoice.rows.custom");
      }
      return { ...row, origin, locked };
    }),
  }));

  for (const [id, { row, sectionId }] of storedRows) {
    // Rows leaving with their whole section are covered by the section key.
    if (keptIds.has(id) || !submitted.sections.some((s) => s.id === sectionId)) continue;
    keys.add(row.origin === "reserved" ? "office.invoice.rows.reserved" : "office.invoice.rows.custom");
  }

  for (const section of submitted.sections) {
    const before = stored.sections.find((s) => s.id === section.id);
    if (!before) {
      keys.add("office.invoice.structure.sections");
      continue;
    }
    if (reordered(before.rows.map((r) => r.id), section.rows.map((r) => r.id))) {
      keys.add("office.invoice.rows.arrange");
    }
    const chargeShape = (s: typeof section) => s.charges.map((c) => ({ id: c.id, label: c.label }));
    if (
      before.title !== section.title ||
      before.subtotal.label !== section.subtotal.label ||
      json(chargeShape(before)) !== json(chargeShape(section))
    ) {
      keys.add("office.invoice.structure.sections");
    }
    if (
      before.subtotal.formula !== section.subtotal.formula ||
      section.charges.some((c) => {
        const old = before.charges.find((o) => o.id === c.id);
        return old !== undefined && old.formula !== c.formula;
      })
    ) {
      keys.add("office.invoice.structure.formulas");
    }
  }

  if (
    json(stored.sections.map((s) => s.id)) !== json(submitted.sections.map((s) => s.id)) ||
    json(stored.header) !== json(submitted.header) ||
    stored.grandTotal.label !== submitted.grandTotal.label
  ) {
    keys.add("office.invoice.structure.sections");
  }
  if (
    stored.grandTotal.formula !== submitted.grandTotal.formula ||
    json(stored.constants) !== json(submitted.constants)
  ) {
    keys.add("office.invoice.structure.formulas");
  }

  const columnShape = (doc: InvoiceDocument) => doc.columns.map((c) => ({ ...c, formula: null }));
  if (json(columnShape(stored)) !== json(columnShape(submitted))) {
    keys.add("office.invoice.structure.columns");
  }
  if (
    submitted.columns.some((c) => {
      const old = stored.columns.find((o) => o.id === c.id);
      return old !== undefined && old.formula !== c.formula;
    })
  ) {
    keys.add("office.invoice.structure.formulas");
  }

  // The reserved catalog belongs to the template; an invoice never changes it.
  return {
    keys: [...keys],
    lockedRowId,
    document: { ...submitted, sections, reservedRows: catalogRows },
  };
}
