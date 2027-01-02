export type DataTableSortDirection = "asc" | "desc";

export interface DataTableSortState {
  key: string;
  direction: DataTableSortDirection;
}

/** What clicking a cell filters by: rows with the same `value`. `label` is how people read it. */
export interface DataTableCellFilter {
  value: string;
  label: string;
}

export interface DataTableFilterState {
  searchQuery: string;
  /** By column key. */
  exactFilters?: Readonly<Record<string, DataTableCellFilter>>;
  columnFilters: Record<string, string>;
  excludeFilters: Record<string, string>;
  emptyFilters: Record<string, boolean>;
}

export interface DataTableEngineColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  filterable?: boolean;
  searchable?: boolean;
  hideable?: boolean;
  defaultVisible?: boolean;
  sortType?: "string" | "number" | "date";
  filterValue?: (row: T) => string | number | boolean | null | undefined;
  sortValue?: (row: T) => string | number | Date | null | undefined;
  /**
   * Lets people click the cell to see only rows with its value; `null` for an empty cell. For
   * values that repeat (a status, a category), not for ones that are unique to a row.
   */
  cellFilter?: (row: T) => DataTableCellFilter | null;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

const EMPTY_PLACEHOLDERS = new Set(["", "-", "—", "n/a", "none"]);

/** True when a cell value is nullish or a blank/placeholder string. */
export function isEmptyCellValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "boolean" || typeof value === "number") return false;
  if (value instanceof Date) return Number.isNaN(value.getTime());
  return EMPTY_PLACEHOLDERS.has(String(value).trim().toLowerCase());
}

/** Extracts a normalized text representation for search and column filtering. */
export function getDataTableCellText<T>(row: T, col: DataTableEngineColumn<T>): string {
  const raw = col.filterValue
    ? col.filterValue(row)
    : col.sortValue
      ? col.sortValue(row)
      : (row as Record<string, unknown>)[col.key];
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? "" : raw.toISOString();
  return String(raw).trim();
}

function getRawColumnValue<T>(row: T, col: DataTableEngineColumn<T>): unknown {
  if (col.filterValue) return col.filterValue(row);
  if (col.sortValue) return col.sortValue(row);
  return (row as Record<string, unknown>)[col.key];
}

export function createEmptyFilterState(): DataTableFilterState {
  return {
    searchQuery: "",
    columnFilters: {},
    excludeFilters: {},
    emptyFilters: {},
  };
}

export function hasActiveDataTableFilters(filters: DataTableFilterState): boolean {
  if (filters.searchQuery.trim().length > 0) return true;
  if (Object.keys(filters.exactFilters ?? {}).length > 0) return true;
  if (Object.values(filters.columnFilters).some((v) => v.trim().length > 0)) return true;
  if (Object.values(filters.excludeFilters).some((v) => v.trim().length > 0)) return true;
  if (Object.values(filters.emptyFilters).some(Boolean)) return true;
  return false;
}

/** Pure filter pipeline supporting global search, exact cell filters, per-column include/exclude, and empty-only filters. */
export function filterDataTableRows<T>(
  rows: readonly T[],
  columns: readonly DataTableEngineColumn<T>[],
  filters: DataTableFilterState
): T[] {
  const globalQuery = filters.searchQuery.trim().toLowerCase();
  const searchableCols = columns.filter(
    (col) => col.searchable !== false && (Boolean(col.filterValue) || Boolean(col.sortValue))
  );

  return rows.filter((row) => {
    for (const col of columns) {
      const exact = filters.exactFilters?.[col.key];
      if (exact) {
        const value = col.cellFilter
          ? col.cellFilter(row)?.value
          : String(getRawColumnValue(row, col) ?? "");
        if (value !== exact.value) return false;
      }

      if (filters.emptyFilters[col.key]) {
        if (!isEmptyCellValue(getRawColumnValue(row, col))) return false;
      }

      const includeQuery = filters.columnFilters[col.key]?.trim().toLowerCase() ?? "";
      if (includeQuery) {
        const text = getDataTableCellText(row, col).toLowerCase();
        if (!text.includes(includeQuery)) return false;
      }

      const excludeQuery = filters.excludeFilters[col.key]?.trim().toLowerCase() ?? "";
      if (excludeQuery) {
        const text = getDataTableCellText(row, col).toLowerCase();
        if (text.includes(excludeQuery)) return false;
      }
    }

    if (globalQuery) {
      const colsToCheck = searchableCols.length > 0 ? searchableCols : columns;
      const matched = colsToCheck.some((col) =>
        getDataTableCellText(row, col).toLowerCase().includes(globalQuery)
      );
      if (!matched) return false;
    }

    return true;
  });
}

