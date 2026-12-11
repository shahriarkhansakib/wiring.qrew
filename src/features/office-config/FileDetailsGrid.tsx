"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { sanitizeToken } from "@/lib/dag-formula-engine";
import type { HeaderGridCell, InvoiceTemplate } from "@/lib/types";
import { FileDetailsGridCell } from "./FileDetailsGridCell";
import {
  CellContextMenu,
  FileDetailsGridHeader,
  GridProximityOverlay,
  type ContextMenuState,
  type DividerState,
} from "./FileDetailsGridToolbar";
import {
  autoBalanceGrid,
  clearGridCell,
  cloneTemplate,
  deleteGridCol,
  deleteGridRow,
  ensureHeaderGrid,
  formatFieldLabel,
  getCellCapabilities,
  getCleanFieldValue,
  insertGridCol,
  insertGridRow,
  MAX_GRID_COLS,
  mergeGridCell,
  splitGridCell,
  switchGridCellDirection,
  syncGridToHeaderFields,
} from "./header-grid";
import { useFileDetailsGridDrag } from "./useFileDetailsGridDrag";
import styles from "./FileDetailsGrid.module.css";

interface FileDetailsGridProps {
  template: InvoiceTemplate;
  onChangeTemplate: (next: InvoiceTemplate) => void;
  onOpenAddFieldModal: (targetRow?: number, targetCol?: number) => void;
}

