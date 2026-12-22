import {
  MAX_INVOICE_HEADER_COLS,
  MAX_INVOICE_HEADER_ROWS,
} from "@/contracts/qrew1/invoices";
import type { TokenId } from "@/lib/formula";
import type { HeaderCell, HeaderSource, InvoiceDocument } from "@/lib/invoice-file-values";
import { uuidV7 } from "@/lib/uuid-v7";

type HeaderGrid = InvoiceDocument["header"];

export interface HeaderCellCapabilities {
  canMergeLeft: boolean;
  canMergeRight: boolean;
  canMergeUp: boolean;
  canMergeDown: boolean;
  canSplit: boolean;
  canInsertCol: boolean;
  canInsertRow: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canDeleteRow: boolean;
  canDeleteCol: boolean;
}

export function buildHeaderMatrix(header: HeaderGrid): (HeaderCell | null)[][] {
  const matrix: (HeaderCell | null)[][] = Array.from({ length: header.rows }, () =>
    Array.from({ length: header.cols }, () => null),
  );
  for (const cell of header.cells) {
    for (let r = cell.row; r < cell.row + cell.rowspan; r += 1) {
      for (let c = cell.col; c < cell.col + cell.colspan; c += 1) {
        if (r >= 0 && r < header.rows && c >= 0 && c < header.cols) {
          matrix[r]![c] = cell;
        }
      }
    }
  }
  return matrix;
}

function fillEmptySlots(rows: number, cols: number, cells: HeaderCell[]): HeaderCell[] {
  const taken = new Set<number>();
  for (const cell of cells) {
    for (let r = cell.row; r < cell.row + cell.rowspan; r += 1) {
      for (let c = cell.col; c < cell.col + cell.colspan; c += 1) {
        taken.add(r * cols + c);
      }
    }
  }
  const next = [...cells];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (!taken.has(r * cols + c)) {
        next.push({
          id: uuidV7(),
          row: r,
          col: c,
          rowspan: 1,
          colspan: 1,
          label: "",
          source: { kind: "empty" },
        });
      }
    }
  }
  next.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
  return next;
}

function withHeader(doc: InvoiceDocument, header: HeaderGrid): InvoiceDocument {
  return { ...doc, header };
}

export function getHeaderCellCapabilities(
  header: HeaderGrid,
  cellId: TokenId,
): HeaderCellCapabilities {
  const cell = header.cells.find((c) => c.id === cellId);
  if (!cell) {
    return {
      canMergeLeft: false,
      canMergeRight: false,
      canMergeUp: false,
      canMergeDown: false,
      canSplit: false,
      canInsertCol: header.cols < MAX_INVOICE_HEADER_COLS,
      canInsertRow: header.rows < MAX_INVOICE_HEADER_ROWS,
      canMoveLeft: false,
      canMoveRight: false,
      canMoveUp: false,
      canMoveDown: false,
      canDeleteRow: header.rows > 1,
      canDeleteCol: header.cols > 1,
    };
  }
  const matrix = buildHeaderMatrix(header);
  const right = cell.col + cell.colspan < header.cols ? matrix[cell.row]?.[cell.col + cell.colspan] ?? null : null;
  const left = cell.col > 0 ? matrix[cell.row]?.[cell.col - 1] ?? null : null;
  const down = cell.row + cell.rowspan < header.rows ? matrix[cell.row + cell.rowspan]?.[cell.col] ?? null : null;
  const up = cell.row > 0 ? matrix[cell.row - 1]?.[cell.col] ?? null : null;

  return {
    canMergeRight: Boolean(
      right && right !== cell && right.row === cell.row && right.rowspan === cell.rowspan,
    ),
    canMergeLeft: Boolean(
      left && left !== cell && left.row === cell.row && left.rowspan === cell.rowspan,
    ),
    canMergeDown: Boolean(
      down && down !== cell && down.col === cell.col && down.colspan === cell.colspan,
    ),
    canMergeUp: Boolean(
      up && up !== cell && up.col === cell.col && up.colspan === cell.colspan,
    ),
    canSplit: cell.rowspan > 1 || cell.colspan > 1,
    canInsertCol: header.cols < MAX_INVOICE_HEADER_COLS,
    canInsertRow: header.rows < MAX_INVOICE_HEADER_ROWS,
    canMoveLeft: Boolean(left && left !== cell),
    canMoveRight: Boolean(right && right !== cell),
    canMoveUp: Boolean(up && up !== cell),
    canMoveDown: Boolean(down && down !== cell),
    canDeleteRow: header.rows > 1,
    canDeleteCol: header.cols > 1,
  };
}

