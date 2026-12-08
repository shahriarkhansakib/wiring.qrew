import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  DataTable,
  createEmptyFilterState,
  filterDataTableRows,
  hasActiveDataTableFilters,
  isEmptyCellValue,
  processDataTableRows,
  sortDataTableRows,
  splitHighlightSegments,
  type DataTableColumn,
  type DataTableEngineColumn,
} from "../index";

interface SampleRow {
  id: string;
  code: string;
  name: string;
  amount: number | null;
  note: string | null;
}

const SAMPLE_ENGINE_COLS: DataTableEngineColumn<SampleRow>[] = [
  {
    key: "code",
    header: "Code",
    sortable: true,
    filterable: true,
    filterValue: (r) => r.code,
    sortValue: (r) => r.code,
  },
  {
    key: "name",
    header: "Name",
    sortable: true,
    filterable: true,
    filterValue: (r) => r.name,
    sortValue: (r) => r.name,
  },
  {
    key: "amount",
    header: "Amount",
    sortable: true,
    filterable: true,
    sortType: "number",
    filterValue: (r) => r.amount,
    sortValue: (r) => r.amount,
  },
  {
    key: "note",
    header: "Note",
    sortable: true,
    filterable: true,
    filterValue: (r) => r.note,
    sortValue: (r) => r.note,
  },
];

const SAMPLE_ROWS: SampleRow[] = [
  { id: "1", code: "EXP-002", name: "Meghna Port", amount: 500, note: "Customs" },
  { id: "2", code: "EXP-001", name: "Alpha Courier", amount: 150, note: null },
  { id: "3", code: "EXP-010", name: "Chittagong Berth", amount: 1200, note: "Urgent" },
];

