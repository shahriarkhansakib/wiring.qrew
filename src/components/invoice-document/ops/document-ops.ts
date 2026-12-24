import {
  MAX_INVOICE_ROWS,
  MAX_INVOICE_SECTIONS,
} from "@/contracts/qrew1/invoices";
import type { Charge, Row, Section, TokenId } from "@/lib/formula";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import { uuidV7 } from "@/lib/uuid-v7";

export {
  addColumn,
  addConstant,
  deleteColumn,
  deleteConstant,
  reorderColumn,
  setAmountColumn,
  updateColumn,
  updateConstant,
  updateGrandTotal,
} from "./column-ops";

export function totalRowCount(doc: InvoiceDocument): number {
  let count = doc.reservedRows.length;
  for (const sec of doc.sections) count += sec.rows.length;
  return count;
}

export function addSection(
  doc: InvoiceDocument,
  title: string,
  insertAt?: number,
): { document: InvoiceDocument; sectionId?: TokenId; error?: string } {
  if (doc.sections.length >= MAX_INVOICE_SECTIONS) {
    return { document: doc, error: `Maximum ${MAX_INVOICE_SECTIONS} sections reached.` };
  }
  const section: Section = {
    id: uuidV7(),
    title,
    rows: [],
    charges: [],
    baseId: uuidV7(),
    subtotal: { label: `${title} Subtotal`, formula: null },
  };
  const sections = [...doc.sections];
  const idx = insertAt === undefined ? sections.length : Math.max(0, Math.min(sections.length, insertAt));
  sections.splice(idx, 0, section);
  return { document: { ...doc, sections }, sectionId: section.id };
}

export function updateSection(
  doc: InvoiceDocument,
  sectionId: TokenId,
  patch: { title?: string; subtotalLabel?: string; subtotalFormula?: string | null },
): InvoiceDocument {
  return {
    ...doc,
    sections: doc.sections.map((s) =>
      s.id === sectionId
        ? {
            ...s,
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            subtotal: {
              label: patch.subtotalLabel !== undefined ? patch.subtotalLabel : s.subtotal.label,
              formula: patch.subtotalFormula !== undefined ? patch.subtotalFormula : s.subtotal.formula,
            },
          }
        : s,
    ),
  };
}

export function reorderSection(
  doc: InvoiceDocument,
  sectionId: TokenId,
  toIndex: number,
): InvoiceDocument {
  const fromIndex = doc.sections.findIndex((s) => s.id === sectionId);
  if (fromIndex === -1) return doc;
  const clamped = Math.max(0, Math.min(doc.sections.length - 1, toIndex));
  if (fromIndex === clamped) return doc;
  const sections = [...doc.sections];
  const [moved] = sections.splice(fromIndex, 1);
  sections.splice(clamped, 0, moved!);
  return { ...doc, sections };
}

export function deleteSection(doc: InvoiceDocument, sectionId: TokenId): InvoiceDocument {
  return { ...doc, sections: doc.sections.filter((s) => s.id !== sectionId) };
}

export function addRow(
  doc: InvoiceDocument,
  sectionId: TokenId,
  options: { origin?: Row["origin"]; locked?: boolean; cells?: Record<TokenId, string>; formula?: string | null; insertAt?: number } = {},
): { document: InvoiceDocument; rowId?: TokenId; error?: string } {
  if (totalRowCount(doc) >= MAX_INVOICE_ROWS) {
    return { document: doc, error: `Maximum ${MAX_INVOICE_ROWS} rows reached.` };
  }
  const sec = doc.sections.find((s) => s.id === sectionId);
  if (!sec) return { document: doc, error: "Section not found." };
  const row: Row = {
    id: uuidV7(),
    origin: options.origin ?? "template",
    locked: Boolean(options.locked),
    cells: options.cells ? { ...options.cells } : {},
    formula: options.formula ?? null,
  };
  const sections = doc.sections.map((s) => {
    if (s.id !== sectionId) return s;
    const rows = [...s.rows];
    const idx = options.insertAt === undefined ? rows.length : Math.max(0, Math.min(rows.length, options.insertAt));
    rows.splice(idx, 0, row);
    return { ...s, rows };
  });
  return { document: { ...doc, sections }, rowId: row.id };
}

