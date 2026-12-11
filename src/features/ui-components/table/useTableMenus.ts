"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DetailsModalEntry, ExpenseRecord } from "@/lib/types";
import { computeFloatingMenuVars } from "./table-helpers";
import {
  SORT_ROW_GROUPS,
  type AllColKey,
  type ColKey,
  type SortMenuEntry,
  type SortRowGroup,
} from "./types";

/** Manages floating menus, header search popovers, details modal state, and outside-click dismissal. */
export function useTableMenus({
  expenses,
  currentTab,
  columnOrder,
  columnFilters,
  activeCellFilters,
  viewWrapRef,
  justDraggedRef,
  setOpenHeaderSearch,
}: {
  expenses: ExpenseRecord[];
  currentTab: "active" | "archived";
  columnOrder: AllColKey[];
  columnFilters: Record<ColKey, string>;
  activeCellFilters: Record<ColKey, string | null>;
  viewWrapRef: React.RefObject<HTMLDivElement | null>;
  justDraggedRef: React.RefObject<boolean>;
  setOpenHeaderSearch: React.Dispatch<React.SetStateAction<Record<ColKey, boolean>>>;
}) {
  const [groupByMenuOpen, setGroupByMenuOpen] = useState(false);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [sortMenuState, setSortMenuState] = useState<{
    open: boolean;
    focusCol: ColKey | null;
    anchorKey: string | null;
    menuVars: Record<string, string>;
  }>({ open: false, focusCol: null, anchorKey: null, menuVars: {} });
  const [colFilterMenuState, setColFilterMenuState] = useState<{
    open: boolean;
    col: ColKey | null;
    menuVars: Record<string, string>;
  }>({ open: false, col: null, menuVars: {} });
  const [detailsModalData, setDetailsModalData] = useState<DetailsModalEntry | null>(null);

  const groupByWrapRef = useRef<HTMLDivElement | null>(null);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const colFilterMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (viewWrapRef.current && !viewWrapRef.current.contains(target) && !justDraggedRef.current) {
        setViewMenuOpen(false);
      }
      if (groupByWrapRef.current && !groupByWrapRef.current.contains(target)) {
        setGroupByMenuOpen(false);
      }
      if (sortMenuState.open) {
        const insideSortMenu = sortMenuRef.current?.contains(target);
        const insideSortBtn = target.closest("[data-th-sort-trigger]");
        if (!insideSortMenu && !insideSortBtn) {
          setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
        }
      }
      if (colFilterMenuState.open) {
        const insideColFilterMenu = colFilterMenuRef.current?.contains(target);
        const insideSearchContainer = colFilterMenuState.col
          ? target.closest(`[data-th-search-container="${colFilterMenuState.col}"]`)
          : null;
        if (!insideColFilterMenu && !insideSearchContainer) {
          setColFilterMenuState((prev) => ({ ...prev, open: false, col: null }));
        }
      }
      setOpenHeaderSearch((prev) => {
        let changed = false;
        const next = { ...prev };
        (Object.keys(prev) as ColKey[]).forEach((col) => {
          if (prev[col] && !columnFilters[col]?.trim()) {
            const clickedContainer = target.closest(`[data-th-search-container="${col}"]`);
            const insideFilterMenu =
              colFilterMenuState.open &&
              colFilterMenuState.col === col &&
              colFilterMenuRef.current?.contains(target);
            if (!clickedContainer && !insideFilterMenu) {
              next[col] = false;
              changed = true;
            }
          }
        });
        return changed ? next : prev;
      });
    };

    const onScrollOrResize = () => {
      setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
      setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDetailsModalData(null);
        setViewMenuOpen(false);
        setGroupByMenuOpen(false);
        setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
        setColFilterMenuState((prev) => ({ ...prev, open: false, col: null }));
      }
    };

    document.addEventListener("click", onDocClick);
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("click", onDocClick);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [
    columnFilters,
    sortMenuState.open,
    colFilterMenuState.open,
    colFilterMenuState.col,
    viewWrapRef,
    justDraggedRef,
    setOpenHeaderSearch,
  ]);

  const openColFilterMenu = useCallback((col: ColKey, anchorEl: HTMLElement) => {
    const thEl = (anchorEl.closest("th") as HTMLElement | null) || anchorEl;
    const menuWidth = Math.max(
      195,
      Math.min(240, Math.round(thEl.getBoundingClientRect().width) + 20),
    );
    const menuVars = computeFloatingMenuVars(
      thEl.getBoundingClientRect(),
      { width: window.innerWidth, height: window.innerHeight },
      menuWidth,
    );
    setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
    setViewMenuOpen(false);
    setGroupByMenuOpen(false);
    setColFilterMenuState({ open: true, col, menuVars });
  }, []);

  const openSortMenu = useCallback(
    (anchorEl: HTMLElement, focusCol: ColKey | null, anchorKey: string) => {
      if (sortMenuState.open && sortMenuState.anchorKey === anchorKey) {
        setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
        return;
      }
      const menuVars = computeFloatingMenuVars(
        anchorEl.getBoundingClientRect(),
        { width: window.innerWidth, height: window.innerHeight },
        312,
      );
      setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
      setViewMenuOpen(false);
      setGroupByMenuOpen(false);
      setSortMenuState({ open: true, focusCol, anchorKey, menuVars });
    },
    [sortMenuState.open, sortMenuState.anchorKey],
  );

  const sortMenuGroups = useMemo<SortMenuEntry[]>(() => {
    const orderedGroups = columnOrder
      .map((colId) => SORT_ROW_GROUPS.find((g) => g.col === colId))
      .filter((g): g is SortRowGroup =>
        Boolean(g && (g.col !== "archivedAt" || currentTab === "archived")),
      );

    if (!sortMenuState.focusCol) return orderedGroups;
    const focusGroup = orderedGroups.filter((g) => g.col === sortMenuState.focusCol);
    const otherGroups = orderedGroups.filter((g) => g.col !== sortMenuState.focusCol);
    return [...focusGroup, { isDivider: true, id: "div1" }, ...otherGroups];
  }, [sortMenuState.focusCol, columnOrder, currentTab]);

  const colFilterMenuItems = useMemo(() => {
    const col = colFilterMenuState.col;
    if (!col) return [];
    const seen = new Set<string>();
    expenses.forEach((item) => {
      if (currentTab === "active" && item.archived) return;
      if (currentTab === "archived" && !item.archived) return;
      const val = String(item[col] || "").trim();
      if (!val || val === "-") return;
      seen.add(val);
    });
    const rawQuery = (columnFilters[col] || "").trim();
    const isExactActive = activeCellFilters[col] && rawQuery === activeCellFilters[col];
    const filterQ = isExactActive ? "" : rawQuery.toLowerCase();
    return Array.from(seen)
      .filter((v) => !filterQ || v.toLowerCase().includes(filterQ))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
  }, [colFilterMenuState.col, expenses, currentTab, columnFilters, activeCellFilters]);

  const closeAllMenus = useCallback(() => {
    setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
    setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
    setViewMenuOpen(false);
    setGroupByMenuOpen(false);
  }, []);

  return {
    groupByMenuOpen,
    setGroupByMenuOpen,
    viewMenuOpen,
    setViewMenuOpen,
    sortMenuState,
    setSortMenuState,
    colFilterMenuState,
    setColFilterMenuState,
    detailsModalData,
    setDetailsModalData,
    groupByWrapRef,
    sortMenuRef,
    colFilterMenuRef,
    openColFilterMenu,
    openSortMenu,
    sortMenuGroups,
    colFilterMenuItems,
    closeAllMenus,
  };
}
