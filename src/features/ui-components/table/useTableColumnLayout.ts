"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mergeVisibleColOrder } from "./table-helpers";
import {
  DEFAULT_WIDTHS,
  MIN_COLUMN_WIDTHS,
  TABLE_COLUMNS,
  type AllColKey,
  type ViewMode,
} from "./types";

export interface PointerDragState {
  startOrder: AllColKey[];
  draggedCol: AllColKey;
  startIndex: number;
  targetIndex: number;
  deltaY: number;
  step: number;
}

/** Manages column order, visibility, widths, resize drag, and view-menu drag reorder. */
export function useTableColumnLayout({
  embedded,
  currentTab,
  viewMode,
}: {
  embedded: boolean;
  currentTab: "active" | "archived";
  viewMode: ViewMode;
}) {
  const [columnOrder, setColumnOrder] = useState<AllColKey[]>(() =>
    TABLE_COLUMNS.map((c) => c.id),
  );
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
  const [pointerDrag, setPointerDrag] = useState<PointerDragState | null>(null);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const viewWrapRef = useRef<HTMLDivElement | null>(null);
  const viewMenuRef = useRef<HTMLDivElement | null>(null);
  const justDraggedRef = useRef(false);

  const isColumnShown = useCallback(
    (colId: AllColKey) =>
      Boolean(columnVisibility[colId]) && (colId !== "archivedAt" || currentTab === "archived"),
    [columnVisibility, currentTab],
  );

  const orderedColumns = useMemo(
    () =>
      columnOrder
        .map((id) => TABLE_COLUMNS.find((c) => c.id === id))
        .filter((c): c is { id: AllColKey; label: string } => Boolean(c)),
    [columnOrder],
  );

  const menuColumns = useMemo(() => {
    const order = pointerDrag ? pointerDrag.startOrder : columnOrder;
    return order
      .map((id) => TABLE_COLUMNS.find((c) => c.id === id))
      .filter((c): c is { id: AllColKey; label: string } =>
        Boolean(c && (c.id !== "archivedAt" || currentTab === "archived")),
      );
  }, [pointerDrag, columnOrder, currentTab]);

  const visibleColCount = useMemo(
    () => Math.max(1, orderedColumns.filter((col) => isColumnShown(col.id)).length),
    [orderedColumns, isColumnShown],
  );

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

  const otherVisibleWidthSum = useMemo(
    () =>
      orderedColumns.reduce((sum, col) => {
        if (col.id === "actions" || !isColumnShown(col.id)) return sum;
        return sum + colWidths[col.id];
      }, 0),
    [orderedColumns, isColumnShown, colWidths],
  );

  const effectiveActionsWidth = useMemo(() => {
    if (!columnVisibility.actions) return 0;
    if (wrapperWidth > 0) {
      return Math.max(colWidths.actions, wrapperWidth - otherVisibleWidthSum);
    }
    return colWidths.actions;
  }, [columnVisibility.actions, wrapperWidth, otherVisibleWidthSum, colWidths.actions]);

  const isActionsExpanded = Boolean(
    columnVisibility.actions &&
      wrapperWidth > 0 &&
      wrapperWidth - otherVisibleWidthSum > colWidths.actions + 1,
  );

  const totalTableWidth = useMemo(
    () => otherVisibleWidthSum + effectiveActionsWidth,
    [otherVisibleWidthSum, effectiveActionsWidth],
  );

  const handleViewItemMouseDown = (e: React.MouseEvent<HTMLDivElement>, colId: AllColKey) => {
    if (e.button !== 0) return;
    const menuEl = viewMenuRef.current;
    if (!menuEl) return;

    const itemEls = Array.from(menuEl.querySelectorAll<HTMLElement>("[data-view-menu-item]"));
    if (itemEls.length < 2) return;

    const startY = e.clientY;
    const baseOrder = [...columnOrder];
    const startOrder = menuColumns.map((c) => c.id);
    const startIndex = startOrder.indexOf(colId);
    if (startIndex === -1) return;

    const firstRect = itemEls[0].getBoundingClientRect();
    const lastRect = itemEls[itemEls.length - 1].getBoundingClientRect();
    const selfRect = e.currentTarget.getBoundingClientRect();
    const step =
      itemEls.length > 1 ? itemEls[1].getBoundingClientRect().top - firstRect.top : selfRect.height;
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
        Math.min(startOrder.length - 1, Math.round(startIndex + clampedDelta / (step || 1))),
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

  const handleResizerMouseDown = (e: React.MouseEvent, col: AllColKey) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.pageX;
    const startWidth = col === "actions" ? effectiveActionsWidth : colWidths[col];
    setResizingCol(col);
    document.body.classList.add("is-resizing-col");

    const onMouseMove = (moveEv: MouseEvent) => {
      const minW = MIN_COLUMN_WIDTHS[col] || 85;
      setColWidths((prev) => ({
        ...prev,
        [col]: Math.max(minW, startWidth + moveEv.pageX - startX),
      }));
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

  return {
    columnOrder,
    columnVisibility,
    setColumnVisibility,
    colWidths,
    resizingCol,
    pointerDrag,
    wrapperRef,
    viewWrapRef,
    viewMenuRef,
    justDraggedRef,
    isColumnShown,
    orderedColumns,
    menuColumns,
    visibleColCount,
    effectiveActionsWidth,
    isActionsExpanded,
    totalTableWidth,
    handleViewItemMouseDown,
    handleResizerMouseDown,
    handleResizerDoubleClick,
  };
}