export function updateRowCell(
  doc: InvoiceDocument,
  sectionId: TokenId | null,
  rowId: TokenId,
  columnId: TokenId,
  value: string,
): InvoiceDocument {
  const patchRow = (r: Row): Row => {
    if (r.id !== rowId) return r;
    return { ...r, cells: { ...r.cells, [columnId]: value } };
  };
  if (sectionId === null) {
    return { ...doc, reservedRows: doc.reservedRows.map(patchRow) };
  }
  return {
    ...doc,
    sections: doc.sections.map((s) =>
      s.id === sectionId ? { ...s, rows: s.rows.map(patchRow) } : s,
    ),
  };
}

export function updateRowFormula(
  doc: InvoiceDocument,
  sectionId: TokenId | null,
  rowId: TokenId,
  formula: string | null,
): InvoiceDocument {
  const patchRow = (r: Row): Row => (r.id === rowId ? { ...r, formula } : r);
  if (sectionId === null) {
    return { ...doc, reservedRows: doc.reservedRows.map(patchRow) };
  }
  return {
    ...doc,
    sections: doc.sections.map((s) =>
      s.id === sectionId ? { ...s, rows: s.rows.map(patchRow) } : s,
    ),
  };
}

export function toggleRowLocked(
  doc: InvoiceDocument,
  sectionId: TokenId | null,
  rowId: TokenId,
): InvoiceDocument {
  const patchRow = (r: Row): Row => (r.id === rowId ? { ...r, locked: !r.locked } : r);
  if (sectionId === null) {
    return { ...doc, reservedRows: doc.reservedRows.map(patchRow) };
  }
  return {
    ...doc,
    sections: doc.sections.map((s) =>
      s.id === sectionId ? { ...s, rows: s.rows.map(patchRow) } : s,
    ),
  };
}

export function moveRow(
  doc: InvoiceDocument,
  fromSectionId: TokenId,
  rowId: TokenId,
  toSectionId: TokenId,
  toIndex?: number,
): InvoiceDocument {
  const srcSec = doc.sections.find((s) => s.id === fromSectionId);
  const tgtSec = doc.sections.find((s) => s.id === toSectionId);
  if (!srcSec || !tgtSec) return doc;
  const fromIdx = srcSec.rows.findIndex((r) => r.id === rowId);
  if (fromIdx === -1) return doc;
  const moved = srcSec.rows[fromIdx]!;

  if (fromSectionId === toSectionId) {
    const rows = [...srcSec.rows];
    rows.splice(fromIdx, 1);
    const clamped = toIndex === undefined ? rows.length : Math.max(0, Math.min(rows.length, toIndex));
    rows.splice(clamped, 0, moved);
    return {
      ...doc,
      sections: doc.sections.map((s) => (s.id === fromSectionId ? { ...s, rows } : s)),
    };
  }

  return {
    ...doc,
    sections: doc.sections.map((s) => {
      if (s.id === fromSectionId) {
        return { ...s, rows: s.rows.filter((r) => r.id !== rowId) };
      }
      if (s.id === toSectionId) {
        const rows = [...s.rows];
        const clamped = toIndex === undefined ? rows.length : Math.max(0, Math.min(rows.length, toIndex));
        rows.splice(clamped, 0, moved);
        return { ...s, rows };
      }
      return s;
    }),
  };
}

export function deleteRow(
  doc: InvoiceDocument,
  sectionId: TokenId,
  rowId: TokenId,
): InvoiceDocument {
  return {
    ...doc,
    sections: doc.sections.map((s) =>
      s.id === sectionId ? { ...s, rows: s.rows.filter((r) => r.id !== rowId) } : s,
    ),
  };
}

