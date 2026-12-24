import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DataTable, type DataTableColumn, type DataTableProps } from "../DataTable";
import { formatDataTableCount } from "../data-table-engine";

interface Row {
  id: string;
  name: string;
}

const columns: DataTableColumn<Row>[] = [
  {
    key: "name",
    header: "Name",
    sortable: true,
    filterable: true,
    filterValue: (row) => row.name,
    sortValue: (row) => row.name,
    render: (row) => row.name,
  },
  { key: "actions", header: "Actions", render: () => "Void" },
];

function render(props: Partial<DataTableProps<Row>> = {}) {
  return renderToStaticMarkup(
    React.createElement(DataTable<Row>, {
      columns,
      rows: [{ id: "1", name: "Port dues" }],
      rowKey: (row: Row) => row.id,
      enableToolbar: true,
      ...props,
    })
  );
}

describe("DataTable header tools", () => {
  describe("happy paths", () => {
    it("gives a column one tools button, named after the column", () => {
      const html = render();
      expect(html.match(/aria-label="[^"]*column tools[^"]*"/g)).toEqual([
        'aria-label="Name column tools"',
      ]);
    });

    it("counts records in plain words", () => {
      expect(formatDataTableCount(1, 1, false, false)).toBe("1 record");
      expect(formatDataTableCount(4, 4, false, false)).toBe("4 records");
      expect(formatDataTableCount(2, 25, true, false)).toBe("Showing 2 of 25");
    });
  });

  describe("edge cases", () => {
    it("says that sorting and counts cover this page only when the list has more pages", () => {
      const html = render({ pageOnly: true });
      expect(html).toContain("Sort this page");
      expect(html).toContain("1 record on this page");
      expect(formatDataTableCount(2, 25, true, true)).toBe("Showing 2 of 25 on this page");
    });

    it("drops that wording when all rows are loaded", () => {
      expect(render()).not.toContain("this page");
    });

    it("shows a sorted column in the header without opening the menu", () => {
      expect(render({ defaultSort: { key: "name", direction: "desc" } })).toMatch(
        /aria-sort="descending".*↓/
      );
    });
  });

  describe("error cases", () => {
    it("offers a reset when a search matches nothing", () => {
      const html = render({ searchQuery: "nothing like this" });
      expect(html).toContain("No matching records");
      expect(html).toContain("Reset Filters");
    });

    it("counts zero as zero records", () => {
      expect(formatDataTableCount(0, 0, false, false)).toBe("0 records");
    });
  });
});
