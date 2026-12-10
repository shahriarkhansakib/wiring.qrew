"use client";

import React from "react";
import { Button, QrewIcon } from "@/components/ui";
import type { HeaderGridCell } from "@/lib/types";
import { getCellCapabilities } from "./header-grid";
import styles from "./FileDetailsGrid.module.css";

export interface DividerState {
  hLine?: { top: number; insertRow: number };
  vLine?: { left: number; insertCol: number };
}

export interface ContextMenuState {
  cellRow: number;
  cellCol: number;
  x: number;
  y: number;
}

interface FileDetailsGridHeaderProps {
  gridMode: "normal" | "edit";
  onAutoBalance: () => void;
  onToggleMode: () => void;
  onOpenAddField: () => void;
}

export function FileDetailsGridHeader({
  gridMode,
  onAutoBalance,
  onToggleMode,
  onOpenAddField,
}: FileDetailsGridHeaderProps) {
  return (
    <div className={styles.header}>
      <div className={styles.heading}>
        <span>FILE DETAILS</span>
      </div>
      <div className={styles.actions}>
        <Button
          variant="ghost"
          size="sm"
          id="btn-auto-balance-grid"
          className={styles.headerBtn}
          title="Auto-balance grid layout"
          leftIcon={<QrewIcon name="grid" size={13} />}
          onClick={onAutoBalance}
        >
          Auto
        </Button>

        <Button
          variant="ghost"
          size="sm"
          id="btn-toggle-grid-mode"
          className={`${styles.headerBtn} ${styles.toggleBtn} ${
            gridMode === "edit" ? styles.toggleBtnActive : ""
          }`.trim()}
          title={gridMode === "edit" ? "Save & Exit Edit Mode" : "Edit Names and Values"}
          leftIcon={<QrewIcon name={gridMode === "edit" ? "check" : "edit"} size={13} />}
          onClick={onToggleMode}
        >
          {gridMode === "edit" ? "Done" : "Edit"}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          id="btn-add-header-field"
          className={styles.headerBtn}
          title="Add Field"
          leftIcon={<QrewIcon name="plus" size={14} />}
          onClick={onOpenAddField}
        >
          Add Field
        </Button>
      </div>
    </div>
  );
}

interface GridProximityOverlayProps {
  dividerState: DividerState | null;
  onRowHoverChange: (hovering: boolean) => void;
  onColHoverChange: (hovering: boolean) => void;
  onInsertRow: (row: number) => void;
  onInsertCol: (col: number) => void;
}

export function GridProximityOverlay({
  dividerState,
  onRowHoverChange,
  onColHoverChange,
  onInsertRow,
  onInsertCol,
}: GridProximityOverlayProps) {
  return (
    <div className={styles.proximityOverlay} id="grid-proximity-overlay">
      <div
        id="grid-divider-hline"
        className={`${styles.dividerLine} ${
          dividerState?.hLine ? styles.hLine : styles.lineHidden
        }`}
        style={{
          "--local-top": dividerState?.hLine ? `${dividerState.hLine.top}px` : undefined,
        }}
      >
        <Button
          variant="primary"
          size="sm"
          iconOnly
          id="btn-insert-row"
          className={`${styles.insertBtn} ${styles.hBadge}`}
          title="Insert Row"
          aria-label="Insert Row"
          onMouseEnter={() => onRowHoverChange(true)}
          onMouseLeave={() => onRowHoverChange(false)}
          onClick={(e) => {
            e.stopPropagation();
            onRowHoverChange(false);
            if (dividerState?.hLine) onInsertRow(dividerState.hLine.insertRow);
          }}
        >
          <QrewIcon name="plus" size={11} />
        </Button>
      </div>

      <div
        id="grid-divider-vline"
        className={`${styles.dividerLine} ${
          dividerState?.vLine ? styles.vLine : styles.lineHidden
        }`}
        style={{
          "--local-left": dividerState?.vLine ? `${dividerState.vLine.left}px` : undefined,
        }}
      >
        <Button
          variant="primary"
          size="sm"
          iconOnly
          id="btn-insert-col"
          className={`${styles.insertBtn} ${styles.vBadge}`}
          title="Insert Column"
          aria-label="Insert Column"
          onMouseEnter={() => onColHoverChange(true)}
          onMouseLeave={() => onColHoverChange(false)}
          onClick={(e) => {
            e.stopPropagation();
            onColHoverChange(false);
            if (dividerState?.vLine) onInsertCol(dividerState.vLine.insertCol);
          }}
        >
          <QrewIcon name="plus" size={11} />
        </Button>
      </div>
    </div>
  );
}

