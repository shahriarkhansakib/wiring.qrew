"use client";

import React from "react";
import { Button, Input, QrewIcon } from "@/components/ui";
import type { HeaderGridCell } from "@/lib/types";
import { formatFieldLabel, getCleanFieldValue } from "./header-grid";
import styles from "./FileDetailsGrid.module.css";

interface FileDetailsGridCellProps {
  cell: HeaderGridCell;
  gridMode: "normal" | "edit";
  colsCount: number;
  rowsCount: number;
  isSelected: boolean;
  isDragging: boolean;
  hoveredDelRow: number | null;
  hoveredDelCol: number | null;
  recentlyInsertedCol: number | null;
  onCellClick: (e: React.MouseEvent, cell: HeaderGridCell) => void;
  onContextMenu: (e: React.MouseEvent, cell: HeaderGridCell) => void;
  onOpenAddFieldModal: (row: number, col: number) => void;
  onOpenCellMenu: (e: React.MouseEvent<HTMLButtonElement>, cell: HeaderGridCell) => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, cellId: string, row: number, col: number) => void;
  onDragEnd: () => void;
  onUpdateCell: (
    row: number,
    col: number,
    patch: Partial<Pick<HeaderGridCell, "key" | "label" | "value">>,
    sanitizeKeyOnBlur?: boolean
  ) => void;
  onHoverDelRow: (row: number | null) => void;
  onHoverDelCol: (col: number | null) => void;
  onDeleteRow: (row: number) => void;
  onDeleteCol: (col: number) => void;
}

