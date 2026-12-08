"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import { DETAILS_MODAL_DATA, INITIAL_EXPENSES } from "@/lib/seed-data";
import type { DetailsModalEntry, ExpenseRecord } from "@/lib/types";
import { AmountSplitModal } from "./table/AmountSplitModal";
import { DateDepthModal } from "./table/DateDepthModal";
import { ExpenseRecordForm } from "./table/ExpenseRecordForm";
import { FolderGroupView } from "./table/FolderGroupView";
import { GroupByMenuControl } from "./table/GroupByMenuControl";
import { TreeGroupView } from "./table/TreeGroupView";
import {
  applyFiltersAndSortToHierarchy,
  buildGroupedHierarchy,
  filterRecords,
  formatArchivedTimestamp,
  getNextRecordId,
  sortRecords,
  type TableFilterCriteria,
} from "./table/grouping";
import {
  DATE_DEPTH_OPTIONS,
  DEFAULT_SORT_CONFIG,
  DEFAULT_WIDTHS,
  GROUP_BY_OPTIONS,
  MIN_COLUMN_WIDTHS,
  SEARCH_MENU_COLS,
  SORT_ROW_GROUPS,
  TABLE_COLUMNS,
  VIEW_MODE_OPTIONS,
  type AllColKey,
  type ColKey,
  type DateDepth,
  type GroupByKey,
  type SortConfig,
  type SortMenuEntry,
  type SortRowGroup,
  type ViewMode,
} from "./table/types";
import "./table/table-nested.css";
import "./table/table-views.css";

function createColRecord<T>(value: T): Record<ColKey, T> {
  return { recordId: value, spentBy: value, category: value, amount: value, date: value, archivedAt: value, file: value };
}