export function addCharge(
  doc: InvoiceDocument,
  sectionId: TokenId,
  label: string,
  formula: string = "0",
): { document: InvoiceDocument; chargeId?: TokenId; error?: string } {
  const sec = doc.sections.find((s) => s.id === sectionId);
  if (!sec) return { document: doc, error: "Section not found." };
  if (sec.charges.length >= 50) return { document: doc, error: "Maximum 50 charges per section." };
  const charge: Charge = { id: uuidV7(), label, formula };
  return {
    document: {
      ...doc,
      sections: doc.sections.map((s) =>
        s.id === sectionId ? { ...s, charges: [...s.charges, charge] } : s,
      ),
    },
    chargeId: charge.id,
  };
}

export function updateCharge(
  doc: InvoiceDocument,
  sectionId: TokenId,
  chargeId: TokenId,
  patch: Partial<Omit<Charge, "id">>,
): InvoiceDocument {
  return {
    ...doc,
    sections: doc.sections.map((s) =>
      s.id === sectionId
        ? {
            ...s,
            charges: s.charges.map((c) => (c.id === chargeId ? { ...c, ...patch } : c)),
          }
        : s,
    ),
  };
}

export function deleteCharge(
  doc: InvoiceDocument,
  sectionId: TokenId,
  chargeId: TokenId,
): InvoiceDocument {
  return {
    ...doc,
    sections: doc.sections.map((s) =>
      s.id === sectionId
        ? { ...s, charges: s.charges.filter((c) => c.id !== chargeId) }
        : s,
    ),
  };
}

export function addReservedRow(
  doc: InvoiceDocument,
  options: { locked?: boolean; cells?: Record<TokenId, string>; formula?: string | null } = {},
): { document: InvoiceDocument; rowId?: TokenId; error?: string } {
  if (totalRowCount(doc) >= MAX_INVOICE_ROWS) {
    return { document: doc, error: `Maximum ${MAX_INVOICE_ROWS} rows reached.` };
  }
  const row: Row = {
    id: uuidV7(),
    origin: "reserved",
    locked: Boolean(options.locked),
    cells: options.cells ? { ...options.cells } : {},
    formula: options.formula ?? null,
  };
  return { document: { ...doc, reservedRows: [...doc.reservedRows, row] }, rowId: row.id };
}

export function updateReservedRow(
  doc: InvoiceDocument,
  rowId: TokenId,
  patch: { cells?: Record<TokenId, string>; formula?: string | null; locked?: boolean },
): InvoiceDocument {
  return {
    ...doc,
    reservedRows: doc.reservedRows.map((r) => {
      if (r.id !== rowId) return r;
      return {
        ...r,
        ...(patch.cells !== undefined ? { cells: { ...patch.cells } } : {}),
        ...(patch.formula !== undefined ? { formula: patch.formula } : {}),
        ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
      };
    }),
  };
}

export function deleteReservedRow(doc: InvoiceDocument, rowId: TokenId): InvoiceDocument {
  return {
    ...doc,
    reservedRows: doc.reservedRows.filter((r) => r.id !== rowId),
  };
}

/** Takes a row out wherever it is; the same document when it is not there. */
export function withoutRow(doc: InvoiceDocument, rowId: TokenId): InvoiceDocument {
  const section = doc.sections.find((s) => s.rows.some((r) => r.id === rowId));
  return section ? deleteRow(doc, section.id, rowId) : doc;
}

export function insertReservedRowIntoSection(
  doc: InvoiceDocument,
  reservedRowId: TokenId,
  sectionId: TokenId,
  insertAt?: number,
): { document: InvoiceDocument; rowId?: TokenId; error?: string } {
  const source = doc.reservedRows.find((r) => r.id === reservedRowId);
  if (!source) return { document: doc, error: "Reserved row not found." };
  return addRow(doc, sectionId, {
    origin: "reserved",
    locked: source.locked,
    cells: { ...source.cells },
    formula: source.formula,
    insertAt,
  });
}