describe("DataTable engine & component", () => {
  describe("happy paths", () => {
    it("filters, excludes, sorts, and highlights matching text via pure DataTable engine functions", () => {
      const globalFiltered = filterDataTableRows(SAMPLE_ROWS, SAMPLE_ENGINE_COLS, {
        ...createEmptyFilterState(),
        searchQuery: "port",
      });
      expect(globalFiltered.map((r) => r.id)).toEqual(["1"]);

      const includedAndExcluded = filterDataTableRows(SAMPLE_ROWS, SAMPLE_ENGINE_COLS, {
        ...createEmptyFilterState(),
        columnFilters: { code: "EXP-0" },
        excludeFilters: { name: "Alpha" },
      });
      expect(includedAndExcluded.map((r) => r.id)).toEqual(["1", "3"]);

      const sortedNumericDesc = sortDataTableRows(
        SAMPLE_ROWS,
        SAMPLE_ENGINE_COLS,
        { key: "amount", direction: "desc" },
        (r) => r.id
      );
      expect(sortedNumericDesc.map((r) => r.id)).toEqual(["3", "1", "2"]);

      const naturalSorted = sortDataTableRows(
        SAMPLE_ROWS,
        SAMPLE_ENGINE_COLS,
        { key: "code", direction: "asc" },
        (r) => r.id
      );
      expect(naturalSorted.map((r) => r.code)).toEqual(["EXP-001", "EXP-002", "EXP-010"]);

      const segments = splitHighlightSegments("Port clearance fee", ["clearance", "port"]);
      expect(segments).toEqual([
        { text: "Port", match: true },
        { text: " ", match: false },
        { text: "clearance", match: true },
        { text: " fee", match: false },
      ]);
    });

    it("matches exact cell values via exactFilters and detects active filters with rowKey tiebreak", () => {
      expect(hasActiveDataTableFilters(createEmptyFilterState())).toBe(false);
      expect(
        hasActiveDataTableFilters({
          ...createEmptyFilterState(),
          excludeFilters: { name: "Alpha" },
        })
      ).toBe(true);
      expect(
        hasActiveDataTableFilters({
          ...createEmptyFilterState(),
          exactFilters: { code: "EXP-001" },
        })
      ).toBe(true);

      const exactMatched = filterDataTableRows(
        [
          { id: "1", code: "EXP-001", name: "One", amount: 10, note: null },
          { id: "2", code: "EXP-0010", name: "Ten", amount: 20, note: null },
        ],
        SAMPLE_ENGINE_COLS,
        {
          ...createEmptyFilterState(),
          exactFilters: { code: "EXP-001" },
        }
      );
      expect(exactMatched.map((r) => r.id)).toEqual(["1"]);

      const tiedRows: SampleRow[] = [
        { id: "row-b", code: "SAME", name: "Beta", amount: 100, note: "ok" },
        { id: "row-a", code: "SAME", name: "Alpha", amount: 100, note: "ok" },
      ];
      const ascTied = sortDataTableRows(
        tiedRows,
        SAMPLE_ENGINE_COLS,
        { key: "code", direction: "asc" },
        (r) => r.id
      );
      expect(ascTied.map((r) => r.id)).toEqual(["row-a", "row-b"]);
    });

    it("renders DataTable toolbar, keyboard-accessible rows, header controls, skeletons, and empty state", () => {
      const columns: DataTableColumn<{ id: string; name: string }>[] = [
        {
          key: "name",
          header: "Name",
          sortable: true,
          filterable: true,
          filterValue: (row) => row.name,
          sortValue: (row) => row.name,
          render: (row, ctx) => ctx.highlight(row.name),
        },
      ];

      const populated = renderToStaticMarkup(
        React.createElement(DataTable<{ id: string; name: string }>, {
          columns,
          rows: [{ id: "1", name: "MV Meghna" }],
          rowKey: (r) => r.id,
          enableToolbar: true,
          searchQuery: "Meghna",
          onSearchChange: () => {},
          onRowClick: () => {},
          sortKey: "name",
          sortDirection: "asc",
          onSort: () => {},
        })
      );
      expect(populated).toContain("<mark");
      expect(populated).toContain("Meghna");
      expect(populated).toContain('tabindex="0"');
      expect(populated).toContain('role="button"');
      expect(populated).toContain('aria-label="Search Name"');
      expect(populated).toContain('aria-label="Filter empty Name"');
      expect(populated).toContain("Reset Filters");
      expect(populated).toContain("↑");

      const loading = renderToStaticMarkup(
        React.createElement(DataTable<{ id: string; name: string }>, {
          columns,
          rows: [],
          rowKey: (r) => r.id,
          isLoading: true,
          skeletonRows: 2,
        })
      );
      expect(loading).toContain('aria-hidden="true"');

      const empty = renderToStaticMarkup(
        React.createElement(DataTable<{ id: string; name: string }>, {
          columns,
          rows: [],
          rowKey: (r) => r.id,
          emptyTitle: "Nothing here",
          emptyDescription: "Add a record",
        })
      );
      expect(empty).toContain("Nothing here");
    });
  });

  describe("edge cases", () => {
    it("keeps empty cells last on asc/desc sort and supports empty-only column filtering", () => {
      expect(isEmptyCellValue(null)).toBe(true);
      expect(isEmptyCellValue("—")).toBe(true);
      expect(isEmptyCellValue("N/A")).toBe(true);
      expect(isEmptyCellValue(0)).toBe(false);
      expect(isEmptyCellValue(false)).toBe(false);

      const emptyRows = filterDataTableRows(SAMPLE_ROWS, SAMPLE_ENGINE_COLS, {
        ...createEmptyFilterState(),
        emptyFilters: { note: true },
      });
      expect(emptyRows.map((r) => r.id)).toEqual(["2"]);

      const asc = processDataTableRows(
        SAMPLE_ROWS,
        SAMPLE_ENGINE_COLS,
        createEmptyFilterState(),
        { key: "note", direction: "asc" },
        (r) => r.id
      );
      expect(asc.at(-1)?.id).toBe("2");

      const desc = processDataTableRows(
        SAMPLE_ROWS,
        SAMPLE_ENGINE_COLS,
        createEmptyFilterState(),
        { key: "note", direction: "desc" },
        (r) => r.id
      );
      expect(desc.at(-1)?.id).toBe("2");
    });
  });
});
