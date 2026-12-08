import type { ExpenseRecord } from "@/lib/types";
import { getNumericAmount, isEmptyValue } from "./records";
import type { ColKey, DayGroupNode, HierarchyGroupNode, MonthGroupNode } from "./types";

export interface TableFilterCriteria {
  activeCellFilters: Record<ColKey, string | null>;
  columnFilters: Record<ColKey, string>;
  emptyFilters: Record<ColKey, boolean>;
  searchQuery: string;
}

/** Filters records by cell exact filters, header column searches, header empty toggles, and global search. */
export function filterRecords(rows: ExpenseRecord[], criteria: TableFilterCriteria): ExpenseRecord[] {
  const { activeCellFilters, columnFilters, emptyFilters, searchQuery } = criteria;
  let result = rows;

  (Object.keys(activeCellFilters) as ColKey[]).forEach((col) => {
    const target = activeCellFilters[col];
    if (target) {
      result = result.filter((r) => (r[col] || "") === target);
    }
  });

  (Object.keys(columnFilters) as ColKey[]).forEach((col) => {
    const q = columnFilters[col]?.trim().toLowerCase();
    if (q) {
      result = result.filter((item) => String(item[col] || "").toLowerCase().includes(q));
    }
  });

  (Object.keys(emptyFilters) as ColKey[]).forEach((col) => {
    if (emptyFilters[col]) {
      result = result.filter((item) => isEmptyValue(item[col]));
    }
  });

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    result = result.filter(
      (item) =>
        (item.recordId || "").toLowerCase().includes(q) ||
        item.spentBy.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.amount.toLowerCase().includes(q) ||
        item.date.toLowerCase().includes(q) ||
        String(item.archivedAt || "").toLowerCase().includes(q) ||
        item.file.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }

  return result;
}

/** Sorts records using the active SortConfig while placing empty values at the end. */
export function sortRecords(
  rows: ExpenseRecord[],
  sortConfig: { col: ColKey; dir: "asc" | "desc" } | null
): ExpenseRecord[] {
  if (!sortConfig || !sortConfig.col) return [...rows];
  const { col, dir } = sortConfig;
  return [...rows].sort((a, b) => {
    const valA = a[col];
    const valB = b[col];
    const emptyA = isEmptyValue(valA);
    const emptyB = isEmptyValue(valB);

    if (emptyA && !emptyB) return 1;
    if (!emptyA && emptyB) return -1;
    if (emptyA && emptyB) return 0;

    let diff = 0;
    if (col === "amount") {
      diff = dir === "asc" ? getNumericAmount(a) - getNumericAmount(b) : getNumericAmount(b) - getNumericAmount(a);
    } else if (col === "date" || col === "archivedAt") {
      const timeA = new Date(String(valA || "")).getTime() || 0;
      const timeB = new Date(String(valB || "")).getTime() || 0;
      diff = dir === "asc" ? timeA - timeB : timeB - timeA;
    } else {
      const strA = String(valA || "").trim().toLowerCase();
      const strB = String(valB || "").trim().toLowerCase();
      diff =
        dir === "asc"
          ? strA.localeCompare(strB, undefined, { numeric: true, sensitivity: "base" })
          : strB.localeCompare(strA, undefined, { numeric: true, sensitivity: "base" });
    }

    if (diff !== 0) return diff;
    const idA = String(a.recordId || a.id);
    const idB = String(b.recordId || b.id);
    return dir === "asc" ? idA.localeCompare(idB) : idB.localeCompare(idA);
  });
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