function compareValues(
  a: unknown,
  b: unknown,
  direction: DataTableSortDirection,
  sortType?: "string" | "number" | "date"
): number {
  const emptyA = isEmptyCellValue(a);
  const emptyB = isEmptyCellValue(b);
  if (emptyA && !emptyB) return 1;
  if (!emptyA && emptyB) return -1;
  if (emptyA && emptyB) return 0;

  let diff = 0;
  if (sortType === "number" || (typeof a === "number" && typeof b === "number")) {
    const numA = typeof a === "number" ? a : Number(String(a).replace(/[^0-9.-]/g, ""));
    const numB = typeof b === "number" ? b : Number(String(b).replace(/[^0-9.-]/g, ""));
    diff = (Number.isFinite(numA) ? numA : 0) - (Number.isFinite(numB) ? numB : 0);
  } else if (sortType === "date" || (a instanceof Date && b instanceof Date)) {
    const timeA = a instanceof Date ? a.getTime() : Date.parse(String(a));
    const timeB = b instanceof Date ? b.getTime() : Date.parse(String(b));
    diff = (Number.isFinite(timeA) ? timeA : 0) - (Number.isFinite(timeB) ? timeB : 0);
  } else {
    diff = String(a)
      .trim()
      .toLowerCase()
      .localeCompare(String(b).trim().toLowerCase(), undefined, {
        numeric: true,
        sensitivity: "base",
      });
  }

  return direction === "asc" ? diff : -diff;
}

/** Pure deterministic sort that keeps empty values last and breaks ties by rowKey. */
export function sortDataTableRows<T>(
  rows: readonly T[],
  columns: readonly DataTableEngineColumn<T>[],
  sort: DataTableSortState | null,
  rowKey?: (row: T) => string
): T[] {
  if (!sort) return [...rows];
  const col = columns.find((c) => c.key === sort.key);
  if (!col) return [...rows];

  return [...rows].sort((a, b) => {
    const valA = col.sortValue ? col.sortValue(a) : getRawColumnValue(a, col);
    const valB = col.sortValue ? col.sortValue(b) : getRawColumnValue(b, col);
    const diff = compareValues(valA, valB, sort.direction, col.sortType);
    if (diff !== 0 || !rowKey) return diff;
    const keyA = rowKey(a);
    const keyB = rowKey(b);
    return sort.direction === "asc"
      ? keyA.localeCompare(keyB)
      : keyB.localeCompare(keyA);
  });
}

/** Runs filtering followed by deterministic sorting. */
export function processDataTableRows<T>(
  rows: readonly T[],
  columns: readonly DataTableEngineColumn<T>[],
  filters: DataTableFilterState,
  sort: DataTableSortState | null,
  rowKey?: (row: T) => string
): T[] {
  const filtered = filterDataTableRows(rows, columns, filters);
  return sortDataTableRows(filtered, columns, sort, rowKey);
}