function renderHighlightedText(text: string, queries: string[]): React.ReactNode {
  if (!text) return "";
  const validQueries = queries
    .filter((q) => q && typeof q === "string" && q.trim().length > 0)
    .map((q) => q.trim())
    .sort((a, b) => b.length - a.length);

  if (validQueries.length === 0) return text;

  const escaped = validQueries.map((q) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);

  return parts.map((part, idx) => {
    const isMatch = validQueries.some((q) => q.toLowerCase() === part.toLowerCase());
    if (isMatch) {
      return (
        <mark key={idx} className="search-highlight">
          {part}
        </mark>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function UiComponentsTableView({
  embedded = false,
  maxRows,
}: {
  embedded?: boolean;
  maxRows?: number;
} = {}) {
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() =>
    (maxRows ? INITIAL_EXPENSES.slice(0, maxRows) : INITIAL_EXPENSES).map((e) => ({ ...e }))
  );
  const [currentTab, setCurrentTab] = useState<"active" | "archived">("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCellFilters, setActiveCellFilters] = useState<Record<ColKey, string | null>>(() => createColRecord(null));
  const [columnFilters, setColumnFilters] = useState<Record<ColKey, string>>(() => createColRecord(""));
  const [emptyFilters, setEmptyFilters] = useState<Record<ColKey, boolean>>(() => createColRecord(false));
  const [openHeaderSearch, setOpenHeaderSearch] = useState<Record<ColKey, boolean>>(() => createColRecord(false));
  const [sortConfig, setSortConfig] = useState<SortConfig | null>(() => ({ ...DEFAULT_SORT_CONFIG }));
  const [columnOrder, setColumnOrder] = useState<AllColKey[]>(() => TABLE_COLUMNS.map((c) => c.id));
  const [columnVisibility, setColumnVisibility] = useState<Record<AllColKey, boolean>>(() => ({
    recordId: true,
    spentBy: true,
    category: true,
    amount: true,
    date: !embedded,
    archivedAt: !embedded,
    file: !embedded,
    actions: true,
  }));
  const [colWidths, setColWidths] = useState<Record<AllColKey, number>>({ ...DEFAULT_WIDTHS });
  const [wrapperWidth, setWrapperWidth] = useState(0);
  const [resizingCol, setResizingCol] = useState<AllColKey | null>(null);

  // View Mode, Group By, & Modal states
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [groupBy, setGroupBy] = useState<GroupByKey>("date");
  const [dateMaxDepth, setDateMaxDepth] = useState<DateDepth>("date");
  const [amountSplitPoints, setAmountSplitPoints] = useState<number[]>([]);
  const [groupByMenuOpen, setGroupByMenuOpen] = useState(false);
  const [expandedTreeKeys, setExpandedTreeKeys] = useState<Record<string, boolean>>({});
  const [folderPath, setFolderPath] = useState<string[]>([]);
  const [amountModalOpen, setAmountModalOpen] = useState(false);
  const [dateDepthModalOpen, setDateDepthModalOpen] = useState(false);

  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [pointerDrag, setPointerDrag] = useState<{
    startOrder: AllColKey[];
    draggedCol: AllColKey;
    startIndex: number;
    targetIndex: number;
    deltaY: number;
    step: number;
  } | null>(null);
  const [sortMenuState, setSortMenuState] = useState<{
    open: boolean;
    focusCol: ColKey | null;
    anchorKey: string | null;
    style: React.CSSProperties;
  }>({ open: false, focusCol: null, anchorKey: null, style: {} });
  const [colFilterMenuState, setColFilterMenuState] = useState<{
    open: boolean;
    col: ColKey | null;
    style: React.CSSProperties;
  }>({ open: false, col: null, style: {} });
  const [detailsModalData, setDetailsModalData] = useState<DetailsModalEntry | null>(null);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const viewWrapRef = useRef<HTMLDivElement | null>(null);
  const viewMenuRef = useRef<HTMLDivElement | null>(null);
  const groupByWrapRef = useRef<HTMLDivElement | null>(null);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const colFilterMenuRef = useRef<HTMLDivElement | null>(null);
  const justDraggedRef = useRef(false);

  const isColumnShown = useCallback(
    (colId: AllColKey) => Boolean(columnVisibility[colId]) && (colId !== "archivedAt" || currentTab === "archived"),
    [columnVisibility, currentTab]
  );

  const orderedColumns = useMemo(() => {
    return columnOrder
      .map((id) => TABLE_COLUMNS.find((c) => c.id === id))
      .filter((c): c is { id: AllColKey; label: string } => Boolean(c));
  }, [columnOrder]);

  const menuColumns = useMemo(() => {
    const order = pointerDrag ? pointerDrag.startOrder : columnOrder;
    return order
      .map((id) => TABLE_COLUMNS.find((c) => c.id === id))
      .filter((c): c is { id: AllColKey; label: string } => Boolean(c && (c.id !== "archivedAt" || currentTab === "archived")));
  }, [pointerDrag, columnOrder, currentTab]);

  const mergeVisibleColOrder = (reorderedVisible: AllColKey[], baseOrder: AllColKey[]): AllColKey[] => {
    const visibleSet = new Set(reorderedVisible);
    const queue = [...reorderedVisible];
    return baseOrder.map((id) => (visibleSet.has(id) ? queue.shift()! : id));
  };

  const handleViewItemMouseDown = (e: React.MouseEvent<HTMLDivElement>, colId: AllColKey) => {
    if (e.button !== 0) return;
    const menuEl = viewMenuRef.current;
    if (!menuEl) return;

    const itemEls = Array.from(menuEl.querySelectorAll<HTMLElement>(".view-menu-item"));
    if (itemEls.length < 2) return;

    const startY = e.clientY;
    const baseOrder = [...columnOrder];
    const startOrder = menuColumns.map((c) => c.id);
    const startIndex = startOrder.indexOf(colId);
    if (startIndex === -1) return;

    const firstRect = itemEls[0].getBoundingClientRect();
    const lastRect = itemEls[itemEls.length - 1].getBoundingClientRect();
    const selfRect = e.currentTarget.getBoundingClientRect();
    const step = itemEls.length > 1 ? itemEls[1].getBoundingClientRect().top - firstRect.top : selfRect.height;
    const minDelta = firstRect.top - selfRect.top;
    const maxDelta = lastRect.bottom - selfRect.bottom;

    let active = false;
    let currentTargetIndex = startIndex;

    const onMouseMove = (moveEv: MouseEvent) => {
      const rawDelta = moveEv.clientY - startY;
      if (!active && Math.abs(rawDelta) >= 4) {
        active = true;
        document.body.classList.add("is-reordering-view-cols");
      }
      if (!active) return;

      const clampedDelta = Math.max(minDelta, Math.min(maxDelta, rawDelta));
      const nextTargetIndex = Math.max(
        0,
        Math.min(startOrder.length - 1, Math.round(startIndex + clampedDelta / (step || 1)))
      );

      setPointerDrag({
        startOrder,
        draggedCol: colId,
        startIndex,
        targetIndex: nextTargetIndex,
        deltaY: clampedDelta,
        step,
      });

      if (nextTargetIndex !== currentTargetIndex) {
        currentTargetIndex = nextTargetIndex;
        const nextVisible = [...startOrder];
        nextVisible.splice(startIndex, 1);
        nextVisible.splice(nextTargetIndex, 0, colId);
        setColumnOrder(mergeVisibleColOrder(nextVisible, baseOrder));
      }
    };

    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.body.classList.remove("is-reordering-view-cols");

      if (active) {
        justDraggedRef.current = true;
        setTimeout(() => {
          justDraggedRef.current = false;
        }, 120);
        const finalVisible = [...startOrder];
        finalVisible.splice(startIndex, 1);
        finalVisible.splice(currentTargetIndex, 0, colId);
        setColumnOrder(mergeVisibleColOrder(finalVisible, baseOrder));
        setPointerDrag(null);
      }
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  };

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const syncWidth = () => {
      if (wrapperRef.current) {
        setWrapperWidth(wrapperRef.current.clientWidth);
      }
    };
    syncWidth();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(syncWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", syncWidth);
    return () => window.removeEventListener("resize", syncWidth);
  }, [viewMode]);

  const otherVisibleWidthSum = useMemo(() => {
    return orderedColumns.reduce((sum, col) => {
      if (col.id === "actions" || !isColumnShown(col.id)) return sum;
      return sum + colWidths[col.id];
    }, 0);
  }, [orderedColumns, isColumnShown, colWidths]);

  const effectiveActionsWidth = useMemo(() => {
    if (!columnVisibility.actions) return 0;
    if (wrapperWidth > 0) {
      return Math.max(colWidths.actions, wrapperWidth - otherVisibleWidthSum);
    }
    return colWidths.actions;
  }, [columnVisibility.actions, wrapperWidth, otherVisibleWidthSum, colWidths.actions]);

  const isActionsExpanded = Boolean(
    columnVisibility.actions && wrapperWidth > 0 && wrapperWidth - otherVisibleWidthSum > colWidths.actions + 1
  );

  const totalTableWidth = useMemo(() => {
    return otherVisibleWidthSum + effectiveActionsWidth;
  }, [otherVisibleWidthSum, effectiveActionsWidth]);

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
        const insideSortBtn = target.closest("#btn-sort-toggle, .th-sort-btn, .th-title-text");
        if (!insideSortMenu && !insideSortBtn) {
          setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
        }
      }
      if (colFilterMenuState.open) {
        const insideColFilterMenu = colFilterMenuRef.current?.contains(target);
        const insideSearchContainer = colFilterMenuState.col
          ? target.closest(`.th-search-container[data-col="${colFilterMenuState.col}"]`)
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
            const clickedContainer = target.closest(`.th-search-container[data-col="${col}"]`);
            const insideFilterMenu =
              colFilterMenuState.open && colFilterMenuState.col === col && colFilterMenuRef.current?.contains(target);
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
  }, [columnFilters, sortMenuState.open, colFilterMenuState.open, colFilterMenuState.col]);

  const computeFloatingPosStyle = (anchorEl: HTMLElement, menuWidth: number): React.CSSProperties => {
    const rect = anchorEl.getBoundingClientRect();
    const effectiveWidth = Math.min(menuWidth, Math.max(200, window.innerWidth - 24));
    const spaceBelow = window.innerHeight - rect.bottom;
    const posStyle: React.CSSProperties = {
      position: "fixed",
      zIndex: 999999,
      minWidth: `${effectiveWidth}px`,
      maxWidth: "calc(100vw - 24px)",
    };

    if (spaceBelow < 240 && rect.top > spaceBelow) {
      posStyle.top = "auto";
      posStyle.bottom = `${Math.max(8, window.innerHeight - rect.top + 6)}px`;
    } else {
      posStyle.top = `${rect.bottom + 6}px`;
      posStyle.bottom = "auto";
    }

    if (rect.left + effectiveWidth > window.innerWidth - 12) {
      const maxRight = Math.max(12, window.innerWidth - effectiveWidth - 12);
      posStyle.left = "auto";
      posStyle.right = `${Math.min(maxRight, Math.max(12, window.innerWidth - rect.right))}px`;
    } else {
      posStyle.left = `${Math.max(12, rect.left)}px`;
      posStyle.right = "auto";
    }
    return posStyle;
  };

  const openColFilterMenu = useCallback((col: ColKey, anchorEl: HTMLElement) => {
    const thEl = (anchorEl.closest("th") as HTMLElement | null) || anchorEl;
    const menuWidth = Math.max(195, Math.min(240, Math.round(thEl.getBoundingClientRect().width) + 20));
    const posStyle = computeFloatingPosStyle(thEl, menuWidth);
    setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
    setViewMenuOpen(false);
    setGroupByMenuOpen(false);
    setColFilterMenuState({ open: true, col, style: posStyle });
  }, []);

  const openSortMenu = useCallback(
    (anchorEl: HTMLElement, focusCol: ColKey | null, anchorKey: string) => {
      if (sortMenuState.open && sortMenuState.anchorKey === anchorKey) {
        setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
        return;
      }

      const posStyle = computeFloatingPosStyle(anchorEl, 312);
      setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
      setViewMenuOpen(false);
      setGroupByMenuOpen(false);
      setSortMenuState({ open: true, focusCol, anchorKey, style: posStyle });
    },
    [sortMenuState.open, sortMenuState.anchorKey]
  );

  // Tab-scoped records, filter criteria, and flat list
  const filterCriteria = useMemo<TableFilterCriteria>(
    () => ({ activeCellFilters, columnFilters, emptyFilters, searchQuery }),
    [activeCellFilters, columnFilters, emptyFilters, searchQuery]
  );

  const { tabRecords, list, activeCount, archivedCount, hasAnyFilter } = useMemo(() => {
    const actCount = expenses.filter((e) => !e.archived).length;
    const archCount = expenses.filter((e) => e.archived).length;
    const currentTabRows = expenses.filter((e) => (currentTab === "active" ? !e.archived : e.archived));
    const filteredRows = filterRecords(currentTabRows, filterCriteria);
    const sortedRows = sortRecords(filteredRows, sortConfig);

    const anyFilter = Boolean(
      Object.values(activeCellFilters).some(Boolean) ||
        Object.values(columnFilters).some((v) => v.trim().length > 0) ||
        Object.values(emptyFilters).some(Boolean) ||
        searchQuery.trim()
    );

    return { tabRecords: currentTabRows, list: sortedRows, activeCount: actCount, archivedCount: archCount, hasAnyFilter: anyFilter };
  }, [expenses, currentTab, filterCriteria, activeCellFilters, columnFilters, emptyFilters, searchQuery, sortConfig]);

  const switchTab = (nextTab: "active" | "archived") => {
    setCurrentTab(nextTab);
    setFolderPath([]);
    if (nextTab === "active") {
      setSortConfig((prev) => (prev?.col === "archivedAt" ? { ...DEFAULT_SORT_CONFIG } : prev));
      setActiveCellFilters((prev) => (prev.archivedAt ? { ...prev, archivedAt: null } : prev));
      setColumnFilters((prev) => (prev.archivedAt ? { ...prev, archivedAt: "" } : prev));
      setEmptyFilters((prev) => (prev.archivedAt ? { ...prev, archivedAt: false } : prev));
      setOpenHeaderSearch((prev) => (prev.archivedAt ? { ...prev, archivedAt: false } : prev));
    }
  };

  const resetAllFilters = () => {
    setActiveCellFilters(createColRecord(null));
    setColumnFilters(createColRecord(""));
    setEmptyFilters(createColRecord(false));
    setOpenHeaderSearch(createColRecord(false));
    setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
    setSearchQuery("");
  };

  const handleResizerMouseDown = (e: React.MouseEvent, col: AllColKey) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.pageX;
    const startWidth = col === "actions" ? effectiveActionsWidth : colWidths[col];
    setResizingCol(col);
    document.body.classList.add("is-resizing-col");

    const onMouseMove = (moveEv: MouseEvent) => {
      const diff = moveEv.pageX - startX;
      const minW = MIN_COLUMN_WIDTHS[col] || 85;
      const newWidth = Math.max(minW, startWidth + diff);
      setColWidths((prev) => ({ ...prev, [col]: newWidth }));
    };

    const onMouseUp = () => {
      setResizingCol(null);
      document.body.classList.remove("is-resizing-col");
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  };

  const handleResizerDoubleClick = (e: React.MouseEvent, col: AllColKey) => {
    e.preventDefault();
    e.stopPropagation();
    setColWidths((prev) => ({ ...prev, [col]: DEFAULT_WIDTHS[col] }));
  };

  const openDetails = (key: string, type: string) => {
    const entry: DetailsModalEntry = DETAILS_MODAL_DATA[key] || {
      title: key,
      status: "Active",
      entityType: type || "Client",
      createdAt: "Nov 22, 2026",
      sectionTitle: "Client Files",
      subtable: [{ fileName: key, status: "Active", arrivalDate: "Nov 21, 2026", expenses: "$342.00" }],
    };
    setDetailsModalData(entry);
  };

  const handleCellClick = (col: ColKey, val: string) => {
    if (!col || !val || val === "-") return;
    if (activeCellFilters[col] === val || columnFilters[col] === val) {
      setActiveCellFilters((prev) => ({ ...prev, [col]: null }));
      setColumnFilters((prev) => ({ ...prev, [col]: "" }));
      setOpenHeaderSearch((prev) => ({ ...prev, [col]: false }));
    } else {
      setActiveCellFilters((prev) => ({ ...prev, [col]: val }));
      setColumnFilters((prev) => ({ ...prev, [col]: val }));
      setOpenHeaderSearch((prev) => ({ ...prev, [col]: true }));
    }
  };

  const openAddRecordModal = () => {
    const nextId = getNextRecordId(expenses);
    openModal({
      title: "Add New Record",
      body: (
        <ExpenseRecordForm
          item={null}
          defaultRecordId={nextId}
          submitLabel="Add Record"
          onCancel={closeModal}
          onSave={(payload) => {
            const newRecord: ExpenseRecord = {
              id: `exp_${Date.now()}`,
              ...payload,
              archived: false,
            };
            setExpenses((prev) => [...prev, newRecord]);
            if (currentTab === "archived") {
              switchTab("active");
            }
            closeModal();
            showToast(`Added record ${newRecord.recordId} (${newRecord.spentBy} - ${newRecord.amount})`, "success");
          }}
        />
      ),
    });
  };

  const openEditRecordModal = (item: ExpenseRecord) => {
    openModal({
      title: "Edit Expense Record",
      body: (
        <ExpenseRecordForm
          item={item}
          defaultRecordId={item.recordId}
          submitLabel="Save Changes"
          onCancel={closeModal}
          onSave={(patch) => {
            setExpenses((prev) => prev.map((r) => (r.id === item.id ? { ...r, ...patch } : r)));
            closeModal();
            showToast(`Record updated for ${patch.category || item.category} (${patch.amount || item.amount})`, "success");
          }}
        />
      ),
    });
  };

  const handleArchiveRecord = (item: ExpenseRecord) => {
    confirmDialog({
      title: "Archive Record?",
      message: `Are you sure you want to archive record ${item.recordId} (${item.spentBy} - ${item.amount})?`,
      confirmText: "Archive Record",
      confirmClass: "btn-danger",
      onConfirm: () => {
        const archivedTimestamp = formatArchivedTimestamp();
        setExpenses((prev) =>
          prev.map((r) => (r.id === item.id ? { ...r, archived: true, archivedAt: archivedTimestamp } : r))
        );
        showToast(`Record ${item.recordId} moved to Archived`, "info");
      },
    });
  };

  const handleUnarchiveRecord = (item: ExpenseRecord) => {
    setExpenses((prev) => prev.map((r) => (r.id === item.id ? { ...r, archived: false, archivedAt: undefined } : r)));
    showToast(`Record ${item.recordId} restored to Active Clients`, "success");
  };

  const handleDeleteRecord = (item: ExpenseRecord) => {
    confirmDialog({
      title: "Delete Record Permanently?",
      message: `Are you sure you want to permanently delete record ${item.recordId} (${item.spentBy} - ${item.amount})? This action cannot be undone.`,
      confirmText: "Delete Permanently",
      confirmClass: "btn-danger",
      onConfirm: () => {
        setExpenses((prev) => prev.filter((r) => r.id !== item.id));
        showToast(`Record ${item.recordId} permanently deleted`, "info");
      },
    });
  };

  const sortMenuGroups = useMemo<SortMenuEntry[]>(() => {
    const orderedGroups = columnOrder
      .map((colId) => SORT_ROW_GROUPS.find((g) => g.col === colId))
      .filter((g): g is SortRowGroup => Boolean(g && (g.col !== "archivedAt" || currentTab === "archived")));

    if (!sortMenuState.focusCol) {
      return orderedGroups;
    }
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

  const totalCount = currentTab === "active" ? activeCount : archivedCount;
  const tabName = currentTab === "active" ? "active" : "archived";

  const groupedHierarchy = useMemo(() => {
    const baseNodes = buildGroupedHierarchy(tabRecords, groupBy, sortConfig, amountSplitPoints, dateMaxDepth);
    return applyFiltersAndSortToHierarchy(baseNodes, filterCriteria, sortConfig);
  }, [tabRecords, groupBy, sortConfig, amountSplitPoints, dateMaxDepth, filterCriteria]);
  const visibleColCount = useMemo(
    () => Math.max(1, orderedColumns.filter((col) => isColumnShown(col.id)).length),
    [orderedColumns, isColumnShown]
  );
  const activeGroupByLabel = GROUP_BY_OPTIONS.find((g) => g.id === groupBy)?.label || "Date";

  const switchViewMode = (nextMode: ViewMode) => {
    if (nextMode === viewMode) return;
    setViewMode(nextMode);
    setSortConfig({ ...DEFAULT_SORT_CONFIG });
    setGroupBy("date");
    setDateMaxDepth("date");
    setAmountSplitPoints([]);
    setExpandedTreeKeys({});
    setFolderPath([]);
    setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
    setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
    setViewMenuOpen(false);
    setGroupByMenuOpen(false);
  };

  const toggleTreeNodeKey = (key: string) => {
    setExpandedTreeKeys((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const renderRecordRow = (item: ExpenseRecord) => (
    <tr key={item.id} data-id={item.id}>
      {orderedColumns.map((col) => {
        if (!isColumnShown(col.id)) return null;
        if (col.id === "recordId") {
          return (
            <td
              key="recordId"
              className={`record-id-cell filterable-cell${activeCellFilters.recordId === item.recordId ? " cell-filter-active" : ""}`}
              data-col="recordId"
              title={`Click to filter by ${item.recordId}`}
              onClick={() => handleCellClick("recordId", item.recordId)}
            >
              <span className="record-id-badge">
                {renderHighlightedText(item.recordId, [columnFilters.recordId, searchQuery])}
              </span>
            </td>
          );
        }
        if (col.id === "spentBy") {
          return (
            <td
              key="spentBy"
              className={`filterable-cell${activeCellFilters.spentBy === item.spentBy ? " cell-filter-active" : ""}`}
              data-col="spentBy"
              title={`Click cell to filter by ${item.spentBy}`}
              onClick={() => handleCellClick("spentBy", item.spentBy)}
            >
              <span
                className="cell-text-interactive"
                data-action="details"
                data-type="Member"
                data-key={item.spentBy}
                title="Click to view details modal"
                onClick={(e) => {
                  if (item.spentBy && item.spentBy !== "-") {
                    e.stopPropagation();
                    openDetails(item.spentBy, "Member");
                  }
                }}
              >
                {renderHighlightedText(item.spentBy, [columnFilters.spentBy, searchQuery])}
              </span>
            </td>
          );
        }
        if (col.id === "category") {
          return (
            <td
              key="category"
              className={`filterable-cell${activeCellFilters.category === item.category ? " cell-filter-active" : ""}`}
              data-col="category"
              title={`Click cell to filter by ${item.category}`}
              onClick={() => handleCellClick("category", item.category)}
            >
              <span
                className="cell-text-interactive category-badge"
                data-action="details"
                data-type="Category"
                data-key={item.category}
                title="Click to view details modal"
                onClick={(e) => {
                  if (item.category && item.category !== "-") {
                    e.stopPropagation();
                    openDetails(item.category, "Category");
                  }
                }}
              >
                {renderHighlightedText(item.category, [columnFilters.category, searchQuery])}
              </span>
            </td>
          );
        }
        if (col.id === "amount") {
          return (
            <td
              key="amount"
              className={`filterable-cell${activeCellFilters.amount === item.amount ? " cell-filter-active" : ""}`}
              data-col="amount"
              style={{ fontWeight: 700, fontFamily: "var(--font-mono)", fontSize: "13.5px", color: "var(--text-primary)" }}
              title={`Click to filter by ${item.amount}`}
              onClick={() => handleCellClick("amount", item.amount)}
            >
              {renderHighlightedText(item.amount, [columnFilters.amount, searchQuery])}
            </td>
          );
        }
        if (col.id === "date") {
          return (
            <td
              key="date"
              className={`qrew-tbl-date-cell filterable-cell${activeCellFilters.date === item.date ? " cell-filter-active" : ""}`}
              data-col="date"
              title={`Click to filter by ${item.date}`}
              onClick={() => handleCellClick("date", item.date)}
            >
              {renderHighlightedText(item.date, [columnFilters.date, searchQuery])}
            </td>
          );
        }
        if (col.id === "archivedAt") {
          const archivedValue = item.archivedAt || "-";
          return (
            <td
              key="archivedAt"
              className={`qrew-tbl-date-cell filterable-cell${activeCellFilters.archivedAt === archivedValue ? " cell-filter-active" : ""}`}
              data-col="archivedAt"
              title={archivedValue !== "-" ? `Click to filter by ${archivedValue}` : undefined}
              onClick={() => handleCellClick("archivedAt", archivedValue)}
            >
              {renderHighlightedText(archivedValue, [columnFilters.archivedAt, searchQuery])}
            </td>
          );
        }
        if (col.id === "file") {
          return (
            <td
              key="file"
              className={`filterable-cell${activeCellFilters.file === item.file ? " cell-filter-active" : ""}`}
              data-col="file"
              title={`Click cell to filter by ${item.file}`}
              onClick={() => handleCellClick("file", item.file)}
            >
              <span
                className="cell-text-interactive file-badge"
                data-action="details"
                data-type="File"
                data-key={item.file}
                title="Click to view details modal"
                onClick={(e) => {
                  if (item.file && item.file !== "-") {
                    e.stopPropagation();
                    openDetails(item.file, "File");
                  }
                }}
              >
                {renderHighlightedText(item.file, [columnFilters.file, searchQuery])}
              </span>
            </td>
          );
        }
        return (
          <td
            key="actions"
            data-col="actions"
            className={isActionsExpanded && viewMode === "list" ? "is-actions-expanded" : undefined}
          >
            <div className="ui-table-actions">
              {item.archived ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="btn-action-pill qrew-tbl-action-pill qrew-tbl-action-unarchive unarchive-btn"
                    data-action="unarchive"
                    title="Restore to Active Clients"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUnarchiveRecord(item);
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                      <path d="M21 3v5h-5" />
                      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                      <path d="M3 21v-5h5" />
                    </svg>
                    <span>Unarchive</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="btn-action-pill qrew-tbl-action-pill qrew-tbl-action-delete"
                    data-action="delete"
                    title="Delete record permanently"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteRecord(item);
                    }}
                  >
                    <QrewIcon name="trash" />
                    <span>Delete</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="btn-action-pill qrew-tbl-action-pill qrew-tbl-action-edit edit-btn"
                    data-action="edit"
                    title="Edit expense record"
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditRecordModal(item);
                    }}
                  >
                    <QrewIcon name="edit" />
                    <span>Edit</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="btn-action-pill qrew-tbl-action-pill qrew-tbl-action-archive archive-btn"
                    data-action="archive"
                    title="Archive expense record"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleArchiveRecord(item);
                    }}
                  >
                    <QrewIcon name="archive" />
                    <span>Archive</span>
                  </Button>
                </>
              )}
            </div>
          </td>
        );
      })}
    </tr>
  );

  const renderEmptyTableRow = (message: string) => (
    <tr>
      <td colSpan={visibleColCount} className="qrew-tbl-nested-empty">
        {message}
      </td>
    </tr>
  );

  const renderNestedRecordsTable = (rows: ExpenseRecord[]) => (
    <table className="ui-data-table qrew-tbl-nested-table">
      <thead>{renderTableHeaderRow(true)}</thead>
      <tbody>
        {rows.length === 0
          ? renderEmptyTableRow(hasAnyFilter ? "No matching records in this group" : "No records in this group")
          : rows.map((item) => renderRecordRow(item))}
      </tbody>
    </table>
  );

  const renderEmptyStateCard = () =>
    currentTab === "archived" && !hasAnyFilter ? (
      <div className="qrew-tbl-empty-card">
        <div className="qrew-tbl-empty-icon">
          <QrewIcon name="archive" size={28} />
        </div>
        <div className="qrew-tbl-empty-title">No archived records</div>
        <div className="qrew-tbl-empty-desc">
          Records archived from the Active tab will appear here. You can unarchive them anytime.
        </div>
        <Button type="button" variant="secondary" size="sm" id="btn-switch-to-active" onClick={() => switchTab("active")}>
          Go to Active Clients
        </Button>
      </div>
    ) : (
      <div className="qrew-tbl-empty-card">
        <div className="qrew-tbl-empty-title">No matching records found</div>
        <div className="qrew-tbl-empty-desc">Try clearing cell filters or search queries</div>
        <Button type="button" variant="secondary" size="sm" id="btn-clear-search-empty" onClick={resetAllFilters}>
          Reset All Filters
        </Button>
      </div>
    );

  const renderTh = (colKey: ColKey, label: string, nested = false) => {
    if (!isColumnShown(colKey)) return null;
    const isSearchActive = Boolean(columnFilters[colKey]);
    const isEmptyActive = Boolean(emptyFilters[colKey]);
    const isSortActive = Boolean(sortConfig && sortConfig.col === colKey);
    const isOpenSearch = openHeaderSearch[colKey] || isSearchActive;
    const width = colWidths[colKey];
    const isNarrowCol = !nested && width < 175;

    return (
      <th
        key={colKey}
        className={`resizable-th${isNarrowCol ? " is-narrow-col" : ""}`}
        data-col={colKey}
        style={nested ? undefined : { width: `${width}px`, minWidth: `${width}px`, maxWidth: `${width}px` }}
      >
        <div className="th-header-inner">
          <span
            className="th-title-text"
            style={{ cursor: "pointer" }}
            title={`Click to sort by ${label}`}
            onClick={(e) => {
              e.stopPropagation();
              openSortMenu(e.currentTarget, colKey, `${nested ? "nested-" : ""}th-title-${colKey}`);
            }}
          >
            {label}
          </span>

          <div className={`th-tools-group${isOpenSearch ? " has-open-search" : ""}`}>
            <div
              className={`th-search-container${isSearchActive ? " has-active-filter" : ""}${isOpenSearch ? " is-open" : ""}`}
              data-col={colKey}
            >
              <button
                type="button"
                className={`th-tool-btn th-search-btn${isSearchActive ? " has-filter" : ""}`}
                data-col={colKey}
                title={`Search ${label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isOpenSearch && !columnFilters[colKey].trim()) {
                    setOpenHeaderSearch((prev) => ({ ...prev, [colKey]: false }));
                    if (colFilterMenuState.open && colFilterMenuState.col === colKey) {
                      setColFilterMenuState((prev) => ({ ...prev, open: false, col: null }));
                    }
                  } else {
                    const thEl = e.currentTarget.closest("th");
                    setOpenHeaderSearch((prev) => ({ ...prev, [colKey]: true }));
                    if (SEARCH_MENU_COLS.has(colKey)) {
                      openColFilterMenu(colKey, e.currentTarget);
                    }
                    setTimeout(() => thEl?.querySelector<HTMLInputElement>(".th-search-input")?.focus(), 50);
                  }
                }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
              </button>
              <div className="th-search-input-wrap">
                <input
                  type="text"
                  className="th-search-input"
                  placeholder="Search..."
                  data-col={colKey}
                  value={columnFilters[colKey]}
                  autoComplete="off"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (SEARCH_MENU_COLS.has(colKey)) {
                      openColFilterMenu(colKey, e.currentTarget);
                    }
                  }}
                  onFocus={(e) => {
                    if (SEARCH_MENU_COLS.has(colKey)) {
                      openColFilterMenu(colKey, e.currentTarget);
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setColumnFilters((prev) => ({ ...prev, [colKey]: val }));
                    setActiveCellFilters((prev) => ({ ...prev, [colKey]: null }));
                    if (SEARCH_MENU_COLS.has(colKey)) {
                      openColFilterMenu(colKey, e.currentTarget);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      if (!columnFilters[colKey].trim()) {
                        setOpenHeaderSearch((prev) => ({ ...prev, [colKey]: false }));
                      } else {
                        setColumnFilters((prev) => ({ ...prev, [colKey]: "" }));
                        setActiveCellFilters((prev) => ({ ...prev, [colKey]: null }));
                        setOpenHeaderSearch((prev) => ({ ...prev, [colKey]: false }));
                      }
                      setColFilterMenuState((prev) => ({ ...prev, open: false, col: null }));
                    }
                  }}
                />
                <button
                  type="button"
                  className="th-search-clear-btn"
                  data-col={colKey}
                  title="Clear"
                  onClick={(e) => {
                    e.stopPropagation();
                    setColumnFilters((prev) => ({ ...prev, [colKey]: "" }));
                    setActiveCellFilters((prev) => ({ ...prev, [colKey]: null }));
                    setOpenHeaderSearch((prev) => ({ ...prev, [colKey]: false }));
                    if (colFilterMenuState.open && colFilterMenuState.col === colKey) {
                      setColFilterMenuState((prev) => ({ ...prev, open: false, col: null }));
                    }
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            <button
              type="button"
              className={`th-tool-btn th-empty-btn${isEmptyActive ? " is-active has-filter" : ""}`}
              data-col={colKey}
              title={`Filter empty records in ${label}`}
              onClick={(e) => {
                e.stopPropagation();
                const next = !emptyFilters[colKey];
                setEmptyFilters((prev) => ({ ...prev, [colKey]: next }));
                showToast(
                  next ? `Showing only empty/missing records for ${colKey}` : `Cleared empty filter for ${colKey}`,
                  "info"
                );
              }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" />
                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
              </svg>
            </button>

            <button
              type="button"
              className={`th-tool-btn th-sort-btn${isSortActive ? " is-active has-filter" : ""}`}
              data-col={colKey}
              title={isSortActive && sortConfig ? `Sorted by ${colKey} (${sortConfig.dir.toUpperCase()})` : `Sort by ${colKey}`}
              onClick={(e) => {
                e.stopPropagation();
                openSortMenu(e.currentTarget, colKey, `${nested ? "nested-" : ""}th-sort-${colKey}`);
              }}
            >
              {isSortActive && sortConfig ? (
                sortConfig.dir === "asc" ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m6 9 6-6 6 6" />
                    <path d="M12 3v18" />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m6 15 6 6 6-6" />
                    <path d="M12 3v18" />
                  </svg>
                )
              ) : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m3 16 4 4 4-4" />
                  <path d="M7 20V4" />
                  <path d="m21 8-4-4-4 4" />
                  <path d="M17 4v16" />
                </svg>
              )}
            </button>
          </div>
        </div>
        {!nested ? (
          <div
            className={`col-resizer${resizingCol === colKey ? " resizing" : ""}`}
            title="Drag to resize column (double-click to reset)"
            onMouseDown={(e) => handleResizerMouseDown(e, colKey)}
            onDoubleClick={(e) => handleResizerDoubleClick(e, colKey)}
          />
        ) : null}
      </th>
    );
  };

  const renderTableHeaderRow = (nested = false) => (
    <tr>
      {orderedColumns.map((col) => {
        if (col.id === "actions") {
          if (!isColumnShown("actions")) return null;
          return (
            <th
              key="actions"
              className={!nested ? `resizable-th${isActionsExpanded ? " is-actions-expanded" : ""}` : undefined}
              data-col="actions"
              style={
                nested
                  ? undefined
                  : {
                      width: `${effectiveActionsWidth}px`,
                      minWidth: `${effectiveActionsWidth}px`,
                      maxWidth: `${effectiveActionsWidth}px`,
                    }
              }
            >
              <div className="th-header-inner">
                <span className="th-title-text">Action</span>
              </div>
              {!nested ? (
                <div
                  className={`col-resizer${resizingCol === "actions" ? " resizing" : ""}`}
                  title="Drag to resize column (double-click to reset)"
                  onMouseDown={(e) => handleResizerMouseDown(e, "actions")}
                  onDoubleClick={(e) => handleResizerDoubleClick(e, "actions")}
                />
              ) : null}
            </th>
          );
        }
        return renderTh(col.id, col.label, nested);
      })}
    </tr>
  );

  return (
    <div
      className={`ui-table-container${embedded ? " ui-table-container--embedded" : ""} qrew-tbl-container${embedded ? " qrew-tbl-embedded" : ""}`}
    >
      {!embedded ? (
        <div className="qrew-tbl-top-actions">
          {hasAnyFilter ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              id="btn-reset-filters"
              className="qrew-tbl-reset-filters-btn"
              onClick={resetAllFilters}
            >
              <span>Reset Filters</span>
              <QrewIcon name="close" size={12} />
            </Button>
          ) : null}

          <div className="qrew-tbl-top-right">
            <div className="qrew-tbl-top-segmented" role="tablist">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={`qrew-tbl-top-segmented-btn${currentTab === "active" ? " is-active" : ""}`}
                data-tab="active"
                id="tab-btn-active"
                title="View Active Clients"
                onClick={() => switchTab("active")}
              >
                <span>Active Clients</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={`qrew-tbl-top-segmented-btn${currentTab === "archived" ? " is-active" : ""}`}
                data-tab="archived"
                id="tab-btn-archived"
                title="View Archived"
                onClick={() => switchTab("archived")}
              >
                <span>Archived</span>
              </Button>
            </div>

            <Button
              type="button"
              variant="primary"
              size="md"
              className="qrew-tbl-add-record-btn"
              id="btn-add-record"
              title="Add a new expense record"
              onClick={openAddRecordModal}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Add Record</span>
            </Button>
          </div>
        </div>
      ) : null}

      {/* Unified Single-Line Toolbar */}
      <div className="qrew-tbl-toolbar">
        <div className="qrew-tbl-toolbar-left">
          <div className="qrew-tbl-viewmode-control" role="tablist" aria-label="View Mode">
            {VIEW_MODE_OPTIONS.map((mode) => (
              <Button
                key={mode.id}
                type="button"
                variant="ghost"
                size="sm"
                id={`mode-btn-${mode.id}`}
                data-mode={mode.id}
                className={`qrew-tbl-viewmode-btn${viewMode === mode.id ? " is-active" : ""}`}
                title={`${mode.label} view`}
                onClick={() => switchViewMode(mode.id)}
              >
                {mode.id === "list" ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="8" y1="6" x2="21" y2="6" />
                    <line x1="8" y1="12" x2="21" y2="12" />
                    <line x1="8" y1="18" x2="21" y2="18" />
                    <line x1="3" y1="6" x2="3.01" y2="6" />
                    <line x1="3" y1="12" x2="3.01" y2="12" />
                    <line x1="3" y1="18" x2="3.01" y2="18" />
                  </svg>
                ) : mode.id === "tree" ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 3v12" />
                    <circle cx="18" cy="6" r="3" />
                    <circle cx="6" cy="18" r="3" />
                    <path d="M18 9a9 9 0 0 1-9 9" />
                  </svg>
                ) : (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                  </svg>
                )}
                <span>{mode.label}</span>
              </Button>
            ))}
          </div>

          <div className="qrew-tbl-search-wrap">
            <span className="qrew-tbl-search-icon">
              <QrewIcon name="search" />
            </span>
            <input
              type="text"
              id="expense-table-search"
              className="qrew-tbl-search-input"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoComplete="off"
            />
          </div>

          {!embedded ? (
            <div
              className="qrew-tbl-meta-badge"
              id="ui-table-badge"
              title={`Showing ${list.length} of ${totalCount} ${tabName} records`}
            >
              {list.length === totalCount
                ? `${totalCount} ${currentTab === "active" ? "Active" : "Archived"}`
                : `${list.length}/${totalCount} ${currentTab === "active" ? "Active" : "Archived"}`}
            </div>
          ) : null}
        </div>

        <div className="qrew-tbl-toolbar-right">
          {viewMode === "tree" || viewMode === "folder" ? (
            <GroupByMenuControl
              wrapRef={groupByWrapRef}
              menuOpen={groupByMenuOpen}
              onToggleMenu={() => {
                setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
                setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
                setViewMenuOpen(false);
                setGroupByMenuOpen((prev) => !prev);
              }}
              groupBy={groupBy}
              activeGroupByLabel={activeGroupByLabel}
              dateMaxDepth={dateMaxDepth}
              amountSplitCount={amountSplitPoints.length}
              onSelectGroupBy={(next) => {
                setGroupBy(next);
                setGroupByMenuOpen(false);
                setExpandedTreeKeys({});
                setFolderPath([]);
              }}
              onOpenDateDepth={() => {
                setGroupByMenuOpen(false);
                setDateDepthModalOpen(true);
              }}
              onOpenAmountSplits={() => {
                setGroupByMenuOpen(false);
                setAmountModalOpen(true);
              }}
            />
          ) : null}

          <div className="qrew-tbl-sort-dropdown-wrap">
            <span className="qrew-tbl-sort-by-label">Sort by:</span>
            <button
              type="button"
              className={`qrew-tbl-sort-toggle-btn${sortMenuState.open && sortMenuState.anchorKey === "toolbar-sort" ? " is-active" : ""}`}
              id="btn-sort-toggle"
              aria-expanded={sortMenuState.open && sortMenuState.anchorKey === "toolbar-sort"}
              title="Sort records"
              onClick={(e) => {
                e.stopPropagation();
                openSortMenu(e.currentTarget, null, "toolbar-sort");
              }}
            >
              <span id="current-sort-label">{sortConfig ? sortConfig.label : "Default"}</span>
              <svg className="qrew-tbl-sort-chevron-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
          </div>

          <div className="qrew-tbl-view-dropdown-wrap" ref={viewWrapRef}>
            <button
              type="button"
              className={`qrew-tbl-view-toggle-btn${viewMenuOpen ? " is-active" : ""}`}
              id="btn-view-toggle"
              aria-expanded={viewMenuOpen}
              title="Customize Columns"
              onClick={(e) => {
                e.stopPropagation();
                setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
                setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
                setGroupByMenuOpen(false);
                setViewMenuOpen((prev) => !prev);
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="21" y1="4" x2="14" y2="4" />
                <line x1="10" y1="4" x2="3" y2="4" />
                <line x1="21" y1="12" x2="12" y2="12" />
                <line x1="8" y1="12" x2="3" y2="12" />
                <line x1="21" y1="20" x2="16" y2="20" />
                <line x1="12" y1="20" x2="3" y2="20" />
                <line x1="14" y1="1" x2="14" y2="7" />
                <line x1="8" y1="9" x2="8" y2="15" />
                <line x1="16" y1="17" x2="16" y2="23" />
              </svg>
              <span>View</span>
            </button>

            <div
              ref={viewMenuRef}
              className={`ui-view-menu qrew-tbl-view-menu-box${viewMenuOpen ? " is-open" : ""}${pointerDrag ? " is-reordering" : ""}`}
              id="ui-view-menu"
            >
              {menuColumns.map((col, idx) => {
                const isVisible = columnVisibility[col.id] !== false;
                const isPointerDragged = pointerDrag?.draggedCol === col.id;
                let transformStyle: string | undefined;
                if (pointerDrag) {
                  if (isPointerDragged) {
                    transformStyle = `translateY(${pointerDrag.deltaY}px) scale(1.015)`;
                  } else if (
                    pointerDrag.startIndex < pointerDrag.targetIndex &&
                    idx > pointerDrag.startIndex &&
                    idx <= pointerDrag.targetIndex
                  ) {
                    transformStyle = `translateY(-${pointerDrag.step}px)`;
                  } else if (
                    pointerDrag.startIndex > pointerDrag.targetIndex &&
                    idx >= pointerDrag.targetIndex &&
                    idx < pointerDrag.startIndex
                  ) {
                    transformStyle = `translateY(${pointerDrag.step}px)`;
                  }
                }

                return (
                  <div
                    key={col.id}
                    className={`view-menu-item${isVisible ? "" : " is-hidden"}${isPointerDragged ? " is-pointer-dragging" : ""}`}
                    data-col={col.id}
                    style={transformStyle ? { transform: transformStyle } : undefined}
                    onMouseDown={(e) => handleViewItemMouseDown(e, col.id)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (justDraggedRef.current) return;
                      if (columnVisibility[col.id] && visibleColCount <= 1) {
                        showToast("At least one column must be visible", "warning");
                        return;
                      }
                      setColumnVisibility((prev) => ({ ...prev, [col.id]: !prev[col.id] }));
                    }}
                  >
                    <span className="view-drag-handle" title="Drag to reorder column">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <circle cx="9" cy="6" r="1.75" />
                        <circle cx="15" cy="6" r="1.75" />
                        <circle cx="9" cy="12" r="1.75" />
                        <circle cx="15" cy="12" r="1.75" />
                        <circle cx="9" cy="18" r="1.75" />
                        <circle cx="15" cy="18" r="1.75" />
                      </svg>
                    </span>
                    <span className="view-item-name">{col.label}</span>
                    <span className="view-item-check">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area: List Table | Tree View | Folder View */}
      {viewMode === "list" ? (
        <div className="ui-data-table-wrapper qrew-tbl-table-wrapper" ref={wrapperRef}>
          <table
            ref={tableRef}
            className="ui-data-table"
            id="expense-data-table"
            style={{ width: `${totalTableWidth}px`, minWidth: 0 }}
          >
            <thead>{renderTableHeaderRow(false)}</thead>

            <tbody id="expense-table-body">
              {list.length === 0 ? (
                currentTab === "archived" && !hasAnyFilter ? (
                  <tr>
                    <td colSpan={visibleColCount} className="qrew-tbl-list-empty-cell">
                      <div className="qrew-tbl-empty-icon">
                        <QrewIcon name="archive" size={28} />
                      </div>
                      <div className="qrew-tbl-empty-title">No archived records</div>
                      <div className="qrew-tbl-empty-desc">
                        Records archived from the Active tab will appear here. You can unarchive them anytime.
                      </div>
                      <Button type="button" variant="secondary" size="sm" id="btn-switch-to-active" onClick={() => switchTab("active")}>
                        Go to Active Clients
                      </Button>
                    </td>
                  </tr>
                ) : (
                  <tr>
                    <td colSpan={visibleColCount} className="qrew-tbl-list-empty-cell">
                      <div className="qrew-tbl-empty-title">No matching records found</div>
                      <div className="qrew-tbl-empty-desc">Try clearing cell filters or search queries</div>
                      <Button type="button" variant="secondary" size="sm" id="btn-clear-search-empty" onClick={resetAllFilters}>
                        Reset All Filters
                      </Button>
                    </td>
                  </tr>
                )
              ) : (
                list.map((item) => renderRecordRow(item))
              )}
            </tbody>
          </table>
        </div>
      ) : viewMode === "tree" ? (
        <TreeGroupView
          nodes={groupedHierarchy}
          expandedKeys={expandedTreeKeys}
          onToggleKey={toggleTreeNodeKey}
          renderNestedRecordsTable={renderNestedRecordsTable}
          renderEmptyStateCard={renderEmptyStateCard}
          isEmptyList={tabRecords.length === 0}
        />
      ) : (
        <FolderGroupView
          nodes={groupedHierarchy}
          groupBy={groupBy}
          activeGroupByLabel={activeGroupByLabel}
          folderPath={folderPath}
          onChangePath={setFolderPath}
          renderNestedRecordsTable={renderNestedRecordsTable}
          renderEmptyStateCard={renderEmptyStateCard}
          isEmptyList={tabRecords.length === 0}
        />
      )}

      {amountModalOpen ? (
        <AmountSplitModal
          open
          rows={tabRecords}
          initialPoints={amountSplitPoints}
          onClose={() => setAmountModalOpen(false)}
          onApply={(nextPoints) => {
            setAmountSplitPoints(nextPoints);
            setGroupBy("amount");
            setExpandedTreeKeys({});
            setFolderPath([]);
            setAmountModalOpen(false);
            showToast(
              nextPoints.length === 0
                ? "Amount grouped into 1 combined folder"
                : `Created ${nextPoints.length + 1} amount folders`,
              "success"
            );
          }}
        />
      ) : null}

      {dateDepthModalOpen ? (
        <DateDepthModal
          open
          rows={tabRecords}
          initialDepth={dateMaxDepth}
          onClose={() => setDateDepthModalOpen(false)}
          onApply={(nextDepth) => {
            setDateMaxDepth(nextDepth);
            setGroupBy("date");
            setExpandedTreeKeys({});
            setFolderPath([]);
            setDateDepthModalOpen(false);
            const label = DATE_DEPTH_OPTIONS.find((d) => d.id === nextDepth)?.label || "Date";
            showToast(`Date depth set to ${label}`, "success");
          }}
        />
      ) : null}

      {/* Column Search Item Menu Portal */}
      {typeof document !== "undefined" && colFilterMenuState.open && colFilterMenuState.col
        ? createPortal(
            <div
              ref={colFilterMenuRef}
              id="ui-col-filter-menu"
              className="ui-sort-menu ui-col-filter-menu is-open"
              style={colFilterMenuState.style}
            >
              <div className="col-filter-menu-header">
                Filter {TABLE_COLUMNS.find((c) => c.id === colFilterMenuState.col)?.label || colFilterMenuState.col}
              </div>
              {colFilterMenuItems.length === 0 ? (
                <div className="col-filter-menu-empty">No matching items</div>
              ) : (
                colFilterMenuItems.map((val) => {
                  const activeCol = colFilterMenuState.col!;
                  const currentSel = activeCellFilters[activeCol] || columnFilters[activeCol].trim();
                  const isSelected = Boolean(currentSel && currentSel.toLowerCase() === val.toLowerCase());
                  return (
                    <div
                      key={val}
                      className={`sort-menu-item${isSelected ? " is-active" : ""}`}
                      data-val={val}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCellClick(activeCol, val);
                        setColFilterMenuState((prev) => ({ ...prev, open: false, col: null }));
                      }}
                    >
                      <span className="sort-item-label">{val}</span>
                      <span className="sort-item-check">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </span>
                    </div>
                  );
                })
              )}
            </div>,
            document.body
          )
        : null}

      {/* Floating Sort Menu Portal */}
      {typeof document !== "undefined" && sortMenuState.open
        ? createPortal(
            <div ref={sortMenuRef} id="ui-sort-menu" className="ui-sort-menu is-open" style={sortMenuState.style}>
              {sortMenuGroups.map((entry) => {
                if ("isDivider" in entry && entry.isDivider) {
                  return <div key={entry.id} className="sort-menu-divider" />;
                }
                const row = entry as SortRowGroup;
                const isRowActive = Boolean(sortConfig && sortConfig.col === row.col);
                return (
                  <div key={row.col} className={`sort-menu-row${isRowActive ? " is-active" : ""}`} data-col={row.col}>
                    <span className="sort-row-label">{row.label}</span>
                    <div className="sort-row-actions">
                      {row.buttons.map((btn) => {
                        const isBtnActive = Boolean(sortConfig && sortConfig.id === btn.id);
                        return (
                          <button
                            key={btn.id}
                            type="button"
                            className={`sort-dir-btn${isBtnActive ? " is-active" : ""}`}
                            data-id={btn.id}
                            data-col={btn.col}
                            data-dir={btn.dir}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSortConfig({ id: btn.id, col: btn.col, dir: btn.dir, label: btn.fullLabel });
                              setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
                            }}
                          >
                            {btn.btnLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>,
            document.body
          )
        : null}

      {/* Details Modal Portal */}
      {typeof document !== "undefined" && detailsModalData
        ? createPortal(
            <div
              id="custom-details-modal"
              className="custom-details-modal-backdrop open"
              onClick={(e) => {
                if (e.target === e.currentTarget) setDetailsModalData(null);
              }}
            >
              <div className="custom-details-modal-dialog">
                <div className="modal-card-header">
                  <div className="modal-card-title-group">
                    <h2 className="modal-card-title">{detailsModalData.title}</h2>
                    <span className="modal-status-badge">{detailsModalData.status}</span>
                  </div>
                  <div className="modal-card-actions">
                    <button
                      type="button"
                      className="modal-edit-btn"
                      id="modal-edit-action-btn"
                      onClick={() => {
                        const title = detailsModalData.title;
                        setDetailsModalData(null);
                        showToast(`Editing ${title}...`, "info");
                      }}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                        <path d="m15 5 4 4" />
                      </svg>
                      <span>Edit {detailsModalData.entityType}</span>
                    </button>
                    <button
                      type="button"
                      className="modal-close-icon-btn"
                      id="modal-close-icon-btn"
                      aria-label="Close modal"
                      onClick={() => setDetailsModalData(null)}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="modal-info-box">
                  <div className="modal-info-label">Created At</div>
                  <div className="modal-info-value">{detailsModalData.createdAt}</div>
                </div>

                <div className="modal-section-title">{detailsModalData.sectionTitle}</div>
                <div className="modal-subtable-wrapper">
                  <table className="modal-subtable">
                    <thead>
                      <tr>
                        <th>File Name</th>
                        <th>Status</th>
                        <th>Arrival Date</th>
                        <th>Expenses</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailsModalData.subtable.map((row, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 600, color: "#FFFFFF" }}>{row.fileName}</td>
                          <td>
                            <span className="subtable-status-pill">{row.status}</span>
                          </td>
                          <td style={{ color: "#94A3B8" }}>{row.arrivalDate}</td>
                          <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "#FFFFFF" }}>{row.expenses}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
