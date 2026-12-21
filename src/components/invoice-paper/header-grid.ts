import type { ComputedInvoice } from "@/contracts/qrew1/invoices";
import type { ComputedColumn, ComputedHeaderCell } from "@/lib/formula";

export interface HeaderGridCell {
  id: string;
  row: number;
  col: number;
  rowspan: number;
  colspan: number;
  label: string;
  value: string;
  isPlaceholder?: boolean;
}

/**
 * Converts flat `ComputedInvoice["header"]` cells into a dense row-by-row grid
 * preserving `rowspan` and `colspan` without shifting subsequent cells.
 */
export function buildHeaderGridRows(header: ComputedInvoice["header"]): HeaderGridCell[][] {
  const rowCount = Math.max(1, header.rows);
  const colCount = Math.max(1, header.cols);

  const occupied: boolean[][] = Array.from({ length: rowCount }, () =>
    Array.from({ length: colCount }, () => false)
  );
  const startAt = new Map<string, ComputedHeaderCell>();

  for (const cell of header.cells) {
    if (cell.row < 0 || cell.col < 0 || cell.row >= rowCount || cell.col >= colCount) {
      continue;
    }
    const key = `${cell.row}:${cell.col}`;
    if (!startAt.has(key)) {
      startAt.set(key, cell);
    }
  }

  const rows: HeaderGridCell[][] = [];

  for (let r = 0; r < rowCount; r += 1) {
    const rowCells: HeaderGridCell[] = [];
    for (let c = 0; c < colCount; c += 1) {
      if (occupied[r][c]) {
        continue;
      }

      const cell = startAt.get(`${r}:${c}`);
      if (cell) {
        const rowspan = Math.max(1, Math.min(cell.rowspan, rowCount - r));
        const colspan = Math.max(1, Math.min(cell.colspan, colCount - c));

        for (let rr = r; rr < r + rowspan; rr += 1) {
          for (let cc = c; cc < c + colspan; cc += 1) {
            occupied[rr][cc] = true;
          }
        }

        rowCells.push({
          id: cell.id,
          row: r,
          col: c,
          rowspan,
          colspan,
          label: cell.label,
          value: cell.value,
        });
      } else {
        occupied[r][c] = true;
        rowCells.push({
          id: `placeholder-${r}-${c}`,
          row: r,
          col: c,
          rowspan: 1,
          colspan: 1,
          label: "",
          value: "",
          isPlaceholder: true,
        });
      }
    }
    if (rowCells.length > 0) {
      rows.push(rowCells);
    }
  }

  return rows;
}

/**
 * Converts column `width` weights into CSS percentage strings when at least one
 * column defines a positive width.
 */
export function computeColumnWidths(columns: ComputedColumn[]): (string | undefined)[] {
  const hasExplicit = columns.some((col) => col.width !== null && col.width > 0);
  if (!hasExplicit) {
    return columns.map(() => undefined);
  }

  const weights = columns.map((col) => (col.width !== null && col.width > 0 ? col.width : 1));
  const total = weights.reduce((acc, weight) => acc + weight, 0);
  if (total <= 0) {
    return columns.map(() => undefined);
  }

  return weights.map((weight) => `${((weight / total) * 100).toFixed(2)}%`);
}
