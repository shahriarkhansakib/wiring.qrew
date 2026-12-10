import type { HeaderGrid, HeaderGridCell, InvoiceTemplate } from "@/lib/types";
import {
  MAX_GRID_COLS,
  buildCellMatrix,
  cloneTemplate,
  ensureHeaderGrid,
  sortAndNormalizeGrid,
  syncGridToHeaderFields,
} from "./header-grid-core";

export function getCellCapabilities(grid: HeaderGrid, row: number, col: number) {
  const cell = grid.cells.find((c) => c.row === row && c.col === col);
  if (!cell) {
    return {
      canMergeLeft: false,
      canMergeRight: false,
      canMergeUp: false,
      canMergeDown: false,
      canSplit: false,
      canInsertCol: grid.colsCount < MAX_GRID_COLS,
      canSwitchRowLeft: false,
      canSwitchRowRight: false,
      canSwitchColAbove: false,
      canSwitchColBelow: false,
      canDeleteRow: grid.rowsCount > 1,
      canDeleteCol: grid.colsCount > 1,
    };
  }

  const rSpan = cell.rowspan || 1;
  const cSpan = cell.colspan || 1;
  const matrix = buildCellMatrix(grid);

  const rightNeighbor =
    cell.col + cSpan < grid.colsCount ? matrix[cell.row]?.[cell.col + cSpan] ?? null : null;
  const leftNeighbor = cell.col > 0 ? matrix[cell.row]?.[cell.col - 1] ?? null : null;
  const downNeighbor =
    cell.row + rSpan < grid.rowsCount ? matrix[cell.row + rSpan]?.[cell.col] ?? null : null;
  const upNeighbor = cell.row > 0 ? matrix[cell.row - 1]?.[cell.col] ?? null : null;

  const canMergeRight = Boolean(
    rightNeighbor &&
      rightNeighbor !== cell &&
      rightNeighbor.row === cell.row &&
      rightNeighbor.col === cell.col + cSpan &&
      (rightNeighbor.rowspan || 1) === rSpan
  );

  const canMergeLeft = Boolean(
    leftNeighbor &&
      leftNeighbor !== cell &&
      leftNeighbor.row === cell.row &&
      leftNeighbor.col + (leftNeighbor.colspan || 1) === cell.col &&
      (leftNeighbor.rowspan || 1) === rSpan
  );

  const canMergeDown = Boolean(
    downNeighbor &&
      downNeighbor !== cell &&
      downNeighbor.col === cell.col &&
      downNeighbor.row === cell.row + rSpan &&
      (downNeighbor.colspan || 1) === cSpan
  );

  const canMergeUp = Boolean(
    upNeighbor &&
      upNeighbor !== cell &&
      upNeighbor.col === cell.col &&
      upNeighbor.row + (upNeighbor.rowspan || 1) === cell.row &&
      (upNeighbor.colspan || 1) === cSpan
  );

  return {
    canMergeLeft,
    canMergeRight,
    canMergeUp,
    canMergeDown,
    canSplit: rSpan > 1 || cSpan > 1,
    canInsertCol: grid.colsCount < MAX_GRID_COLS,
    canSwitchRowLeft: Boolean(leftNeighbor && leftNeighbor !== cell),
    canSwitchRowRight: Boolean(rightNeighbor && rightNeighbor !== cell),
    canSwitchColAbove: Boolean(upNeighbor && upNeighbor !== cell),
    canSwitchColBelow: Boolean(downNeighbor && downNeighbor !== cell),
    canDeleteRow: grid.rowsCount > 1,
    canDeleteCol: grid.colsCount > 1,
  };
}

export function insertGridRow(tpl: InvoiceTemplate, insertAtRow: number): InvoiceTemplate {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  const target = Math.max(0, Math.min(grid.rowsCount, insertAtRow));

  for (const cell of grid.cells) {
    if (cell.row >= target) {
      cell.row += 1;
    } else if (cell.row + (cell.rowspan || 1) > target) {
      cell.rowspan = (cell.rowspan || 1) + 1;
    }
  }
  grid.rowsCount += 1;
  sortAndNormalizeGrid(grid);
  syncGridToHeaderFields(next);
  return next;
}