export function insertHeaderRow(
  doc: InvoiceDocument,
  insertAtRow: number,
): { document: InvoiceDocument; error?: string } {
  if (doc.header.rows >= MAX_INVOICE_HEADER_ROWS) {
    return { document: doc, error: `Maximum ${MAX_INVOICE_HEADER_ROWS} header rows reached.` };
  }
  const target = Math.max(0, Math.min(doc.header.rows, insertAtRow));
  const cells = doc.header.cells.map((cell) => {
    if (cell.row >= target) return { ...cell, row: cell.row + 1 };
    if (cell.row + cell.rowspan > target) return { ...cell, rowspan: cell.rowspan + 1 };
    return cell;
  });
  const rows = doc.header.rows + 1;
  return {
    document: withHeader(doc, {
      cols: doc.header.cols,
      rows,
      cells: fillEmptySlots(rows, doc.header.cols, cells),
    }),
  };
}

export function insertHeaderCol(
  doc: InvoiceDocument,
  insertAtCol: number,
): { document: InvoiceDocument; error?: string } {
  if (doc.header.cols >= MAX_INVOICE_HEADER_COLS) {
    return { document: doc, error: `Maximum ${MAX_INVOICE_HEADER_COLS} header columns reached.` };
  }
  const target = Math.max(0, Math.min(doc.header.cols, insertAtCol));
  const cells = doc.header.cells.map((cell) => {
    if (cell.col >= target) return { ...cell, col: cell.col + 1 };
    if (cell.col + cell.colspan > target) return { ...cell, colspan: cell.colspan + 1 };
    return cell;
  });
  const cols = doc.header.cols + 1;
  return {
    document: withHeader(doc, {
      cols,
      rows: doc.header.rows,
      cells: fillEmptySlots(doc.header.rows, cols, cells),
    }),
  };
}

export function deleteHeaderRow(
  doc: InvoiceDocument,
  targetRow: number,
): { document: InvoiceDocument; error?: string } {
  if (doc.header.rows <= 1) {
    return { document: doc, error: "At least one header row is required." };
  }
  if (targetRow < 0 || targetRow >= doc.header.rows) return { document: doc };

  const cells: HeaderCell[] = [];
  for (const cell of doc.header.cells) {
    if (cell.row === targetRow) {
      if (cell.rowspan > 1) {
        cells.push({ ...cell, rowspan: cell.rowspan - 1 });
      }
    } else if (cell.row < targetRow && cell.row + cell.rowspan > targetRow) {
      cells.push({ ...cell, rowspan: cell.rowspan - 1 });
    } else if (cell.row > targetRow) {
      cells.push({ ...cell, row: cell.row - 1 });
    } else {
      cells.push(cell);
    }
  }
  const rows = doc.header.rows - 1;
  return {
    document: withHeader(doc, {
      cols: doc.header.cols,
      rows,
      cells: fillEmptySlots(rows, doc.header.cols, cells),
    }),
  };
}

export function deleteHeaderCol(
  doc: InvoiceDocument,
  targetCol: number,
): { document: InvoiceDocument; error?: string } {
  if (doc.header.cols <= 1) {
    return { document: doc, error: "At least one header column is required." };
  }
  if (targetCol < 0 || targetCol >= doc.header.cols) return { document: doc };

  const cells: HeaderCell[] = [];
  for (const cell of doc.header.cells) {
    if (cell.col === targetCol) {
      if (cell.colspan > 1) {
        cells.push({ ...cell, colspan: cell.colspan - 1 });
      }
    } else if (cell.col < targetCol && cell.col + cell.colspan > targetCol) {
      cells.push({ ...cell, colspan: cell.colspan - 1 });
    } else if (cell.col > targetCol) {
      cells.push({ ...cell, col: cell.col - 1 });
    } else {
      cells.push(cell);
    }
  }
  const cols = doc.header.cols - 1;
  return {
    document: withHeader(doc, {
      cols,
      rows: doc.header.rows,
      cells: fillEmptySlots(doc.header.rows, cols, cells),
    }),
  };
}

function pickMergedContent(keeper: HeaderCell, absorbed: HeaderCell): Pick<HeaderCell, "label" | "source"> {
  if (keeper.source.kind === "empty" && absorbed.source.kind !== "empty") {
    return { label: absorbed.label, source: absorbed.source };
  }
  return { label: keeper.label || absorbed.label, source: keeper.source };
}