export function FileDetailsGridCell({
  cell,
  gridMode,
  colsCount,
  rowsCount,
  isSelected,
  isDragging,
  hoveredDelRow,
  hoveredDelCol,
  recentlyInsertedCol,
  onCellClick,
  onContextMenu,
  onOpenAddFieldModal,
  onOpenCellMenu,
  onDragStart,
  onDragEnd,
  onUpdateCell,
  onHoverDelRow,
  onHoverDelCol,
  onDeleteRow,
  onDeleteCol,
}: FileDetailsGridCellProps) {
  const rSpan = cell.rowspan || 1;
  const cSpan = cell.colspan || 1;
  const showDelRowBadge = gridMode !== "edit" && rowsCount > 1 && cell.col + cSpan >= colsCount;
  const showDelColBadge = gridMode !== "edit" && colsCount > 1 && cell.row + rSpan >= rowsCount;
  const isRowSpanHover =
    hoveredDelRow !== null && hoveredDelRow >= cell.row && hoveredDelRow < cell.row + rSpan;
  const isColDelHover =
    hoveredDelCol !== null && hoveredDelCol >= cell.col && hoveredDelCol < cell.col + cSpan;
  const isColEntering = recentlyInsertedCol === cell.col;

  const keyDisplay = (cell.key || "").toUpperCase();
  const labelDisplay = (cell.label || "").trim() || formatFieldLabel(cell.key || "");
  const valDisplay = getCleanFieldValue(cell.value);

  const handleInputMouseDown = (e: React.MouseEvent<HTMLInputElement>) => {
    if (gridMode !== "edit") return;
    if (document.activeElement !== e.currentTarget) {
      e.currentTarget.dataset.justFocused = "true";
    }
  };

  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement>, isValueInput: boolean) => {
    if (gridMode !== "edit") return;
    const inp = e.currentTarget;
    const trimmed = inp.value.trim();
    if (trimmed === "—" || trimmed === "-" || trimmed === "–") {
      if (isValueInput) onUpdateCell(cell.row, cell.col, { value: "" });
      return;
    }
    const len = inp.value.length;
    if (len > 0) {
      window.requestAnimationFrame(() => {
        try {
          inp.setSelectionRange(len, len);
        } catch {}
      });
    }
  };

  const handleInputMouseUp = (e: React.MouseEvent<HTMLInputElement>) => {
    if (gridMode !== "edit") return;
    const inp = e.currentTarget;
    if (inp.dataset.justFocused === "true") {
      inp.dataset.justFocused = "false";
      const len = inp.value.length;
      if (len > 0) {
        try {
          inp.setSelectionRange(len, len);
        } catch {}
      }
    }
  };

  return (
    <td
      data-grid-cell=""
      data-cellid={cell.id}
      data-row={cell.row}
      data-col={cell.col}
      rowSpan={rSpan > 1 ? rSpan : undefined}
      colSpan={cSpan > 1 ? cSpan : undefined}
      className={[
        styles.tdCell,
        cell.empty ? styles.tdEmptySlot : "",
        isSelected ? styles.isSelected : "",
        isRowSpanHover ? `${styles.rowDeleteHover} ${styles.isDeleteHover}` : "",
        isColDelHover ? `${styles.colDeleteHover} ${styles.isDeleteHover}` : "",
        isColEntering ? styles.tdColEntering : "",
        isDragging ? styles.isDragPlaceholder : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={(e) => onCellClick(e, cell)}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e, cell);
      }}
    >
      {cell.empty ? (
        <div
          data-grid-empty=""
          className={styles.emptySlot}
          data-row={cell.row}
          data-col={cell.col}
          data-cellid={`cell_empty_${cell.id}`}
        >
          <Button
            variant="ghost"
            size="sm"
            className={styles.slotAddBtn}
            data-row={cell.row}
            data-col={cell.col}
            title="Add Field to Cell"
            leftIcon={<QrewIcon name="plus" size={13} />}
            onClick={(e) => {
              e.stopPropagation();
              onOpenAddFieldModal(cell.row, cell.col);
            }}
          >
            Add Field
          </Button>
        </div>
      ) : (
        <div
          data-grid-combo=""
          className={`${styles.comboCell}${isDragging ? ` ${styles.isDragging}` : ""}`}
          data-cellid={cell.id}
          data-row={cell.row}
          data-col={cell.col}
          draggable={gridMode === "normal"}
          onDragStart={(e) => onDragStart(e, cell.id, cell.row, cell.col)}
          onDragEnd={onDragEnd}
        >
          <div className={styles.keyBox} title={`Field Token Key: ${cell.key || ""}`}>
            <Input
              size="sm"
              containerClassName={styles.inlineFieldWrap}
              className={styles.keyInput}
              data-row={cell.row}
              data-col={cell.col}
              value={keyDisplay}
              placeholder="KEY"
              spellCheck={false}
              readOnly={gridMode === "normal"}
              draggable={false}
              aria-label={`Token key for ${labelDisplay}`}
              onMouseDown={handleInputMouseDown}
              onFocus={(e) => handleInputFocus(e, false)}
              onMouseUp={handleInputMouseUp}
              onChange={(e) => onUpdateCell(cell.row, cell.col, { key: e.target.value })}
              onBlur={(e) => onUpdateCell(cell.row, cell.col, { key: e.target.value }, true)}
            />
          </div>

          <div className={styles.valBox}>
            <Input
              size="sm"
              containerClassName={styles.inlineFieldWrap}
              className={styles.valInput}
              data-row={cell.row}
              data-col={cell.col}
              value={valDisplay}
              readOnly={gridMode === "normal"}
              draggable={false}
              placeholder="—"
              aria-label={`Value for ${labelDisplay}`}
              onMouseDown={handleInputMouseDown}
              onFocus={(e) => handleInputFocus(e, true)}
              onMouseUp={handleInputMouseUp}
              onChange={(e) => onUpdateCell(cell.row, cell.col, { value: e.target.value })}
            />
          </div>

          <div className={styles.comboActions}>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              className={styles.cellOptionsBtn}
              title="Cell options"
              aria-label="Cell options"
              onClick={(e) => onOpenCellMenu(e, cell)}
            >
              <QrewIcon name="moreVertical" size={13} />
            </Button>
          </div>
        </div>
      )}

      {showDelRowBadge
        ? Array.from({ length: rSpan }).map((_, sr) => {
            const actualRow = cell.row + sr;
            const isBtnHover = hoveredDelRow === actualRow;
            return (
              <Button
                key={`del_r_${actualRow}`}
                variant="ghost"
                size="sm"
                iconOnly
                className={`${styles.deleteRowBtn}${isBtnHover ? ` ${styles.deleteBadgeHovered}` : ""}`}
                data-row={actualRow}
                style={{
                  "--local-span-top": rSpan > 1 ? `${((sr / rSpan) * 100).toFixed(1)}%` : undefined,
                  "--local-span-height": rSpan > 1 ? `${(100 / rSpan).toFixed(1)}%` : undefined,
                }}
                title={`Delete Row ${actualRow + 1}`}
                aria-label={`Delete Row ${actualRow + 1}`}
                onMouseEnter={() => onHoverDelRow(actualRow)}
                onMouseLeave={() => onHoverDelRow(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteRow(actualRow);
                }}
              >
                <QrewIcon name="close" size={12} />
              </Button>
            );
          })
        : null}

      {showDelColBadge
        ? Array.from({ length: cSpan }).map((_, sc) => {
            const actualCol = cell.col + sc;
            const isBtnHover = hoveredDelCol === actualCol;
            return (
              <Button
                key={`del_c_${actualCol}`}
                variant="ghost"
                size="sm"
                iconOnly
                className={`${styles.deleteColBtn}${isBtnHover ? ` ${styles.deleteBadgeHovered}` : ""}`}
                data-col={actualCol}
                style={{
                  "--local-span-left": cSpan > 1 ? `${((sc / cSpan) * 100).toFixed(1)}%` : undefined,
                  "--local-span-width": cSpan > 1 ? `${(100 / cSpan).toFixed(1)}%` : undefined,
                }}
                title={`Delete Column ${actualCol + 1}`}
                aria-label={`Delete Column ${actualCol + 1}`}
                onMouseEnter={() => onHoverDelCol(actualCol)}
                onMouseLeave={() => onHoverDelCol(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteCol(actualCol);
                }}
              >
                <QrewIcon name="close" size={12} />
              </Button>
            );
          })
        : null}
    </td>
  );
}
