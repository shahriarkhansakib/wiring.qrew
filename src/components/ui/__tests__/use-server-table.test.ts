import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DataTable } from "../DataTable";
import {
  EMPTY_SERVER_TABLE,
  serverTableQuery,
  serverTableReducer,
  useServerTable,
  type DataTableServer,
  type ServerTableSpec,
} from "../use-server-table";

interface Query {
  page: number;
  sort: "created" | "amount";
  order: "asc" | "desc";
  search?: string;
  categoryId?: string;
  from?: string;
  to?: string;
}

const spec: ServerTableSpec<Query> = {
  sort: { amountMinor: "amount" },
  filters: {
    category: (categoryId) => ({ categoryId }),
    spentOn: (day) => ({ from: day, to: day }),
  },
};
const fuel = { value: "cat-1", label: "Fuel" };
const row = { id: "1", category: "Fuel", amountMinor: 500, note: "Night trip" };

function server(patch: Partial<DataTableServer> = {}): DataTableServer {
  return {
    sort: null,
    defaultSort: null,
    filters: {},
    search: "",
    canSort: (key) => key === "amountMinor",
    canFilter: (key) => key === "category",
    onSort: () => {},
    onFilter: () => {},
    onSearch: () => {},
    onClear: () => {},
    onPastEnd: () => {},
    ...patch,
  };
}

function render(props: { server: DataTableServer; totalItems?: number; rows?: (typeof row)[]; error?: string; hasOtherFilters?: boolean }) {
  return renderToStaticMarkup(
    React.createElement(DataTable<typeof row>, {
      columns: [
        {
          key: "category",
          header: "Category",
          filterable: true,
          cellFilter: () => fuel,
          render: (r) => r.category,
        },
        { key: "amountMinor", header: "Amount", render: (r) => r.amountMinor },
        {
          key: "note",
          header: "Note",
          sortable: true,
          cellFilter: (r) => ({ value: r.note, label: r.note }),
          render: (r) => r.note,
        },
      ],
      rows: [row],
      rowKey: (r) => r.id,
      enableToolbar: true,
      ...props,
    })
  );
}

describe("server table", () => {
  describe("happy paths", () => {
    it("sends the sort, the search and every filter as the endpoint's parameters", () => {
      expect(
        serverTableQuery(spec, {
          page: 3,
          search: "port",
          sort: { key: "amountMinor", direction: "desc" },
          filters: { category: fuel, spentOn: { value: "2026-12-01", label: "2026-12-01" } },
        })
      ).toEqual({
        page: 3,
        search: "port",
        sort: "amount",
        order: "desc",
        categoryId: "cat-1",
        from: "2026-12-01",
        to: "2026-12-01",
      });
    });

    it("offers only what the endpoint supports, whatever the column says", () => {
      const html = render({ server: server(), totalItems: 40 });
      expect(html).toContain('aria-label="Sort by Amount"');
      expect(html).not.toContain('aria-label="Sort by Note"');
      expect(html).toContain('aria-label="Filter Category by Fuel"');
      expect(html).not.toContain("Filter Note by");
      expect(html).not.toContain('aria-label="Category column tools"');
    });

    it("counts the whole list, not this page", () => {
      const html = render({ server: server(), totalItems: 40 });
      expect(html).toContain("40 records");
      expect(html).not.toContain("this page");
    });
  });

  describe("edge cases", () => {
    it("goes back to page 1 on every change except turning the page", () => {
      const onPage4 = { ...EMPTY_SERVER_TABLE, page: 4, filters: { category: fuel } };
      const sort = { key: "amountMinor", direction: "asc" } as const;
      for (const action of [
        { type: "sort", sort },
        { type: "search", search: "port" },
        { type: "filter", key: "spentOn", filter: fuel },
        { type: "toggle", key: "category", filter: fuel },
        { type: "clear" },
      ] as const) {
        expect(serverTableReducer(onPage4, action).page, action.type).toBe(1);
      }
      expect(serverTableReducer(onPage4, { type: "page", page: 5 })).toEqual({ ...onPage4, page: 5 });
    });

    it("toggles a clicked value, but keeps one chosen twice in a select", () => {
      const on = { ...EMPTY_SERVER_TABLE, filters: { category: fuel } };
      const action = { key: "category", filter: fuel };
      expect(serverTableReducer(on, { type: "toggle", ...action }).filters).toEqual({});
      expect(serverTableReducer(on, { type: "filter", ...action }).filters).toEqual(on.filters);
    });

    it("clears the search and filters, and keeps the order", () => {
      const sort = { key: "amountMinor", direction: "asc" } as const;
      const state = { page: 2, search: "port", sort, filters: { category: fuel } };
      expect(serverTableReducer(state, { type: "clear" })).toEqual({ ...EMPTY_SERVER_TABLE, sort });
    });

    it("leaves the order to the server when nobody chose one", () => {
      expect(serverTableQuery(spec, EMPTY_SERVER_TABLE)).toEqual({ page: 1 });
    });

    it("falls back to the default order when the chosen sort is no longer possible", () => {
      const sort = { key: "amountMinor", direction: "asc" } as const;
      const state = { ...EMPTY_SERVER_TABLE, sort };
      expect(serverTableQuery({ sort: {} } as ServerTableSpec<Query>, state)).toEqual({ page: 1 });
    });

    it("shows the rows as they come: the search may match a field that is not in the table", () => {
      expect(render({ server: server({ search: "someone else" }), totalItems: 1 })).toContain(
        "Night trip"
      );
    });

    it("starts on page 1 with no filter", () => {
      let list: ReturnType<typeof useServerTable<Query>> | undefined;
      function Probe() {
        list = useServerTable(spec);
        return null;
      }
      renderToStaticMarkup(React.createElement(Probe));
      expect(list?.query).toEqual({ page: 1 });
      expect(list?.filters).toEqual({});
    });
  });

  describe("error cases", () => {
    it("keeps the chips when a filter request fails", () => {
      const html = render({ server: server({ filters: { category: fuel } }), error: "Try again" });
      expect(html).toContain("Category: Fuel");
      expect(html).toContain("Clear all");
      expect(html).toContain("Try again");
    });

    it("offers Clear all when nothing matches", () => {
      const html = render({ server: server({ filters: { category: fuel } }), rows: [], totalItems: 0 });
      expect(html).toContain("No matching records");
      expect(html.match(/Clear all/g)).toHaveLength(2);
      const outside = render({ server: server(), rows: [], totalItems: 0, hasOtherFilters: true });
      expect(outside.match(/Clear all/g)).toHaveLength(1);
    });
  });
});