interface CellContextMenuProps {
  menuRef: React.RefObject<HTMLDivElement | null>;
  contextMenu: ContextMenuState;
  menuCaps: ReturnType<typeof getCellCapabilities>;
  menuCell: HeaderGridCell | null;
  onAction: (action: string) => void;
}

export function CellContextMenu({
  menuRef,
  contextMenu,
  menuCaps,
  menuCell,
  onAction,
}: CellContextMenuProps) {
  return (
    <div
      ref={menuRef}
      id="cell-context-menu"
      className={styles.contextMenu}
      style={{
        "--local-menu-x": `${contextMenu.x}px`,
        "--local-menu-y": `${contextMenu.y}px`,
      }}
    >
      <div className={styles.menuRow}>
        <span className={styles.menuLabel}>Merge</span>
        <div className={styles.menuActions}>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canMergeLeft}
            onClick={() => onAction("merge-left")}
          >
            Left
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canMergeRight}
            onClick={() => onAction("merge-right")}
          >
            Right
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canMergeUp}
            onClick={() => onAction("merge-up")}
          >
            Up
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canMergeDown}
            onClick={() => onAction("merge-down")}
          >
            Down
          </Button>
        </div>
      </div>

      {menuCaps.canSplit ? (
        <div className={styles.menuRow}>
          <span className={styles.menuLabel}>Split Cell</span>
          <div className={styles.menuActions}>
            <Button
              size="sm"
              variant="ghost"
              className={styles.menuActionBtn}
              onClick={() => onAction("split")}
            >
              Unmerge
            </Button>
          </div>
        </div>
      ) : null}

      <div className={styles.menuDivider} />

      <div className={styles.menuRow}>
        <span className={styles.menuLabel}>Insert Row</span>
        <div className={styles.menuActions}>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            onClick={() => onAction("ins-row-above")}
          >
            Above
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            onClick={() => onAction("ins-row-below")}
          >
            Below
          </Button>
        </div>
      </div>

      <div className={styles.menuRow}>
        <span className={styles.menuLabel}>Insert Column</span>
        <div className={styles.menuActions}>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canInsertCol}
            onClick={() => onAction("ins-col-left")}
          >
            Left
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canInsertCol}
            onClick={() => onAction("ins-col-right")}
          >
            Right
          </Button>
        </div>
      </div>

      <div className={styles.menuDivider} />

      <div className={styles.menuRow}>
        <span className={styles.menuLabel}>Switch in Row</span>
        <div className={styles.menuActions}>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canSwitchRowLeft}
            onClick={() => onAction("switch-row-left")}
          >
            Left
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canSwitchRowRight}
            onClick={() => onAction("switch-row-right")}
          >
            Right
          </Button>
        </div>
      </div>

      <div className={styles.menuRow}>
        <span className={styles.menuLabel}>Switch in Col</span>
        <div className={styles.menuActions}>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canSwitchColAbove}
            onClick={() => onAction("switch-col-above")}
          >
            Above
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={styles.menuActionBtn}
            disabled={!menuCaps.canSwitchColBelow}
            onClick={() => onAction("switch-col-below")}
          >
            Below
          </Button>
        </div>
      </div>

      <div className={styles.menuDivider} />

      <div className={styles.menuRow}>
        <span className={styles.menuLabel}>Delete</span>
        <div className={styles.menuActions}>
          <Button
            size="sm"
            variant="ghost"
            className={`${styles.menuActionBtn} ${styles.menuActionDanger}`}
            disabled={!menuCaps.canDeleteRow}
            onClick={() => onAction("del-row")}
          >
            Row
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={`${styles.menuActionBtn} ${styles.menuActionDanger}`}
            disabled={!menuCaps.canDeleteCol}
            onClick={() => onAction("del-col")}
          >
            Column
          </Button>
        </div>
      </div>

      {menuCell && !menuCell.empty ? (
        <div className={styles.menuRow}>
          <span className={styles.menuLabel}>Clear Field</span>
          <div className={styles.menuActions}>
            <Button
              size="sm"
              variant="ghost"
              className={`${styles.menuActionBtn} ${styles.menuActionDanger}`}
              onClick={() => onAction("clear-cell")}
            >
              Clear
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
