import {
  MAX_INVOICE_COLUMNS,
  MAX_INVOICE_CONSTANTS,
} from "@/contracts/qrew1/invoices";
import type { Column, Row, TokenId } from "@/lib/formula";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import { DecimalStringSchema } from "@/contracts/qrew1/invoices";
import { uuidV7 } from "@/lib/uuid-v7";

export function addColumn(
  doc: InvoiceDocument,
  input: Partial<Omit<Column, "id">> & { label: string },
): { document: InvoiceDocument; columnId?: TokenId; error?: string } {
  if (doc.columns.length >= MAX_INVOICE_COLUMNS) {
    return { document: doc, error: `Maximum ${MAX_INVOICE_COLUMNS} columns reached.` };
  }
  const type = input.type ?? "number";
  const role =
    type === "number" && input.role === "amount"
      ? "amount"
      : input.role === "description"
        ? "description"
        : null;
  const col: Column = {
    id: uuidV7(),
    label: input.label,
    type,
    role,
    align: input.align ?? (type === "number" ? "right" : "left"),
    width: input.width ?? null,
    options: input.options ?? [],
    formula: type === "number" ? (input.formula ?? null) : null,
    totaled: type === "number" ? Boolean(input.totaled) : false,
    decimals: type === "number" && role !== "amount" ? (input.decimals ?? null) : null,
  };
  let columns = [...doc.columns];
  if (role === "amount") {
    columns = columns.map((c) => (c.role === "amount" ? { ...c, role: null } : c));
  }
  columns.push(col);
  return { document: { ...doc, columns }, columnId: col.id };
}

export function updateColumn(
  doc: InvoiceDocument,
  columnId: TokenId,
  patch: Partial<Omit<Column, "id">>,
): InvoiceDocument {
  const wantsAmount = patch.role === "amount";
  const columns = doc.columns.map((c) => {
    if (c.id !== columnId) {
      return wantsAmount && c.role === "amount" ? { ...c, role: null } : c;
    }
    const nextType = patch.type ?? c.type;
    const nextRole =
      patch.role !== undefined
        ? patch.role === "amount" && nextType !== "number"
          ? null
          : patch.role
        : c.role === "amount" && nextType !== "number"
          ? null
          : c.role;
    return {
      ...c,
      ...patch,
      type: nextType,
      role: nextRole,
      formula: nextType === "number" ? (patch.formula !== undefined ? patch.formula : c.formula) : null,
      totaled: nextType === "number" ? (patch.totaled !== undefined ? patch.totaled : c.totaled) : false,
      decimals:
        nextType === "number" && nextRole !== "amount"
          ? (patch.decimals !== undefined ? patch.decimals : c.decimals)
          : null,
    };
  });
  return { ...doc, columns };
}

export function setAmountColumn(doc: InvoiceDocument, columnId: TokenId): InvoiceDocument {
  const target = doc.columns.find((c) => c.id === columnId);
  if (!target || target.type !== "number") return doc;
  return updateColumn(doc, columnId, { role: "amount", decimals: null });
}

export function reorderColumn(
  doc: InvoiceDocument,
  columnId: TokenId,
  toIndex: number,
): InvoiceDocument {
  const fromIndex = doc.columns.findIndex((c) => c.id === columnId);
  if (fromIndex === -1) return doc;
  const clamped = Math.max(0, Math.min(doc.columns.length - 1, toIndex));
  if (fromIndex === clamped) return doc;
  const columns = [...doc.columns];
  const [moved] = columns.splice(fromIndex, 1);
  columns.splice(clamped, 0, moved!);
  return { ...doc, columns };
}

export function deleteColumn(
  doc: InvoiceDocument,
  columnId: TokenId,
): { document: InvoiceDocument; error?: string } {
  const target = doc.columns.find((c) => c.id === columnId);
  if (!target) return { document: doc };
  if (target.role === "amount") {
    return {
      document: doc,
      error: "Cannot delete the Amount column. Assign another number column as Amount first.",
    };
  }
  const columns = doc.columns.filter((c) => c.id !== columnId);
  const stripCells = (row: Row): Row => {
    if (!Object.hasOwn(row.cells, columnId)) return row;
    const cells = { ...row.cells };
    delete cells[columnId];
    return { ...row, cells };
  };
  return {
    document: {
      ...doc,
      columns,
      sections: doc.sections.map((s) => ({ ...s, rows: s.rows.map(stripCells) })),
      reservedRows: doc.reservedRows.map(stripCells),
    },
  };
}

export function addConstant(
  doc: InvoiceDocument,
  label: string,
  value: string,
): { document: InvoiceDocument; constantId?: TokenId; error?: string } {
  if (doc.constants.length >= MAX_INVOICE_CONSTANTS) {
    return { document: doc, error: `Maximum ${MAX_INVOICE_CONSTANTS} constants reached.` };
  }
  if (!DecimalStringSchema.safeParse(value).success) {
    return { document: doc, error: "Enter a plain number, such as 0.15 or 1000." };
  }
  const id = uuidV7();
  return {
    document: { ...doc, constants: [...doc.constants, { id, label, value }] },
    constantId: id,
  };
}

export function updateConstant(
  doc: InvoiceDocument,
  constantId: TokenId,
  patch: { label?: string; value?: string },
): InvoiceDocument {
  return {
    ...doc,
    constants: doc.constants.map((c) => (c.id === constantId ? { ...c, ...patch } : c)),
  };
}

export function deleteConstant(doc: InvoiceDocument, constantId: TokenId): InvoiceDocument {
  return {
    ...doc,
    constants: doc.constants.filter((c) => c.id !== constantId),
  };
}

export function updateGrandTotal(
  doc: InvoiceDocument,
  patch: { label?: string; formula?: string | null },
): InvoiceDocument {
  return {
    ...doc,
    grandTotal: {
      ...doc.grandTotal,
      ...(patch.label !== undefined ? { label: patch.label } : {}),
      ...(patch.formula !== undefined ? { formula: patch.formula } : {}),
    },
  };
}
