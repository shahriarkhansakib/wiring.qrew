import type { HeaderGridCell, InvoiceTemplate } from "@/lib/types";
import {
  MAX_GRID_COLS,
  cloneTemplate,
  ensureHeaderGrid,
  getCleanFieldValue,
  nextTemplateItemId,
  sortAndNormalizeGrid,
  syncGridToHeaderFields,
} from "./header-grid-core";

export interface GridRowBound {
  row: number;
  top: number;
  bottom: number;
  height: number;
  mid: number;
}

export interface GridColBound {
  col: number;
  left: number;
  right: number;
  mid: number;
}

/**
 * Evaluates row target during live drag using legacy midpoint center-crossing (+/-3px deadband).
 */
export function evaluateCenterCrossingRow(
  clientY: number,
  rowBounds: GridRowBound[],
  currentRow: number
): number {
  if (!rowBounds || rowBounds.length === 0) return 0;
  const count = rowBounds.length;

  for (let r = count - 1; r > currentRow; r--) {
    if (clientY > rowBounds[r].mid + 3) {
      return r;
    }
  }

  for (let r = 0; r < currentRow; r++) {
    if (clientY < rowBounds[r].mid - 3) {
      return r;
    }
  }

  return currentRow;
}

/**
 * Evaluates column target during live drag using column boundary crossing (+/-3px deadband).
 */
export function evaluateCenterCrossingCol(
  clientX: number,
  colBounds: GridColBound[],
  currentCol: number
): number {
  if (!colBounds || colBounds.length === 0) return 0;
  const count = colBounds.length;

  for (let c = count - 1; c > currentCol; c--) {
    if (clientX > colBounds[c].left + 3) {
      return c;
    }
  }

  for (let c = 0; c < currentCol; c++) {
    if (clientX < colBounds[c].right - 3) {
      return c;
    }
  }

  return currentCol;
}

function makeEmptyCell(row: number, col: number): HeaderGridCell {
  return {
    id: nextTemplateItemId(`cell_${row}_${col}_empty`),
    row,
    col,
    colspan: 1,
    rowspan: 1,
    empty: true,
    key: "",
    label: "",
    value: "",
  };
}

function collectColumnCells(
  cells: HeaderGridCell[],
  rowsCount: number,
  col: number
): HeaderGridCell[] {
  const result: HeaderGridCell[] = [];
  for (let r = 0; r < rowsCount; r++) {
    let cell = cells.find((c) => c.row === r && c.col === col);
    if (!cell) {
      cell = makeEmptyCell(r, col);
      cells.push(cell);
    }
    result.push(cell);
  }
  return result;
}

/**
 * Shift-down drag-and-drop insertion algorithm:
 * - Same column: reorders vertically within the column.
 * - Cross column: inserts at target row shifting cells below down (expanding grid rows if full)
 *   and compacts the source column upward.
 */
export function shiftInsertGridCell(
  tpl: InvoiceTemplate,
  sRow: number,
  sCol: number,
  tRow: number,
  tCol: number
): InvoiceTemplate {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);
  const sCell = grid.cells.find((c) => c.row === sRow && c.col === sCol);
  if (!sCell || sCell.empty) return tpl;
  if (sCol === tCol && sRow === tRow) return tpl;

  const payload = {
    id: sCell.id || nextTemplateItemId(`cell_${sRow}_${sCol}`),
    key: sCell.key || "",
    label: sCell.label || "",
    value: getCleanFieldValue(sCell.value),
  };

  if (sCol === tCol) {
    const colCells = collectColumnCells(grid.cells, grid.rowsCount, sCol);
    const boundedTarget = Math.max(0, Math.min(colCells.length - 1, tRow));
    const [movedItem] = colCells.splice(sRow, 1);
    if (movedItem) colCells.splice(boundedTarget, 0, movedItem);
    colCells.forEach((c, idx) => {
      c.row = idx;
    });
  } else {
    const tColCells = collectColumnCells(grid.cells, grid.rowsCount, tCol);
    const boundedTarget = Math.max(0, Math.min(tColCells.length, tRow));
    const hasEmptyBelow = tColCells.slice(boundedTarget).some((c) => c.empty);

    if (!hasEmptyBelow) {
      const newRowIdx = grid.rowsCount;
      grid.rowsCount += 1;
      for (let col = 0; col < grid.colsCount; col++) {
        if (col !== tCol) grid.cells.push(makeEmptyCell(newRowIdx, col));
      }
    } else {
      for (let r = tColCells.length - 1; r >= boundedTarget; r--) {
        if (tColCells[r].empty) {
          tColCells.splice(r, 1);
          break;
        }
      }
    }

    tColCells.splice(boundedTarget, 0, {
      id: payload.id,
      row: boundedTarget,
      col: tCol,
      colspan: 1,
      rowspan: 1,
      empty: false,
      key: payload.key,
      label: payload.label,
      value: payload.value,
    });
    tColCells.forEach((c, idx) => {
      c.row = idx;
      c.col = tCol;
    });

    const sColCells = collectColumnCells(grid.cells, grid.rowsCount, sCol);
    sColCells.splice(sRow, 1);
    sColCells.push(makeEmptyCell(grid.rowsCount - 1, sCol));
    sColCells.forEach((c, idx) => {
      c.row = idx;
      c.col = sCol;
    });

    const otherColsCells = grid.cells.filter((c) => c.col !== sCol && c.col !== tCol);
    grid.cells = [...otherColsCells, ...sColCells, ...tColCells];
  }

  sortAndNormalizeGrid(grid);
  syncGridToHeaderFields(next);
  return next;
}

