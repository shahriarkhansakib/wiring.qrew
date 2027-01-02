import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DataTable, type DataTableColumn, type DataTableProps } from "../DataTable";
import {
  createEmptyFilterState,
  filterDataTableRows,
  listFilterChips,
  nextDataTableSort,
  removeFilterChip,
  toggleExactFilter,
} from "../data-table-engine";

interface Row {
  id: string;
  category: string | null;
  status: string;
}

const columns: DataTableColumn<Row>[] = [
  {
    key: "category",
    header: "Category",
    sortable: true,
    sortValue: (row) => row.category,
    cellFilter: (row) => (row.category ? { value: row.category, label: row.category } : null),
    render: (row) => row.category ?? "—",
  },
  {
    key: "status",
    header: "Status",
    cellFilter: (row) => ({ value: row.status, label: row.status.toUpperCase() }),
    render: (row) => row.status,
  },
];
const rows: Row[] = [
  { id: "1", category: "Fuel", status: "recorded" },
  { id: "2", category: "Fuel station", status: "recorded" },
  { id: "3", category: "Fuel", status: "voided" },
  { id: "4", category: null, status: "recorded" },
];
const fuel = { value: "Fuel", label: "Fuel" };
const voided = { value: "voided", label: "VOIDED" };
const ids = (exactFilters: Record<string, { value: string; label: string }>) =>
  filterDataTableRows(rows, columns, { ...createEmptyFilterState(), exactFilters }).map((r) => r.id);

function render(props: Partial<DataTableProps<Row>> = {}) {
  return renderToStaticMarkup(
    React.createElement(DataTable<Row>, { columns, rows, rowKey: (row: Row) => row.id, ...props })
  );
}

describe("DataTable cell filters", () => {
  describe("happy paths", () => {
    it("keeps only the rows with exactly the clicked value", () => {
      expect(ids({ category: fuel })).toEqual(["1", "3"]);
    });

    it("combines two filters, and removing one chip keeps the other", () => {
      const both = { ...createEmptyFilterState(), exactFilters: { category: fuel, status: voided } };
      expect(filterDataTableRows(rows, columns, both).map((r) => r.id)).toEqual(["3"]);
      const left = removeFilterChip(both, { key: "category", kind: "exact" });
      expect(listFilterChips(left, columns).map((chip) => chip.text)).toEqual(["Status: VOIDED"]);
    });

    it("clears the filter when the same value is clicked again, and replaces it by another", () => {
      const once = toggleExactFilter({}, "category", fuel);
      expect(toggleExactFilter(once, "category", fuel)).toEqual({});
      const other = { value: "Food", label: "Food" };
      expect(toggleExactFilter(once, "category", other)).toEqual({ category: other });
    });

    it("gives each filterable cell a named button for the keyboard", () => {
      expect(render()).toContain('aria-label="Filter Status by RECORDED"');
    });
  });

  describe("edge cases", () => {
    it("offers nothing to click in an empty cell", () => {
      const html = render({ rows: [rows[3]] });
      expect(html.match(/aria-label="Filter /g)).toHaveLength(1);
      expect(html).not.toContain("Filter Category");
    });

    it("keeps the chip of a hidden or removed column", () => {
      const filters = { ...createEmptyFilterState(), exactFilters: { category: fuel } };
      const hidden = columns.map((col) => ({ ...col, defaultVisible: false }));
      expect(listFilterChips(filters, hidden)[0].text).toBe("Category: Fuel");
      expect(listFilterChips(filters, [])[0].text).toBe("Filter: Fuel");
    });

    it("shows the typed column filters as chips too", () => {
      const filters = {
        ...createEmptyFilterState(),
        columnFilters: { category: " fuel ", status: "  " },
        excludeFilters: { category: "station" },
        emptyFilters: { status: true, category: false },
      };
      const chips = listFilterChips(filters, columns);
      expect(chips.map((chip) => chip.text)).toEqual([
        "Category contains “fuel”",
        "Category without “station”",
        "Status is empty",
      ]);
      expect(listFilterChips(chips.reduce(removeFilterChip, filters), columns)).toEqual([]);
    });

    it("steps through ascending, descending and the default order", () => {
      const asc = nextDataTableSort(null, "category");
      const desc = nextDataTableSort(asc, "category");
      expect([asc?.direction, desc?.direction, nextDataTableSort(desc, "category")]).toEqual([
        "asc",
        "desc",
        null,
      ]);
    });

    it("turns the default column around instead of getting stuck on it", () => {
      const fallback = { key: "category", direction: "desc" } as const;
      const asc = nextDataTableSort(fallback, "category", fallback);
      expect(asc).toEqual({ key: "category", direction: "asc" });
      expect(nextDataTableSort(asc, "category", fallback)).toEqual(fallback);
    });
  });

  describe("error cases", () => {
    it("shows the empty state for a value that no row has", () => {
      expect(ids({ category: { value: "Gone", label: "Gone" } })).toEqual([]);
    });

    it("keeps the search and shows the error instead of the rows", () => {
      const html = render({ enableToolbar: true, searchQuery: "fuel", error: "Could not load" });
      expect(html).toContain('value="fuel"');
      expect(html).toContain("Could not load");
      expect(html).not.toContain("<table");
    });
  });
});