export function mergeHeaderCell(
  doc: InvoiceDocument,
  cellId: TokenId,
  direction: "left" | "right" | "up" | "down",
): InvoiceDocument {
  const { header } = doc;
  const cell = header.cells.find((c) => c.id === cellId);
  if (!cell) return doc;
  const matrix = buildHeaderMatrix(header);

  let keeper: HeaderCell = cell;
  let absorbed: HeaderCell | null = null;
  let nextSpan: Partial<HeaderCell> = {};

  if (direction === "right" && cell.col + cell.colspan < header.cols) {
    const right = matrix[cell.row]?.[cell.col + cell.colspan] ?? null;
    if (right && right !== cell && right.row === cell.row && right.rowspan === cell.rowspan) {
      absorbed = right;
      nextSpan = { colspan: cell.colspan + right.colspan };
    }
  } else if (direction === "left" && cell.col > 0) {
    const left = matrix[cell.row]?.[cell.col - 1] ?? null;
    if (left && left !== cell && left.row === cell.row && left.rowspan === cell.rowspan) {
      keeper = left;
      absorbed = cell;
      nextSpan = { colspan: left.colspan + cell.colspan };
    }
  } else if (direction === "down" && cell.row + cell.rowspan < header.rows) {
    const down = matrix[cell.row + cell.rowspan]?.[cell.col] ?? null;
    if (down && down !== cell && down.col === cell.col && down.colspan === cell.colspan) {
      absorbed = down;
      nextSpan = { rowspan: cell.rowspan + down.rowspan };
    }
  } else if (direction === "up" && cell.row > 0) {
    const up = matrix[cell.row - 1]?.[cell.col] ?? null;
    if (up && up !== cell && up.col === cell.col && up.colspan === cell.colspan) {
      keeper = up;
      absorbed = cell;
      nextSpan = { rowspan: up.rowspan + cell.rowspan };
    }
  }

  if (!absorbed) return doc;
  const content = pickMergedContent(keeper, absorbed);
  const cells = header.cells
    .filter((c) => c.id !== absorbed.id)
    .map((c) => (c.id === keeper.id ? { ...c, ...content, ...nextSpan } : c));

  return withHeader(doc, {
    ...header,
    cells: fillEmptySlots(header.rows, header.cols, cells),
  });
}

export function splitHeaderCell(doc: InvoiceDocument, cellId: TokenId): InvoiceDocument {
  const { header } = doc;
  const cell = header.cells.find((c) => c.id === cellId);
  if (!cell || (cell.rowspan <= 1 && cell.colspan <= 1)) return doc;

  const cells = header.cells.map((c) =>
    c.id === cellId ? { ...c, rowspan: 1, colspan: 1 } : c,
  );
  return withHeader(doc, {
    ...header,
    cells: fillEmptySlots(header.rows, header.cols, cells),
  });
}

export function swapHeaderCells(
  doc: InvoiceDocument,
  fromCellId: TokenId,
  toCellId: TokenId,
): InvoiceDocument {
  if (!fromCellId || !toCellId || fromCellId === toCellId) return doc;
  const a = doc.header.cells.find((c) => c.id === fromCellId);
  const b = doc.header.cells.find((c) => c.id === toCellId);
  if (!a || !b) return doc;

  const cells = doc.header.cells.map((c) => {
    if (c.id === a.id) return { ...c, id: b.id, label: b.label, source: b.source };
    if (c.id === b.id) return { ...c, id: a.id, label: a.label, source: a.source };
    return c;
  });
  return withHeader(doc, { ...doc.header, cells });
}

export function moveHeaderCell(
  doc: InvoiceDocument,
  cellId: TokenId,
  direction: "left" | "right" | "up" | "down",
): InvoiceDocument {
  const cell = doc.header.cells.find((c) => c.id === cellId);
  if (!cell) return doc;
  const matrix = buildHeaderMatrix(doc.header);

  let neighbor: HeaderCell | null = null;
  if (direction === "left" && cell.col > 0) neighbor = matrix[cell.row]?.[cell.col - 1] ?? null;
  if (direction === "right" && cell.col + cell.colspan < doc.header.cols) {
    neighbor = matrix[cell.row]?.[cell.col + cell.colspan] ?? null;
  }
  if (direction === "up" && cell.row > 0) neighbor = matrix[cell.row - 1]?.[cell.col] ?? null;
  if (direction === "down" && cell.row + cell.rowspan < doc.header.rows) {
    neighbor = matrix[cell.row + cell.rowspan]?.[cell.col] ?? null;
  }

  if (!neighbor || neighbor === cell) return doc;
  return swapHeaderCells(doc, cell.id, neighbor.id);
}

export function updateHeaderCell(
  doc: InvoiceDocument,
  cellId: TokenId,
  patch: { label?: string; source?: HeaderSource },
): InvoiceDocument {
  const cells = doc.header.cells.map((c) =>
    c.id === cellId
      ? {
          ...c,
          ...(patch.label !== undefined ? { label: patch.label } : {}),
          ...(patch.source !== undefined ? { source: patch.source } : {}),
        }
      : c,
  );
  return withHeader(doc, { ...doc.header, cells });
}

export function clearHeaderCell(doc: InvoiceDocument, cellId: TokenId): InvoiceDocument {
  return updateHeaderCell(doc, cellId, { label: "", source: { kind: "empty" } });
}
