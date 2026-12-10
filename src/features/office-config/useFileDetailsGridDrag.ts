"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { HeaderGrid, InvoiceTemplate } from "@/lib/types";
import {
  evaluateCenterCrossingCol,
  evaluateCenterCrossingRow,
  shiftInsertGridCell,
  type GridColBound,
  type GridRowBound,
} from "./header-grid";
import styles from "./FileDetailsGrid.module.css";

interface PendingFlipAnimation {
  firstRects: Map<string, DOMRect>;
  prevRows: number;
}

export interface LiveDragState {
  sourceRow: number;
  sourceCol: number;
  currentRow: number;
  currentCol: number;
  cellId: string;
  startCursorX: number;
  startCursorY: number;
  initialRowCenter: number;
  initialColCenter: number;
  bounds: {
    rowBounds: GridRowBound[];
    colBounds: GridColBound[];
    rowHeight: number;
    colWidth: number;
  };
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  );
}

export function useFileDetailsGridDrag({
  template,
  grid,
  wrapRef,
  tableRef,
  onChangeTemplate,
  onClearDivider,
}: {
  template: InvoiceTemplate;
  grid: HeaderGrid;
  wrapRef: React.RefObject<HTMLDivElement | null>;
  tableRef: React.RefObject<HTMLTableElement | null>;
  onChangeTemplate: (next: InvoiceTemplate) => void;
  onClearDivider: () => void;
}) {
  const [draggingCellId, setDraggingCellId] = useState<string | null>(null);
  const isAnimatingRef = useRef(false);
  const pendingFlipRef = useRef<PendingFlipAnimation | null>(null);
  const animTimerRef = useRef<number | null>(null);
  const liveDragRef = useRef<LiveDragState | null>(null);

  const captureFirstRects = (): Map<string, DOMRect> => {
    const firstRects = new Map<string, DOMRect>();
    const wrapEl = wrapRef.current;
    if (!wrapEl) return firstRects;

    wrapEl.querySelectorAll<HTMLElement>("[data-grid-combo][data-cellid]").forEach((el) => {
      const id = el.getAttribute("data-cellid");
      if (id) firstRects.set(id, el.getBoundingClientRect());
    });
    return firstRects;
  };

  const commitWithFLIP = (buildNext: () => InvoiceTemplate) => {
    if (isAnimatingRef.current) return;
    if (prefersReducedMotion()) {
      onChangeTemplate(buildNext());
      return;
    }
    pendingFlipRef.current = {
      firstRects: captureFirstRects(),
      prevRows: grid.rowsCount,
    };
    isAnimatingRef.current = true;
    onChangeTemplate(buildNext());
  };

  useIsomorphicLayoutEffect(() => {
    const pending = pendingFlipRef.current;
    if (!pending) return;
    pendingFlipRef.current = null;

    const wrapEl = wrapRef.current;
    const tableEl = tableRef.current;
    if (!wrapEl || !tableEl) {
      isAnimatingRef.current = false;
      return;
    }

    if (animTimerRef.current) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }

    const { firstRects, prevRows } = pending;
    const animatedEls: HTMLElement[] = [];

    wrapEl.querySelectorAll<HTMLElement>("[data-grid-combo][data-cellid]").forEach((el) => {
      const cellId = el.getAttribute("data-cellid");
      if (!cellId) return;
      const first = firstRects.get(cellId);
      if (!first) return;
      const last = el.getBoundingClientRect();
      const dx = (first.left || 0) - (last.left || 0);
      const dy = (first.top || 0) - (last.top || 0);
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        el.style.transition = "none";
        el.style.transform = `translate(${dx}px, ${dy}px)`;
        animatedEls.push(el);
      }
    });

    const addedRows: HTMLElement[] = [];
    if (grid.rowsCount > prevRows) {
      const tbody = tableEl.querySelector("tbody");
      if (tbody) {
        for (let r = prevRows; r < grid.rowsCount; r++) {
          const tr = tbody.children[r] as HTMLElement | undefined;
          if (tr) {
            tr.classList.add(styles.gridRowEntering);
            addedRows.push(tr);
          }
        }
      }
    }

    void wrapEl.offsetHeight;

    const rafId = window.requestAnimationFrame(() => {
      animatedEls.forEach((el) => {
        el.style.transition = "transform var(--motion-duration-slow) var(--motion-ease-emphasized)";
        el.style.transform = "";
      });
    });

    animTimerRef.current = window.setTimeout(() => {
      animatedEls.forEach((el) => {
        el.style.transition = "";
        el.style.transform = "";
      });
      addedRows.forEach((tr) => tr.classList.remove(styles.gridRowEntering));
      isAnimatingRef.current = false;
      animTimerRef.current = null;
    }, 300);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [template, grid.rowsCount, wrapRef, tableRef]);

  const resetLiveDragVisuals = () => {
    const wrapEl = wrapRef.current;
    const tableEl = tableRef.current;
    if (!wrapEl || !tableEl) return;

    tableEl
      .querySelectorAll<HTMLElement>("[data-grid-cell], [data-grid-combo], [data-grid-empty]")
      .forEach((el) => {
        el.style.transform = "";
        el.style.transition = "";
        el.style.zIndex = "";
      });
    wrapEl.querySelectorAll(`.${styles.isDragPlaceholder}`).forEach((el) => {
      el.classList.remove(styles.isDragPlaceholder);
    });
    wrapEl.querySelectorAll(`.${styles.isDragging}`).forEach((el) => {
      el.classList.remove(styles.isDragging);
    });
  };

  const measureGridBounds = (): LiveDragState["bounds"] => {
    const tableEl = tableRef.current;
    if (!tableEl) return { rowBounds: [], colBounds: [], rowHeight: 38, colWidth: 200 };

    const tableRect = tableEl.getBoundingClientRect();
    const tbody = tableEl.querySelector("tbody");
    const trs = tbody
      ? Array.from(tbody.children).filter(
          (tr) => !tr.classList.contains(styles.gridRowCollapsing)
        )
      : [];

    const rowBounds: GridRowBound[] = trs.map((tr, idx) => {
      const rect = tr.getBoundingClientRect();
      return {
        row: idx,
        top: rect.top,
        bottom: rect.bottom,
        height: rect.height || 38,
        mid: (rect.top + rect.bottom) / 2,
      };
    });

    const colsCount = Math.max(grid.colsCount || 1, 1);
    const colWidth = tableRect.width > 0 ? tableRect.width / colsCount : 200;
    const colBounds: GridColBound[] = [];
    for (let c = 0; c < colsCount; c++) {
      const left = tableRect.left + c * colWidth;
      const right = left + colWidth;
      colBounds.push({ col: c, left, right, mid: (left + right) / 2 });
    }

    return { rowBounds, colBounds, rowHeight: rowBounds[0]?.height || 38, colWidth };
  };

  const updateLiveDragDisplacements = (
    sRow: number,
    sCol: number,
    curRow: number,
    curCol: number,
    bounds: LiveDragState["bounds"]
  ) => {
    const wrapEl = wrapRef.current;
    const tableEl = tableRef.current;
    if (!wrapEl || !tableEl) return;

    const rowH = bounds.rowHeight || 38;
    const colW = bounds.colWidth || 200;

    tableEl
      .querySelectorAll<HTMLElement>("[data-grid-cell], [data-grid-combo], [data-grid-empty]")
      .forEach((el) => {
        el.style.transform = "";
        el.style.transition =
          "transform var(--motion-duration-base) var(--motion-ease-emphasized)";
        el.style.zIndex = "";
      });
    wrapEl.querySelectorAll(`.${styles.isDragPlaceholder}`).forEach((el) => {
      el.classList.remove(styles.isDragPlaceholder);
    });

    const getTd = (r: number, c: number) =>
      tableEl.querySelector<HTMLElement>(`td[data-grid-cell][data-row="${r}"][data-col="${c}"]`);
    const getInner = (r: number, c: number) =>
      getTd(r, c)?.querySelector<HTMLElement>("[data-grid-combo], [data-grid-empty]") || null;

    getTd(curRow, curCol)?.classList.add(styles.isDragPlaceholder);
    const srcTd = getTd(sRow, sCol);
    const draggedInner = srcTd?.querySelector<HTMLElement>("[data-grid-combo]") || null;

    if (curCol === sCol) {
      if (curRow > sRow) {
        for (let r = sRow + 1; r <= curRow; r++) {
          const inner = getInner(r, sCol);
          if (inner && inner !== draggedInner) inner.style.transform = `translateY(-${rowH}px)`;
        }
        if (draggedInner) draggedInner.style.transform = `translateY(${(curRow - sRow) * rowH}px)`;
      } else if (curRow < sRow) {
        for (let r = curRow; r < sRow; r++) {
          const inner = getInner(r, sCol);
          if (inner && inner !== draggedInner) inner.style.transform = `translateY(${rowH}px)`;
        }
        if (draggedInner) draggedInner.style.transform = `translateY(-${(sRow - curRow) * rowH}px)`;
      }
    } else {
      for (let r = sRow + 1; r < grid.rowsCount; r++) {
        const inner = getInner(r, sCol);
        if (inner && inner !== draggedInner) inner.style.transform = `translateY(-${rowH}px)`;
      }
      for (let r = curRow; r < grid.rowsCount; r++) {
        const inner = getInner(r, curCol);
        if (inner && inner !== draggedInner) inner.style.transform = `translateY(${rowH}px)`;
      }
      if (draggedInner) {
        draggedInner.style.transform = `translate(${(curCol - sCol) * colW}px, ${(curRow - sRow) * rowH}px)`;
      }
    }
    if (draggedInner) draggedInner.style.zIndex = "35";
    if (srcTd) srcTd.style.zIndex = "35";
  };

  const handleCellDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    cellId: string,
    row: number,
    col: number
  ) => {
    const bounds = measureGridBounds();
    const elRect = e.currentTarget.getBoundingClientRect();
    const initialRowCenter = bounds.rowBounds[row]?.mid ?? (elRect.top + elRect.bottom) / 2;
    const initialColCenter = bounds.colBounds[col]?.mid ?? (elRect.left + elRect.right) / 2;

    liveDragRef.current = {
      sourceRow: row,
      sourceCol: col,
      currentRow: row,
      currentCol: col,
      cellId,
      startCursorX: e.clientX || initialColCenter,
      startCursorY: e.clientY || initialRowCenter,
      initialRowCenter,
      initialColCenter,
      bounds,
    };

    setDraggingCellId(cellId);
    onClearDivider();
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", cellId);
    }
  };

  const handleCellDragEnd = () => {
    resetLiveDragVisuals();
    liveDragRef.current = null;
    setDraggingCellId(null);
  };

  const handleWrapDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const live = liveDragRef.current;
    if (!live) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";

    const newRow = evaluateCenterCrossingRow(
      live.initialRowCenter + (e.clientY - live.startCursorY),
      live.bounds.rowBounds,
      live.currentRow
    );
    const newCol = evaluateCenterCrossingCol(
      live.initialColCenter + (e.clientX - live.startCursorX),
      live.bounds.colBounds,
      live.currentCol
    );

    if (newRow !== live.currentRow || newCol !== live.currentCol) {
      live.currentRow = newRow;
      live.currentCol = newCol;
      updateLiveDragDisplacements(
        live.sourceRow,
        live.sourceCol,
        newRow,
        newCol,
        live.bounds
      );
    }
  };

  const handleWrapDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    const live = liveDragRef.current;
    if (!live || !wrapRef.current) return;
    const related = e.relatedTarget;
    if (!(related instanceof Node) || !wrapRef.current.contains(related)) {
      live.currentRow = live.sourceRow;
      live.currentCol = live.sourceCol;
      updateLiveDragDisplacements(
        live.sourceRow,
        live.sourceCol,
        live.sourceRow,
        live.sourceCol,
        live.bounds
      );
    }
  };

  const handleWrapDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const live = liveDragRef.current;
    resetLiveDragVisuals();
    liveDragRef.current = null;
    setDraggingCellId(null);

    if (!live) return;
    const { sourceRow, sourceCol, currentRow, currentCol } = live;
    if (sourceRow !== currentRow || sourceCol !== currentCol) {
      commitWithFLIP(() =>
        shiftInsertGridCell(template, sourceRow, sourceCol, currentRow, currentCol)
      );
    }
  };

  return {
    draggingCellId,
    isAnimatingRef,
    liveDragRef,
    commitWithFLIP,
    handleCellDragStart,
    handleCellDragEnd,
    handleWrapDragOver,
    handleWrapDragLeave,
    handleWrapDrop,
  };
}
