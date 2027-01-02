"use client";

import { useEffect, useMemo, useReducer, useState } from "react";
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

export type ServerTableAction =
  | { type: "page"; page: number }
  | { type: "sort"; sort: DataTableSortState | null }
  | { type: "search"; search: string }
  /** Sets or clears a filter. */
  | { type: "filter"; key: string; filter: DataTableCellFilter | null }
  /** As `filter`, but the value it already has clears it. */
  | { type: "toggle"; key: string; filter: DataTableCellFilter | null }
  | { type: "clear" };

/** Everything but turning the page goes back to page 1. */
export function serverTableReducer(
  state: ServerTableState,
  action: ServerTableAction
): ServerTableState {
  switch (action.type) {
    case "page":
      return { ...state, page: action.page };
    case "sort":
      return { ...state, page: 1, sort: action.sort };
    case "search":
      return { ...state, page: 1, search: action.search };
    case "filter": {
      const cleared = toggleExactFilter(state.filters, action.key, null);
      const filters = action.filter ? { ...cleared, [action.key]: action.filter } : cleared;
      return { ...state, page: 1, filters };
    }
    case "toggle": {
      const filters = toggleExactFilter(state.filters, action.key, action.filter);
      return { ...state, page: 1, filters };
    }
    case "clear":
      return { ...state, page: 1, search: "", filters: {} };
  }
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
  /** The page shown no longer exists, for example after its last row was approved away. */
  readonly onPastEnd: () => void;
}

/**
 * Page, search, sort and filters of a list that the server pages. Send `query` to the endpoint and
 * give `server` to `DataTable`. Any change goes back to page 1.
 */
export function useServerTable<Query extends { sort: string }>(spec: ServerTableSpec<Query>) {
  const [state, dispatch] = useReducer(serverTableReducer, EMPTY_SERVER_TABLE);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    const search = searchText.trim();
    if (search === state.search) return;
    const timer = setTimeout(() => dispatch({ type: "search", search }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchText, state.search]);

  const query = useMemo(() => serverTableQuery(spec, state), [spec, state]);

  const server: DataTableServer = {
    sort: state.sort && spec.sort[state.sort.key] ? state.sort : (spec.defaultSort ?? null),
    defaultSort: spec.defaultSort ?? null,
    filters: state.filters,
    search: searchText,
    canSort: (key) => Boolean(spec.sort[key]),
    canFilter: (key) => Boolean(spec.filters?.[key]),
    onSort: (sort) => dispatch({ type: "sort", sort }),
    onFilter: (key, filter) => dispatch({ type: "toggle", key, filter }),
    onSearch: (text) => setSearchText(text.slice(0, MAX_SEARCH)),
    onClear: () => {
      setSearchText("");
      dispatch({ type: "clear" });
    },
    onPastEnd: () => dispatch({ type: "page", page: 1 }),
  };

  return {
    query,
    server,
    page: state.page,
    setPage: (page: number) => dispatch({ type: "page", page }),
    /** What a column is filtered by, for a control outside the table that shares it. */
    filters: state.filters,
    filterValue: (key: string) => state.filters[key]?.value ?? "",
    setFilter: (key: string, filter: DataTableCellFilter | null) =>
      dispatch({ type: "filter", key, filter }),
  };
}
