import type {
  InvoiceDifference,
  InvoiceDocument,
  InvoiceRow,
} from "@/contracts/qrew1/invoices";

/**
 * Moves a draft to a newer template version (Qrew#126): typed values carry over by row and column
 * id, one-off and inserted reserved rows are kept, and every value that would be lost is listed.
 */

type Target = InvoiceDifference["target"];

interface Item {
  id: string;
  label: string;
  value: string | null;
}

function difference(
  kind: InvoiceDifference["kind"],
  target: Target,
  id: string | null,
  label: string,
  before: string | null,
  after: string | null,
): InvoiceDifference {
  return { kind, target, id, label, before, after };
}

function compare(target: Target, before: Item[], after: Item[]): InvoiceDifference[] {
  const out: InvoiceDifference[] = [];
  for (const item of before) {
    const next = after.find((a) => a.id === item.id);
    if (!next) out.push(difference("removed", target, item.id, item.label, item.value, null));
    else if (next.value !== item.value || next.label !== item.label) {
      out.push(difference("changed", target, item.id, next.label, item.value, next.value));
    }
  }
  for (const item of after) {
    if (!before.some((b) => b.id === item.id)) {
      out.push(difference("added", target, item.id, item.label, null, item.value));
    }
  }
  return out;
}

function rowLabel(doc: InvoiceDocument, row: InvoiceRow): string {
  const column = doc.columns.find((c) => c.role === "description");
  return (column && row.cells[column.id]) || "Row";
}

function filledValues(doc: InvoiceDocument, row: InvoiceRow): string | null {
  const parts = doc.columns.flatMap((c) =>
    row.cells[c.id] ? [`${c.label}: ${row.cells[c.id]}`] : [],
  );
  return parts.length > 0 ? parts.join(", ") : null;
}

export function upgradeInvoiceDocument(
  current: InvoiceDocument,
  next: InvoiceDocument,
): { document: InvoiceDocument; differences: InvoiceDifference[] } {
  const columnIds = new Set(next.columns.map((c) => c.id));
  const currentRows = new Map(
    current.sections.flatMap((s) => s.rows.map((r) => [r.id, r] as const)),
  );
  const keepColumns = (cells: InvoiceRow["cells"]) =>
    Object.fromEntries(Object.entries(cells).filter(([id]) => columnIds.has(id)));

  const sections = next.sections.map((section) => ({
    ...section,
    rows: section.rows.map((row) => {
      const old = currentRows.get(row.id);
      if (!old || row.locked) return row;
      return { ...row, cells: { ...row.cells, ...keepColumns(old.cells) } };
    }),
  }));
  for (const section of current.sections) {
    const added = section.rows
      .filter((r) => r.origin !== "template")
      .map((r) => ({ ...r, cells: keepColumns(r.cells) }));
    if (added.length === 0) continue;
    const target = sections.find((s) => s.id === section.id) ?? sections[sections.length - 1];
    if (target) target.rows = [...target.rows, ...added];
  }
  const document: InvoiceDocument = { ...next, sections };

  const differences: InvoiceDifference[] = [];
  const keptRowIds = new Set(sections.flatMap((s) => s.rows.map((r) => r.id)));
  for (const row of currentRows.values()) {
    if (!keptRowIds.has(row.id)) {
      differences.push(
        difference("removed", "row", row.id, rowLabel(current, row), filledValues(current, row), null),
      );
    }
  }
  for (const section of next.sections) {
    for (const row of section.rows) {
      if (!currentRows.has(row.id)) {
        differences.push(
          difference("added", "row", row.id, rowLabel(next, row), null, filledValues(next, row)),
        );
      }
    }
  }
  // A dropped column takes every value typed into it.
  for (const column of current.columns.filter((c) => !columnIds.has(c.id))) {
    const lost = [...currentRows.values()].flatMap((r) =>
      r.cells[column.id] ? [`${rowLabel(current, r)}: ${r.cells[column.id]}`] : [],
    );
    differences.push(
      difference("removed", "column", column.id, column.label, lost.join(", ") || null, null),
    );
  }
  for (const column of next.columns) {
    const old = current.columns.find((c) => c.id === column.id);
    if (!old) {
      differences.push(difference("added", "column", column.id, column.label, null, null));
    } else if (JSON.stringify(old) !== JSON.stringify(column)) {
      differences.push(difference("changed", "column", column.id, column.label, old.label, column.label));
    }
  }

  const sectionItems = (doc: InvoiceDocument): Item[] =>
    doc.sections.map((s) => ({ id: s.id, label: s.title, value: s.title }));
  const chargeItems = (doc: InvoiceDocument): Item[] =>
    doc.sections.flatMap((s) =>
      s.charges.map((c) => ({ id: c.id, label: c.label, value: c.formula })),
    );
  const constantItems = (doc: InvoiceDocument): Item[] =>
    doc.constants.map((c) => ({ id: c.id, label: c.label, value: c.value }));
  const headerItems = (doc: InvoiceDocument): Item[] =>
    doc.header.cells.map((c) => ({
      id: c.id,
      label: c.label,
      // Repointing a client or file cell at another field is a change too.
      value: "field" in c.source ? `${c.source.kind}: ${c.source.field}` : c.source.kind,
    }));
  const totalItems = (doc: InvoiceDocument): Item[] => [
    { id: doc.grandTotal.id, label: doc.grandTotal.label, value: doc.grandTotal.formula },
  ];
  differences.push(
    ...compare("section", sectionItems(current), sectionItems(next)),
    ...compare("charge", chargeItems(current), chargeItems(next)),
    ...compare("constant", constantItems(current), constantItems(next)),
    ...compare("header", headerItems(current), headerItems(next)),
    ...compare("total", totalItems(current), totalItems(next)),
  );

  return { document, differences };
}