export function FileDetailsGrid({
  template,
  onChangeTemplate,
  onOpenAddFieldModal,
}: FileDetailsGridProps) {
  const { showToast } = useUiFeedback();
  const [gridMode, setGridMode] = useState<"normal" | "edit">("normal");
  const [selectedCells, setSelectedCells] = useState<Set<string>>(() => new Set());
  const [anchorCell, setAnchorCell] = useState<{ row: number; col: number } | null>(null);
  const [dividerState, setDividerState] = useState<DividerState | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [hoveredDelRow, setHoveredDelRow] = useState<number | null>(null);
  const [hoveredDelCol, setHoveredDelCol] = useState<number | null>(null);
  const [recentlyInsertedRow, setRecentlyInsertedRow] = useState<number | null>(null);
  const [recentlyInsertedCol, setRecentlyInsertedCol] = useState<number | null>(null);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isHoveringRowInsertRef = useRef(false);
  const isHoveringColInsertRef = useRef(false);
  const hLineActiveRef = useRef(false);
  const vLineActiveRef = useRef(false);

  const grid = useMemo(() => ensureHeaderGrid(cloneTemplate(template)), [template]);

  const {
    draggingCellId,
    isAnimatingRef,
    liveDragRef,
    commitWithFLIP,
    handleCellDragStart,
    handleCellDragEnd,
    handleWrapDragOver,
    handleWrapDragLeave,
    handleWrapDrop,
  } = useFileDetailsGridDrag({
    template,
    grid,
    wrapRef,
    tableRef,
    onChangeTemplate,
    onClearDivider: () => setDividerState(null),
  });

  const rows = useMemo(() => {
    const grouped: HeaderGridCell[][] = Array.from({ length: grid.rowsCount }, () => []);
    for (const cell of grid.cells) {
      if (cell.row >= 0 && cell.row < grid.rowsCount) grouped[cell.row].push(cell);
    }
    return grouped;
  }, [grid]);

  useEffect(() => {
    hLineActiveRef.current = Boolean(dividerState?.hLine);
    vLineActiveRef.current = Boolean(dividerState?.vLine);
  }, [dividerState]);

  useEffect(() => {
    if (!contextMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setContextMenu(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (selectedCells.size === 0) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedCells(new Set());
        setAnchorCell(null);
      }
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [selectedCells.size]);

  useEffect(() => {
    if (recentlyInsertedRow === null) return;
    const t = window.setTimeout(() => setRecentlyInsertedRow(null), 280);
    return () => window.clearTimeout(t);
  }, [recentlyInsertedRow]);

  useEffect(() => {
    if (recentlyInsertedCol === null) return;
    const t = window.setTimeout(() => setRecentlyInsertedCol(null), 280);
    return () => window.clearTimeout(t);
  }, [recentlyInsertedCol]);

  const handleToggleMode = () => {
    setContextMenu(null);
    setGridMode((prev) => {
      const next = prev === "normal" ? "edit" : "normal";
      if (next === "edit") {
        setSelectedCells(new Set());
        showToast("Edit Mode: Click fields to edit", "info");
      } else {
        showToast("Normal Mode: Select, multi-select, or drag cells", "info");
      }
      return next;
    });
  };

  const handleAutoBalance = () => {
    if (isAnimatingRef.current) return;
    setContextMenu(null);
    setSelectedCells(new Set());
    const balanced = autoBalanceGrid(template);
    commitWithFLIP(() => balanced);
    const g = balanced.headerGrid;
    showToast(
      `Sheet auto-balanced (${g?.colsCount || 2} columns, ${g?.rowsCount || 1} rows)`,
      "success"
    );
  };

  const handleInsertRow = (insertRow: number) => {
    if (isAnimatingRef.current) return;
    setDividerState(null);
    setContextMenu(null);
    setRecentlyInsertedRow(insertRow);
    onChangeTemplate(insertGridRow(template, insertRow));
    showToast(`Row added at position ${insertRow + 1}`, "info");
  };

  const handleInsertCol = (insertCol: number) => {
    if (isAnimatingRef.current) return;
    setDividerState(null);
    setContextMenu(null);
    const res = insertGridCol(template, insertCol);
    if (res.error) {
      showToast(res.error, "warning");
      return;
    }
    setRecentlyInsertedCol(insertCol);
    onChangeTemplate(res.template);
    showToast(`Column added at position ${insertCol + 1}`, "info");
  };

  const handleDeleteRow = (targetRow: number) => {
    if (isAnimatingRef.current) return;
    setContextMenu(null);
    setHoveredDelRow(null);
    setDividerState(null);

    const snapshot = cloneTemplate(template);
    const res = deleteGridRow(template, targetRow);
    if (res.error) {
      showToast(res.error, "warning");
      return;
    }
    const msg =
      res.removedFieldsCount > 0
        ? `Row ${targetRow + 1} deleted (${res.removedFieldsCount} field${res.removedFieldsCount > 1 ? "s" : ""} removed)`
        : "Empty row deleted";

    onChangeTemplate(res.template);
    showToast(msg, "info", res.removedFieldsCount > 0 ? 4500 : 3200, {
      label: "Undo",
      onClick: () => {
        commitWithFLIP(() => {
          setRecentlyInsertedRow(targetRow);
          return snapshot;
        });
        showToast(`Row ${targetRow + 1} restored`, "success");
      },
    });
  };

  const handleDeleteCol = (targetCol: number) => {
    if (isAnimatingRef.current) return;
    setContextMenu(null);
    setHoveredDelCol(null);
    setDividerState(null);

    const snapshot = cloneTemplate(template);
    const res = deleteGridCol(template, targetCol);
    if (res.error) {
      showToast(res.error, "warning");
      return;
    }
    const msg =
      res.removedFieldsCount > 0
        ? `Column ${targetCol + 1} deleted (${res.removedFieldsCount} field${res.removedFieldsCount > 1 ? "s" : ""} removed)`
        : "Empty column deleted";

    onChangeTemplate(res.template);
    showToast(msg, "info", res.removedFieldsCount > 0 ? 4500 : 3200, {
      label: "Undo",
      onClick: () => {
        commitWithFLIP(() => {
          setRecentlyInsertedCol(targetCol);
          return snapshot;
        });
        showToast(`Column ${targetCol + 1} restored`, "success");
      },
    });
  };

  const updateCellContent = (
    cellRow: number,
    cellCol: number,
    patch: Partial<Pick<HeaderGridCell, "key" | "label" | "value">>,
    sanitizeKeyOnBlur = false
  ) => {
    const next = cloneTemplate(template);
    const nextGrid = ensureHeaderGrid(next);
    const target = nextGrid.cells.find((c) => c.row === cellRow && c.col === cellCol);
    if (!target) return;

    target.empty = false;
    if (patch.key !== undefined) {
      const normalized = sanitizeKeyOnBlur
        ? sanitizeToken(patch.key, target.key || "FIELD")
        : patch.key.toUpperCase();
      target.key = normalized;
      target.label = formatFieldLabel(normalized);
    }
    if (patch.label !== undefined && patch.key === undefined) {
      target.label = patch.label;
      if (patch.label.trim()) target.key = sanitizeToken(patch.label, target.key || "FIELD");
    }
    if (patch.value !== undefined) target.value = getCleanFieldValue(patch.value);

    syncGridToHeaderFields(next);
    onChangeTemplate(next);
  };

  const handleCellClick = (e: React.MouseEvent, cell: HeaderGridCell) => {
    if (gridMode !== "normal" || (e.target as HTMLElement).closest("button")) return;
    const coord = `${cell.row},${cell.col}`;
    if (e.shiftKey && anchorCell) {
      const rMin = Math.min(anchorCell.row, cell.row);
      const rMax = Math.max(anchorCell.row, cell.row);
      const cMin = Math.min(anchorCell.col, cell.col);
      const cMax = Math.max(anchorCell.col, cell.col);
      const nextSel = new Set<string>();
      for (const cItem of grid.cells) {
        if (cItem.row >= rMin && cItem.row <= rMax && cItem.col >= cMin && cItem.col <= cMax) {
          nextSel.add(`${cItem.row},${cItem.col}`);
        }
      }
      setSelectedCells(nextSel);
    } else if (e.ctrlKey || e.metaKey) {
      setSelectedCells((prev) => {
        const next = new Set(prev);
        if (next.has(coord)) next.delete(coord);
        else next.add(coord);
        return next;
      });
      setAnchorCell({ row: cell.row, col: cell.col });
    } else {
      setSelectedCells(new Set([coord]));
      setAnchorCell({ row: cell.row, col: cell.col });
    }
  };

  const handleOpenCellMenuAtCoords = (
    clientRight: number,
    clientLeft: number,
    clientBottom: number,
    cell: HeaderGridCell
  ) => {
    const wrapEl = wrapRef.current;
    if (!wrapEl) return;
    const wrapRect = wrapEl.getBoundingClientRect();
    const menuWidth = 236;
    const rightSpaceMenuX = clientRight - wrapRect.left + 4;
    const rawX =
      rightSpaceMenuX + menuWidth > wrapRect.width
        ? clientLeft - wrapRect.left - menuWidth - 4
        : rightSpaceMenuX;
    const rawY = clientBottom - wrapRect.top + 4;
    setContextMenu({
      cellRow: cell.row,
      cellCol: cell.col,
      x: Math.max(4, rawX),
      y: Math.max(4, rawY),
    });
  };

  const handleMouseMoveWrap = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      draggingCellId ||
      liveDragRef.current ||
      !wrapRef.current ||
      !tableRef.current ||
      target?.closest(`.${styles.deleteRowBtn}, .${styles.deleteColBtn}`)
    ) {
      if (dividerState) setDividerState(null);
      return;
    }
    if (
      contextMenu ||
      isHoveringRowInsertRef.current ||
      target?.closest("#btn-insert-row") ||
      isHoveringColInsertRef.current ||
      target?.closest("#btn-insert-col")
    ) {
      return;
    }

    const wrapRect = wrapRef.current.getBoundingClientRect();
    const tableRect = tableRef.current.getBoundingClientRect();
    const mX = e.clientX;
    const mY = e.clientY;
    if (
      mX < tableRect.left - 40 ||
      mX > tableRect.right + 40 ||
      mY < tableRect.top - 40 ||
      mY > tableRect.bottom + 40
    ) {
      if (dividerState) setDividerState(null);
      return;
    }

    const trs = Array.from(tableRef.current.querySelectorAll("tbody > tr"));
    let nearestRowY: number | null = null;
    let minRowDist = Infinity;
    let targetRowIdx = 0;
    if (trs.length > 0) {
      const top0 = trs[0].getBoundingClientRect().top;
      minRowDist = Math.abs(mY - top0);
      nearestRowY = top0;
      trs.forEach((tr, idx) => {
        const btm = tr.getBoundingClientRect().bottom;
        const dist = Math.abs(mY - btm);
        if (dist < minRowDist) {
          minRowDist = dist;
          nearestRowY = btm;
          targetRowIdx = idx + 1;
        }
      });
    }

    const closeThreshold = 10;
    const latchThreshold = 18;
    const canShowH =
      nearestRowY !== null &&
      minRowDist <= (hLineActiveRef.current ? latchThreshold : closeThreshold) &&
      mX - tableRect.left >= -32 &&
      mX - tableRect.left <= (hLineActiveRef.current ? 64 : 56);

    let canShowV = false;
    let nearestColX: number | null = null;
    let targetColIdx = 0;
    if (grid.colsCount < MAX_GRID_COLS) {
      const colW = tableRect.width / grid.colsCount;
      let minColDist = Infinity;
      for (let c = 0; c <= grid.colsCount; c++) {
        const colX = tableRect.left + colW * c;
        const dist = Math.abs(mX - colX);
        if (dist < minColDist) {
          minColDist = dist;
          nearestColX = colX;
          targetColIdx = c;
        }
      }
      canShowV =
        nearestColX !== null &&
        minColDist <= (vLineActiveRef.current ? latchThreshold : closeThreshold) &&
        mY - tableRect.top >= -32 &&
        mY - tableRect.top <= (vLineActiveRef.current ? 52 : 44);
    }

    let showH = canShowH;
    let showV = canShowV;
    if (showH && showV && nearestRowY !== null && nearestColX !== null) {
      if (
        Math.hypot(mX - tableRect.left, mY - nearestRowY) <=
        Math.hypot(mX - nearestColX, mY - tableRect.top)
      ) {
        showV = false;
      } else {
        showH = false;
      }
    }

    const hLine =
      showH && nearestRowY !== null
        ? { top: nearestRowY - wrapRect.top, insertRow: targetRowIdx }
        : undefined;
    const vLine =
      showV && nearestColX !== null
        ? { left: nearestColX - wrapRect.left, insertCol: targetColIdx }
        : undefined;
    setDividerState((prev) => {
      if (
        prev?.hLine?.insertRow === hLine?.insertRow &&
        prev?.hLine?.top === hLine?.top &&
        prev?.vLine?.insertCol === vLine?.insertCol &&
        prev?.vLine?.left === vLine?.left
      ) {
        return prev;
      }
      return !hLine && !vLine ? null : { hLine, vLine };
    });
  };

  const menuCaps = useMemo(
    () => (contextMenu ? getCellCapabilities(grid, contextMenu.cellRow, contextMenu.cellCol) : null),
    [grid, contextMenu]
  );
  const menuCell = useMemo(
    () =>
      contextMenu
        ? grid.cells.find((c) => c.row === contextMenu.cellRow && c.col === contextMenu.cellCol) || null
        : null,
    [grid, contextMenu]
  );

  const runContextAction = (act: string) => {
    if (!contextMenu) return;
    const { cellRow: r, cellCol: c } = contextMenu;
    const cell = grid.cells.find((item) => item.row === r && item.col === c);
    const rSpan = cell?.rowspan || 1;
    const cSpan = cell?.colspan || 1;
    setContextMenu(null);
    const ops: Record<string, () => void> = {
      "merge-left": () => commitWithFLIP(() => mergeGridCell(template, r, c, "left")),
      "merge-right": () => commitWithFLIP(() => mergeGridCell(template, r, c, "right")),
      "merge-up": () => commitWithFLIP(() => mergeGridCell(template, r, c, "up")),
      "merge-down": () => commitWithFLIP(() => mergeGridCell(template, r, c, "down")),
      split: () => commitWithFLIP(() => splitGridCell(template, r, c)),
      "ins-row-above": () => handleInsertRow(r),
      "ins-row-below": () => handleInsertRow(r + rSpan),
      "ins-col-left": () => handleInsertCol(c),
      "ins-col-right": () => handleInsertCol(c + cSpan),
      "switch-row-left": () => commitWithFLIP(() => switchGridCellDirection(template, r, c, "left")),
      "switch-row-right": () => commitWithFLIP(() => switchGridCellDirection(template, r, c, "right")),
      "switch-col-above": () => commitWithFLIP(() => switchGridCellDirection(template, r, c, "above")),
      "switch-col-below": () => commitWithFLIP(() => switchGridCellDirection(template, r, c, "below")),
      "del-row": () => handleDeleteRow(r),
      "del-col": () => handleDeleteCol(c),
      "clear-cell": () => onChangeTemplate(clearGridCell(template, r, c)),
    };
    ops[act]?.();
  };

  return (
    <section className={styles.card}>
      <FileDetailsGridHeader
        gridMode={gridMode}
        onAutoBalance={handleAutoBalance}
        onToggleMode={handleToggleMode}
        onOpenAddField={() => onOpenAddFieldModal()}
      />

      <div
        id="file-table-wrap"
        ref={wrapRef}
        className={`${styles.tableWrap}${draggingCellId ? ` ${styles.isDraggingActive}` : ""}`}
        onMouseMove={handleMouseMoveWrap}
        onMouseLeave={(e) => {
          const related = e.relatedTarget;
          if (related instanceof Element && related.closest("#grid-divider-hline, #grid-divider-vline")) return;
          if (!isHoveringRowInsertRef.current && !isHoveringColInsertRef.current) setDividerState(null);
        }}
        onDragOver={handleWrapDragOver}
        onDragLeave={handleWrapDragLeave}
        onDrop={handleWrapDrop}
      >
        <GridProximityOverlay
          dividerState={dividerState}
          onRowHoverChange={(v) => {
            isHoveringRowInsertRef.current = v;
          }}
          onColHoverChange={(v) => {
            isHoveringColInsertRef.current = v;
          }}
          onInsertRow={handleInsertRow}
          onInsertCol={handleInsertCol}
        />

        <table
          ref={tableRef}
          id="file-details-table"
          className={`${styles.table} ${gridMode === "edit" ? styles.modeEdit : styles.modeNormal}`}
        >
          <colgroup>
            {Array.from({ length: grid.colsCount }).map((_, idx) => (
              <col
                key={idx}
                className={styles.gridCol}
                style={{ "--local-col-width": `${(100 / grid.colsCount).toFixed(2)}%` }}
              />
            ))}
          </colgroup>
          <tbody>
            {rows.map((rowCells, rIdx) => (
              <tr
                key={`row_${rIdx}`}
                data-row={rIdx}
                className={[
                  styles.tableRow,
                  hoveredDelRow === rIdx ? `${styles.rowDeleteHover} ${styles.isDeleteHover}` : "",
                  recentlyInsertedRow === rIdx ? styles.gridRowEntering : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {rowCells.map((cell) => (
                  <FileDetailsGridCell
                    key={cell.id}
                    cell={cell}
                    gridMode={gridMode}
                    colsCount={grid.colsCount}
                    rowsCount={grid.rowsCount}
                    isSelected={selectedCells.has(`${cell.row},${cell.col}`)}
                    isDragging={draggingCellId === cell.id}
                    hoveredDelRow={hoveredDelRow}
                    hoveredDelCol={hoveredDelCol}
                    recentlyInsertedCol={recentlyInsertedCol}
                    onCellClick={handleCellClick}
                    onContextMenu={(e, c) => handleOpenCellMenuAtCoords(e.clientX, e.clientX, e.clientY, c)}
                    onOpenAddFieldModal={onOpenAddFieldModal}
                    onOpenCellMenu={(e, c) => {
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      handleOpenCellMenuAtCoords(r.right, r.left, r.bottom, c);
                    }}
                    onDragStart={handleCellDragStart}
                    onDragEnd={handleCellDragEnd}
                    onUpdateCell={updateCellContent}
                    onHoverDelRow={(r) => {
                      if (r !== null) setDividerState(null);
                      setHoveredDelRow(r);
                    }}
                    onHoverDelCol={(c) => {
                      if (c !== null) setDividerState(null);
                      setHoveredDelCol(c);
                    }}
                    onDeleteRow={handleDeleteRow}
                    onDeleteCol={handleDeleteCol}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {contextMenu && menuCaps ? (
          <CellContextMenu
            menuRef={menuRef}
            contextMenu={contextMenu}
            menuCaps={menuCaps}
            menuCell={menuCell}
            onAction={runContextAction}
          />
        ) : null}
      </div>
    </section>
  );
}