/** Splits text into highlighted and plain segments for active search/column filter queries. */
export function splitHighlightSegments(
  text: string,
  queries: readonly string[]
): HighlightSegment[] {
  if (!text) return [];
  const valid = Array.from(
    new Set(
      queries
        .map((q) => q.trim())
        .filter((q) => q.length > 0)
        .sort((a, b) => b.length - a.length)
    )
  );
  if (valid.length === 0) return [{ text, match: false }];

  const escaped = valid.map((q) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const regex = new RegExp(`(${escaped})`, "gi");
  return text
    .split(regex)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      match: valid.some((q) => q.toLowerCase() === part.toLowerCase()),
    }));
}

/** The count beside the search box: "1 record", "Showing 2 of 25", "25 records on this page". */
export function formatDataTableCount(
  visible: number,
  total: number,
  isFiltered: boolean,
  pageOnly: boolean
): string {
  const count = isFiltered
    ? `Showing ${visible} of ${total}`
    : `${total} ${total === 1 ? "record" : "records"}`;
  return pageOnly ? `${count} on this page` : count;
}

/** The next order when a header is clicked: ascending, descending, then back to the default. */
export function nextDataTableSort(
  current: DataTableSortState | null,
  key: string,
  defaultSort: DataTableSortState | null = null
): DataTableSortState | null {
  if (current?.key !== key) return { key, direction: "asc" };
  const flipped = { key, direction: current.direction === "asc" ? "desc" : "asc" } as const;
  // Back to the default would change nothing here, so the click turns the order around.
  if (defaultSort?.key === key) return flipped;
  return current.direction === "asc" ? flipped : defaultSort;
}

export interface DataTableFilterChip {
  key: string;
  kind: "exact" | "include" | "exclude" | "empty";
  text: string;
}

/** One removable chip per active column filter, also for a column that is hidden or gone. */
export function listFilterChips(
  filters: DataTableFilterState,
  columns: readonly { key: string; header: string }[]
): DataTableFilterChip[] {
  const header = (key: string) => columns.find((col) => col.key === key)?.header ?? "Filter";
  const typed = (values: Record<string, string>) =>
    Object.entries(values).filter(([, value]) => value.trim().length > 0);
  return [
    ...Object.entries(filters.exactFilters ?? {}).map(([key, { label }]) => ({
      key,
      kind: "exact" as const,
      text: `${header(key)}: ${label}`,
    })),
    ...typed(filters.columnFilters).map(([key, value]) => ({
      key,
      kind: "include" as const,
      text: `${header(key)} contains “${value.trim()}”`,
    })),
    ...typed(filters.excludeFilters).map(([key, value]) => ({
      key,
      kind: "exclude" as const,
      text: `${header(key)} without “${value.trim()}”`,
    })),
    ...Object.entries(filters.emptyFilters)
      .filter(([, active]) => active)
      .map(([key]) => ({ key, kind: "empty" as const, text: `${header(key)} is empty` })),
  ];
}

/** Sets an exact filter, or clears it when it is `null` or the same value again. */
export function toggleExactFilter(
  filters: Readonly<Record<string, DataTableCellFilter>>,
  key: string,
  filter: DataTableCellFilter | null
): Record<string, DataTableCellFilter> {
  const next = { ...filters };
  if (!filter || next[key]?.value === filter.value) delete next[key];
  else next[key] = filter;
  return next;
}

/** Takes one chip's filter away and keeps the others. */
export function removeFilterChip(
  filters: DataTableFilterState,
  { key, kind }: Pick<DataTableFilterChip, "key" | "kind">
): DataTableFilterState {
  switch (kind) {
    case "exact":
      return { ...filters, exactFilters: toggleExactFilter(filters.exactFilters ?? {}, key, null) };
    case "include":
      return { ...filters, columnFilters: { ...filters.columnFilters, [key]: "" } };
    case "exclude":
      return { ...filters, excludeFilters: { ...filters.excludeFilters, [key]: "" } };
    case "empty":
      return { ...filters, emptyFilters: { ...filters.emptyFilters, [key]: false } };
  }
}
