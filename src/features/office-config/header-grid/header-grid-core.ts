import { sanitizeToken } from "@/lib/dag-formula-engine";
import type { HeaderGrid, HeaderGridCell, InvoiceTemplate } from "@/lib/types";

let localIdSeq = 0;

export function nextTemplateItemId(prefix: string): string {
  localIdSeq += 1;
  return `${prefix}_${localIdSeq}_${Date.now().toString(36)}`;
}

const ACRONYMS = new Set(["GRT", "NRT", "IMO", "LOA", "ETA", "ETD", "VAT", "ID"]);

export const MAX_GRID_COLS = 5;

export function cloneTemplate(tpl: InvoiceTemplate): InvoiceTemplate {
  return JSON.parse(JSON.stringify(tpl)) as InvoiceTemplate;
}

export function formatFieldLabel(key: string): string {
  const upper = String(key || "").trim().toUpperCase();
  if (!upper) return "Field";
  if (upper === "CLIENTID") return "Client";
  if (ACRONYMS.has(upper)) return upper;

  return upper
    .split("_")
    .filter(Boolean)
    .map((part) => (ACRONYMS.has(part) ? part : part.charAt(0) + part.slice(1).toLowerCase()))
    .join(" ");
}

export function getCleanFieldValue(val?: string | null): string {
  const raw = val ?? "";
  const trimmed = raw.trim();
  if (trimmed === "—" || trimmed === "-" || trimmed === "–") return "";
  return raw;
}

export function sortAndNormalizeGrid(grid: HeaderGrid): HeaderGrid {
  grid.colsCount = Math.max(1, Math.min(MAX_GRID_COLS, grid.colsCount || 2));
  grid.rowsCount = Math.max(1, grid.rowsCount || 1);

  const occupied: boolean[][] = Array.from({ length: grid.rowsCount }, () =>
    Array.from({ length: grid.colsCount }, () => false)
  );

  const validCells: HeaderGridCell[] = [];
  const sortedCandidates = [...(grid.cells || [])].sort((a, b) =>
    a.row !== b.row ? a.row - b.row : a.col - b.col
  );

  for (const rawCell of sortedCandidates) {
    const r = rawCell.row;
    const c = rawCell.col;
    if (r < 0 || c < 0 || r >= grid.rowsCount || c >= grid.colsCount) continue;
    if (occupied[r][c]) continue;

    let rSpan = Math.max(1, Math.min(rawCell.rowspan || 1, grid.rowsCount - r));
    let cSpan = Math.max(1, Math.min(rawCell.colspan || 1, grid.colsCount - c));

    let validSpan = true;
    for (let rr = r; rr < r + rSpan && validSpan; rr++) {
      for (let cc = c; cc < c + cSpan; cc++) {
        if (occupied[rr][cc]) {
          validSpan = false;
          break;
        }
      }
    }
    if (!validSpan) {
      rSpan = 1;
      cSpan = 1;
    }

    for (let rr = r; rr < r + rSpan; rr++) {
      for (let cc = c; cc < c + cSpan; cc++) {
        occupied[rr][cc] = true;
      }
    }

    validCells.push({
      id: rawCell.id || `cell_${r}_${c}_${Date.now().toString(36)}`,
      row: r,
      col: c,
      rowspan: rSpan,
      colspan: cSpan,
      empty: Boolean(rawCell.empty),
      key: rawCell.empty ? "" : rawCell.key || "",
      label: rawCell.empty ? "" : rawCell.label || "",
      value: rawCell.empty ? "" : getCleanFieldValue(rawCell.value),
    });
  }

  for (let r = 0; r < grid.rowsCount; r++) {
    for (let c = 0; c < grid.colsCount; c++) {
      if (!occupied[r][c]) {
        occupied[r][c] = true;
        validCells.push({
          id: `cell_${r}_${c}_empty_${Math.random().toString(36).slice(2, 6)}`,
          row: r,
          col: c,
          rowspan: 1,
          colspan: 1,
          empty: true,
          key: "",
          label: "",
          value: "",
        });
      }
    }
  }

  validCells.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
  grid.cells = validCells;
  return grid;
}

export function ensureHeaderGrid(tpl: InvoiceTemplate): HeaderGrid {
  if (tpl.headerGrid && Array.isArray(tpl.headerGrid.cells) && tpl.headerGrid.cells.length > 0) {
    return sortAndNormalizeGrid(tpl.headerGrid);
  }

  const fields = tpl.headerFields || [];
  const colsCount = 2;
  const rowsCount = Math.max(1, Math.ceil(fields.length / colsCount));
  const cells: HeaderGridCell[] = [];

  for (let i = 0; i < rowsCount * colsCount; i++) {
    const row = Math.floor(i / colsCount);
    const col = i % colsCount;
    const field = fields[i];
    if (field) {
      cells.push({
        id: `cell_${row}_${col}_${field.key || i}`,
        row,
        col,
        rowspan: 1,
        colspan: 1,
        empty: false,
        key: field.key,
        label: field.label || formatFieldLabel(field.key),
        value: getCleanFieldValue(field.value),
      });
    } else {
      cells.push({
        id: `cell_${row}_${col}_empty`,
        row,
        col,
        rowspan: 1,
        colspan: 1,
        empty: true,
        key: "",
        label: "",
        value: "",
      });
    }
  }

  tpl.headerGrid = sortAndNormalizeGrid({ colsCount, rowsCount, cells });
  return tpl.headerGrid;
}

export function syncGridToHeaderFields(tpl: InvoiceTemplate): void {
  const grid = ensureHeaderGrid(tpl);
  const nextFields: Array<{ key: string; label: string; value: string }> = [];
  const seenKeys = new Set<string>();

  const sorted = [...grid.cells].sort((a, b) =>
    a.row !== b.row ? a.row - b.row : a.col - b.col
  );

  for (const cell of sorted) {
    if (cell.empty) continue;
    const key = sanitizeToken(cell.key || cell.label || "", "");
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);

    nextFields.push({
      key,
      label: (cell.label || "").trim() || formatFieldLabel(key),
      value: getCleanFieldValue(cell.value),
    });
  }

  tpl.headerFields = nextFields;
}

export function buildCellMatrix(grid: HeaderGrid): (HeaderGridCell | null)[][] {
  const matrix: (HeaderGridCell | null)[][] = Array.from({ length: grid.rowsCount }, () =>
    Array.from({ length: grid.colsCount }, () => null)
  );

  for (const cell of grid.cells) {
    const rSpan = cell.rowspan || 1;
    const cSpan = cell.colspan || 1;
    for (let rr = cell.row; rr < cell.row + rSpan && rr < grid.rowsCount; rr++) {
      for (let cc = cell.col; cc < cell.col + cSpan && cc < grid.colsCount; cc++) {
        matrix[rr][cc] = cell;
      }
    }
  }

  return matrix;
}
