"use client";

import { useEffect, useMemo, useState } from "react";
import {
  toggleExactFilter,
  type DataTableCellFilter,
  type DataTableSortState,
} from "./data-table-engine";

/** The longest search text Qrew takes. */
const MAX_SEARCH = 100;
const SEARCH_DELAY_MS = 300;

/**
 * What a list endpoint can do, by column key. A column that is not listed has no sort or filter in
 * the table, so every tool on screen covers the whole list.
 */
export interface ServerTableSpec<Query extends { sort: string }> {
  /** The endpoint's sort key. */
  readonly sort: Readonly<Record<string, Query["sort"]>>;
  /** The query parameters for a clicked value. */
  readonly filters?: Readonly<Record<string, (value: string) => Partial<Query>>>;
  /** The order without a choice. Needed only when its column should show the arrow. */
  readonly defaultSort?: DataTableSortState;
}

export interface ServerTableState {
  readonly page: number;
  readonly search: string;
  readonly sort: DataTableSortState | null;
  readonly filters: Readonly<Record<string, DataTableCellFilter>>;
}

export const EMPTY_SERVER_TABLE: ServerTableState = { page: 1, search: "", sort: null, filters: {} };

/** The sort and filters as the endpoint's query parameters. */
export function serverTableQuery<Query extends { sort: string }>(
  spec: ServerTableSpec<Query>,
  state: ServerTableState
): Partial<Query> {
  const sort = state.sort && spec.sort[state.sort.key] ? state.sort : (spec.defaultSort ?? null);
  const query: Record<string, unknown> = { page: state.page };
  if (sort) {
    query.sort = spec.sort[sort.key];
    query.order = sort.direction;
  }
  if (state.search) query.search = state.search;
  for (const [key, { value }] of Object.entries(state.filters)) {
    Object.assign(query, spec.filters?.[key]?.(value));
  }
  return query as Partial<Query>;
}

/** What `DataTable` needs to sort, search and filter through the server. */
export interface DataTableServer {
  readonly sort: DataTableSortState | null;
  readonly defaultSort: DataTableSortState | null;
  readonly filters: Readonly<Record<string, DataTableCellFilter>>;
  readonly search: string;
  readonly canSort: (key: string) => boolean;
  readonly canFilter: (key: string) => boolean;
  readonly onSort: (next: DataTableSortState | null) => void;
  /** The same value again clears it. */
  readonly onFilter: (key: string, filter: DataTableCellFilter | null) => void;
  readonly onSearch: (text: string) => void;
  readonly onClear: () => void;
}

/**
 * Page, search, sort and filters of a list that the server pages. Send `query` to the endpoint and
 * give `server` to `DataTable`. Any change goes back to page 1.
 */
export function useServerTable<Query extends { sort: string }>(spec: ServerTableSpec<Query>) {
  const [state, setState] = useState(EMPTY_SERVER_TABLE);
  const [searchText, setSearchText] = useState("");
  const change = (patch: Partial<ServerTableState>) =>
    setState((prev) => ({ ...prev, page: 1, ...patch }));

  useEffect(() => {
    const search = searchText.trim();
    if (search === state.search) return;
    const timer = setTimeout(
      () => setState((prev) => ({ ...prev, page: 1, search })),
      SEARCH_DELAY_MS
    );
    return () => clearTimeout(timer);
  }, [searchText, state.search]);

  const query = useMemo(() => serverTableQuery(spec, state), [spec, state]);

  const setFilter = (key: string, filter: DataTableCellFilter | null) =>
    setState((prev) => {
      const filters = { ...prev.filters };
      if (filter) filters[key] = filter;
      else delete filters[key];
      return { ...prev, page: 1, filters };
    });

  const server: DataTableServer = {
    sort: state.sort && spec.sort[state.sort.key] ? state.sort : (spec.defaultSort ?? null),
    defaultSort: spec.defaultSort ?? null,
    filters: state.filters,
    search: searchText,
    canSort: (key) => Boolean(spec.sort[key]),
    canFilter: (key) => Boolean(spec.filters?.[key]),
    onSort: (sort) => change({ sort }),
    onFilter: (key, filter) =>
      setState((prev) => ({
        ...prev,
        page: 1,
        filters: toggleExactFilter(prev.filters, key, filter),
      })),
    onSearch: (text) => setSearchText(text.slice(0, MAX_SEARCH)),
    onClear: () => {
      setSearchText("");
      change({ search: "", filters: {} });
    },
  };

  return {
    query,
    server,
    page: state.page,
    setPage: (page: number) => setState((prev) => ({ ...prev, page })),
    /** The value a column is filtered by, for a control outside the table that shares it. */
    filterValue: (key: string) => state.filters[key]?.value ?? "",
    setFilter,
    isFiltered: Boolean(state.search) || Object.keys(state.filters).length > 0,
  };
}
