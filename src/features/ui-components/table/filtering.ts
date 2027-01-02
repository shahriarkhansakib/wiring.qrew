import {
  createEmptyFilterState,
  filterDataTableRows,
  sortDataTableRows,
  type DataTableEngineColumn,
} from "@/components/ui";
import type { ExpenseRecord } from "@/lib/types";
import { getNumericAmount } from "./records";
import type { ColKey, DayGroupNode, HierarchyGroupNode, MonthGroupNode } from "./types";

export interface TableFilterCriteria {
  activeCellFilters: Record<ColKey, string | null>;
  columnFilters: Record<ColKey, string>;
  emptyFilters: Record<ColKey, boolean>;
  searchQuery: string;
}

export const EXPENSE_ENGINE_COLUMNS: readonly DataTableEngineColumn<ExpenseRecord>[] = [
  {
    key: "recordId",
    header: "ID",
    sortable: true,
    filterable: true,
    filterValue: (r) => r.recordId || "",
    sortValue: (r) => r.recordId || "",
  },
  {
    key: "spentBy",
    header: "Spent By",
    sortable: true,
    filterable: true,
    filterValue: (r) => r.spentBy,
    sortValue: (r) => r.spentBy,
  },
  {
    key: "category",
    header: "Category",
    sortable: true,
    filterable: true,
    filterValue: (r) => r.category,
    sortValue: (r) => r.category,
  },
  {
    key: "amount",
    header: "Amount",
    sortable: true,
    filterable: true,
    sortType: "number",
    filterValue: (r) => r.amount,
    sortValue: (r) => getNumericAmount(r),
  },
  {
    key: "date",
    header: "Date",
    sortable: true,
    filterable: true,
    sortType: "date",
    filterValue: (r) => r.date,
    sortValue: (r) => r.date,
  },
  {
    key: "archivedAt",
    header: "Archived At",
    sortable: true,
    filterable: true,
    sortType: "date",
    filterValue: (r) => r.archivedAt || "",
    sortValue: (r) => r.archivedAt || "",
  },
  {
    key: "file",
    header: "File",
    sortable: true,
    filterable: true,
    filterValue: (r) => r.file,
    sortValue: (r) => r.file,
  },
  {
    key: "description",
    header: "Description",
    searchable: true,
    filterValue: (r) => r.description,
  },
];

/** Filters records via the unified `DataTable` engine (exact cell, column, empty-only, and global search). */
export function filterRecords(rows: ExpenseRecord[], criteria: TableFilterCriteria): ExpenseRecord[] {
  return filterDataTableRows(rows, EXPENSE_ENGINE_COLUMNS, {
    ...createEmptyFilterState(),
    exactFilters: Object.fromEntries(
      Object.entries(criteria.activeCellFilters).flatMap(([key, value]) =>
        value ? [[key, { value, label: value }]] : []
      )
    ),
    columnFilters: criteria.columnFilters,
    emptyFilters: criteria.emptyFilters,
    searchQuery: criteria.searchQuery,
  });
}

/** Sorts records via the unified `DataTable` engine while keeping empty values at the end. */
export function sortRecords(
  rows: ExpenseRecord[],
  sortConfig: { col: ColKey; dir: "asc" | "desc" } | null
): ExpenseRecord[] {
  if (!sortConfig || !sortConfig.col) return [...rows];
  return sortDataTableRows(
    rows,
    EXPENSE_ENGINE_COLUMNS,
    { key: sortConfig.col, direction: sortConfig.dir },
    (r) => String(r.recordId || r.id)
  );
}

/** Applies search, empty-filters, and sorting within every group/folder while keeping all groups intact. */
export function applyFiltersAndSortToHierarchy(
  nodes: HierarchyGroupNode[],
  criteria: TableFilterCriteria,
  sortConfig: { col: ColKey; dir: "asc" | "desc" } | null
): HierarchyGroupNode[] {
  const processLeaf = (items: ExpenseRecord[]) => sortRecords(filterRecords(items, criteria), sortConfig);

  return nodes.map((node) => {
    if (node.subGroups) {
      const nextSubGroups: MonthGroupNode[] = node.subGroups.map((sub) => {
        if (sub.subDays) {
          const nextDays: DayGroupNode[] = sub.subDays.map((day) => {
            const nextItems = processLeaf(day.items);
            return {
              ...day,
              recordCount: nextItems.length,
              totalAmount: nextItems.reduce((acc, r) => acc + getNumericAmount(r), 0),
              items: nextItems,
            };
          });
          return {
            ...sub,
            recordCount: nextDays.reduce((acc, d) => acc + d.recordCount, 0),
            totalAmount: nextDays.reduce((acc, d) => acc + d.totalAmount, 0),
            subDays: nextDays,
          };
        }
        const nextItems = processLeaf(sub.items || []);
        return {
          ...sub,
          recordCount: nextItems.length,
          totalAmount: nextItems.reduce((acc, r) => acc + getNumericAmount(r), 0),
          items: nextItems,
        };
      });
      return {
        ...node,
        recordCount: nextSubGroups.reduce((acc, s) => acc + s.recordCount, 0),
        totalAmount: nextSubGroups.reduce((acc, s) => acc + s.totalAmount, 0),
        subGroups: nextSubGroups,
      };
    }

    const nextItems = processLeaf(node.items || []);
    return {
      ...node,
      recordCount: nextItems.length,
      totalAmount: nextItems.reduce((acc, r) => acc + getNumericAmount(r), 0),
      items: nextItems,
    };
  });
}