export function insertGridCol(
  tpl: InvoiceTemplate,
  insertAtCol: number
): { template: InvoiceTemplate; error?: string } {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  if (grid.colsCount >= MAX_GRID_COLS) {
    return {
      template: tpl,
      error: `Maximum ${MAX_GRID_COLS} columns reached for File Details grid.`,
    };
  }

  const target = Math.max(0, Math.min(grid.colsCount, insertAtCol));
  for (const cell of grid.cells) {
    if (cell.col >= target) {
      cell.col += 1;
    } else if (cell.col + (cell.colspan || 1) > target) {
      cell.colspan = (cell.colspan || 1) + 1;
    }
  }
  grid.colsCount += 1;
  sortAndNormalizeGrid(grid);
  syncGridToHeaderFields(next);
  return { template: next };
}

export function deleteGridRow(
  tpl: InvoiceTemplate,
  targetRow: number
): { template: InvoiceTemplate; removedFieldsCount: number; error?: string } {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  if (grid.rowsCount <= 1) {
    return { template: tpl, removedFieldsCount: 0, error: "At least one row is required." };
  }

  let removedFieldsCount = 0;
  const remaining: HeaderGridCell[] = [];

  for (const cell of grid.cells) {
    const rSpan = cell.rowspan || 1;
    if (cell.row === targetRow) {
      if (rSpan > 1) {
        remaining.push({ ...cell, rowspan: rSpan - 1 });
      } else if (!cell.empty && (cell.key || "").trim()) {
        removedFieldsCount++;
      }
    } else if (cell.row < targetRow && cell.row + rSpan > targetRow) {
      remaining.push({ ...cell, rowspan: rSpan - 1 });
    } else if (cell.row > targetRow) {
      remaining.push({ ...cell, row: cell.row - 1 });
    } else {
      remaining.push(cell);
    }
  }

  grid.cells = remaining;
  grid.rowsCount -= 1;
  sortAndNormalizeGrid(grid);
  syncGridToHeaderFields(next);
  return { template: next, removedFieldsCount };
}

export function deleteGridCol(
  tpl: InvoiceTemplate,
  targetCol: number
): { template: InvoiceTemplate; removedFieldsCount: number; error?: string } {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  if (grid.colsCount <= 1) {
    return { template: tpl, removedFieldsCount: 0, error: "At least one column is required." };
  }

  let removedFieldsCount = 0;
  const remaining: HeaderGridCell[] = [];

  for (const cell of grid.cells) {
    const cSpan = cell.colspan || 1;
    if (cell.col === targetCol) {
      if (cSpan > 1) {
        remaining.push({ ...cell, colspan: cSpan - 1 });
      } else if (!cell.empty && (cell.key || "").trim()) {
        removedFieldsCount++;
      }
    } else if (cell.col < targetCol && cell.col + cSpan > targetCol) {
      remaining.push({ ...cell, colspan: cSpan - 1 });
    } else if (cell.col > targetCol) {
      remaining.push({ ...cell, col: cell.col - 1 });
    } else {
      remaining.push(cell);
    }
  }

  grid.cells = remaining;
  grid.colsCount -= 1;
  sortAndNormalizeGrid(grid);
  syncGridToHeaderFields(next);
  return { template: next, removedFieldsCount };
}

function combineMergedCellContent(primary: HeaderGridCell, absorbed: HeaderGridCell): void {
  if (primary.empty && !absorbed.empty) {
    primary.empty = false;
    primary.key = absorbed.key || "";
    primary.label = absorbed.label || "";
    primary.value = absorbed.value || "";
  }
}