/**
 * Column-preserving grid auto-balance: preserves active column count (up to MAX_GRID_COLS),
 * prunes empty trailing columns/rows, and balances column heights via minimal transfers.
 */
export function autoBalanceGrid(tpl: InvoiceTemplate): InvoiceTemplate {
  const next = cloneTemplate(tpl);
  const grid = ensureHeaderGrid(next);

  const populated = grid.cells.filter(
    (c) => !c.empty && ((c.key || "").trim().length > 0 || (c.label || "").trim().length > 0)
  );
  const N = populated.length;
  const activeColIndices = [...new Set(populated.map((c) => c.col))].sort((a, b) => a - b);

  let targetCols = 2;
  if (activeColIndices.length >= 2) {
    targetCols = Math.min(activeColIndices.length, MAX_GRID_COLS);
  } else if (N >= 2) {
    targetCols = 2;
  } else {
    targetCols = Math.max(1, Math.min(2, grid.colsCount || 2));
  }

  const targetRows = Math.max(Math.ceil(N / targetCols), 1);
  const remainder = N % targetCols;
  const highCap = Math.ceil(N / targetCols);
  const lowCap = Math.floor(N / targetCols);
  const targetCapacities = Array.from({ length: targetCols }, (_, c) =>
    remainder === 0 ? highCap : c < remainder ? highCap : lowCap
  );

  const existingByCol: HeaderGridCell[][] = Array.from({ length: targetCols }, () => []);
  const overflowPool: HeaderGridCell[] = [];

  populated.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
  for (const cell of populated) {
    cell.colspan = 1;
    cell.rowspan = 1;
    if (cell.col < targetCols) {
      existingByCol[cell.col].push(cell);
    } else {
      overflowPool.push(cell);
    }
  }

  const colAllocations = Array.from({ length: targetCols }, (_, c) => [...existingByCol[c]]);

  for (let c = targetCols - 1; c > 0; c--) {
    for (let leftCol = 0; leftCol < c; leftCol++) {
      while (
        colAllocations[c].length > targetCapacities[c] &&
        colAllocations[leftCol].length < targetCapacities[leftCol]
      ) {
        const item = colAllocations[c].shift();
        if (item) colAllocations[leftCol].push(item);
      }
    }
  }

  for (let c = 0; c < targetCols - 1; c++) {
    for (let rightCol = c + 1; rightCol < targetCols; rightCol++) {
      if (
        colAllocations[c].length > targetCapacities[c] &&
        colAllocations[rightCol].length < targetCapacities[rightCol]
      ) {
        const count = Math.min(
          colAllocations[c].length - targetCapacities[c],
          targetCapacities[rightCol] - colAllocations[rightCol].length
        );
        const transferred = colAllocations[c].splice(colAllocations[c].length - count, count);
        colAllocations[rightCol].push(...transferred);
      }
    }
  }

  for (let c = 0; c < targetCols; c++) {
    while (colAllocations[c].length < targetCapacities[c] && overflowPool.length > 0) {
      const item = overflowPool.shift();
      if (item) colAllocations[c].push(item);
    }
  }

  const newCells: HeaderGridCell[] = [];
  for (let r = 0; r < targetRows; r++) {
    for (let c = 0; c < targetCols; c++) {
      const item = colAllocations[c][r];
      if (item) {
        newCells.push({
          ...item,
          row: r,
          col: c,
          colspan: 1,
          rowspan: 1,
          empty: false,
          value: getCleanFieldValue(item.value),
        });
      } else {
        newCells.push(makeEmptyCell(r, c));
      }
    }
  }

  next.headerGrid = sortAndNormalizeGrid({
    colsCount: targetCols,
    rowsCount: targetRows,
    cells: newCells,
  });
  syncGridToHeaderFields(next);
  return next;
}