export function mergeGridCell(
  tpl: InvoiceTemplate,
  row: number,
  col: number,
  direction: "left" | "right" | "up" | "down"
): InvoiceTemplate {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  const matrix = buildCellMatrix(grid);
  const cell = grid.cells.find((c) => c.row === row && c.col === col);
  if (!cell) return tpl;

  const rSpan = cell.rowspan || 1;
  const cSpan = cell.colspan || 1;

  if (direction === "right") {
    const target = cell.col + cSpan < grid.colsCount ? matrix[cell.row]?.[cell.col + cSpan] : null;
    if (!target || target === cell || target.row !== cell.row || (target.rowspan || 1) !== rSpan) {
      return tpl;
    }
    combineMergedCellContent(cell, target);
    cell.colspan = cSpan + (target.colspan || 1);
    grid.cells = grid.cells.filter((c) => c !== target);
  } else if (direction === "left") {
    const left = cell.col > 0 ? matrix[cell.row]?.[cell.col - 1] : null;
    if (!left || left === cell || left.row !== cell.row || (left.rowspan || 1) !== rSpan) {
      return tpl;
    }
    combineMergedCellContent(left, cell);
    left.colspan = (left.colspan || 1) + cSpan;
    grid.cells = grid.cells.filter((c) => c !== cell);
  } else if (direction === "down") {
    const down = cell.row + rSpan < grid.rowsCount ? matrix[cell.row + rSpan]?.[cell.col] : null;
    if (!down || down === cell || down.col !== cell.col || (down.colspan || 1) !== cSpan) {
      return tpl;
    }
    combineMergedCellContent(cell, down);
    cell.rowspan = rSpan + (down.rowspan || 1);
    grid.cells = grid.cells.filter((c) => c !== down);
  } else if (direction === "up") {
    const up = cell.row > 0 ? matrix[cell.row - 1]?.[cell.col] : null;
    if (!up || up === cell || up.col !== cell.col || (up.colspan || 1) !== cSpan) {
      return tpl;
    }
    combineMergedCellContent(up, cell);
    up.rowspan = (up.rowspan || 1) + rSpan;
    grid.cells = grid.cells.filter((c) => c !== cell);
  }

  sortAndNormalizeGrid(grid);
  syncGridToHeaderFields(next);
  return next;
}

export function splitGridCell(tpl: InvoiceTemplate, row: number, col: number): InvoiceTemplate {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  const cell = grid.cells.find((c) => c.row === row && c.col === col);
  if (!cell || ((cell.colspan || 1) <= 1 && (cell.rowspan || 1) <= 1)) return tpl;

  cell.colspan = 1;
  cell.rowspan = 1;
  sortAndNormalizeGrid(grid);
  syncGridToHeaderFields(next);
  return next;
}

export function swapCellPayloads(a: HeaderGridCell, b: HeaderGridCell): void {
  const tmpId = a.id;
  const tmpEmpty = Boolean(a.empty);
  const tmpKey = a.key || "";
  const tmpLabel = a.label || "";
  const tmpValue = a.value || "";

  a.id = b.id;
  a.empty = Boolean(b.empty);
  a.key = b.key || "";
  a.label = b.label || "";
  a.value = b.value || "";

  b.id = tmpId;
  b.empty = tmpEmpty;
  b.key = tmpKey;
  b.label = tmpLabel;
  b.value = tmpValue;
}

export function switchGridCellDirection(
  tpl: InvoiceTemplate,
  row: number,
  col: number,
  dir: "left" | "right" | "above" | "below"
): InvoiceTemplate {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  const matrix = buildCellMatrix(grid);
  const cell = grid.cells.find((c) => c.row === row && c.col === col);
  if (!cell) return tpl;

  const rSpan = cell.rowspan || 1;
  const cSpan = cell.colspan || 1;

  let neighbor: HeaderGridCell | null = null;
  if (dir === "left" && cell.col > 0) neighbor = matrix[cell.row]?.[cell.col - 1] ?? null;
  if (dir === "right" && cell.col + cSpan < grid.colsCount) {
    neighbor = matrix[cell.row]?.[cell.col + cSpan] ?? null;
  }
  if (dir === "above" && cell.row > 0) neighbor = matrix[cell.row - 1]?.[cell.col] ?? null;
  if (dir === "below" && cell.row + rSpan < grid.rowsCount) {
    neighbor = matrix[cell.row + rSpan]?.[cell.col] ?? null;
  }

  if (!neighbor || neighbor === cell) return tpl;
  swapCellPayloads(cell, neighbor);
  syncGridToHeaderFields(next);
  return next;
}

export function swapGridCellsById(
  tpl: InvoiceTemplate,
  fromCellId: string,
  toCellId: string
): InvoiceTemplate {
  if (!fromCellId || !toCellId || fromCellId === toCellId) return tpl;
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  const source = grid.cells.find((c) => c.id === fromCellId);
  const target = grid.cells.find((c) => c.id === toCellId);
  if (!source || !target) return tpl;

  swapCellPayloads(source, target);
  syncGridToHeaderFields(next);
  return next;
}

export function clearGridCell(tpl: InvoiceTemplate, row: number, col: number): InvoiceTemplate {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  const cell = grid.cells.find((c) => c.row === row && c.col === col);
  if (!cell) return tpl;

  cell.empty = true;
  cell.key = "";
  cell.label = "";
  cell.value = "";
  syncGridToHeaderFields(next);
  return next;
}
