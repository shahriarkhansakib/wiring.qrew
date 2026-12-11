"use client";

import React from "react";
import { createPortal } from "react-dom";
import { Badge, Button, Modal } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type { DetailsModalEntry } from "@/lib/types";
import {
  TABLE_COLUMNS,
  type ColKey,
  type SortConfig,
  type SortMenuEntry,
  type SortRowGroup,
} from "./types";
import styles from "./table-portals.module.css";

interface TablePortalsProps {
  colFilterMenuState: {
    open: boolean;
    col: ColKey | null;
    menuVars: Record<string, string>;
  };
  colFilterMenuRef: React.RefObject<HTMLDivElement | null>;
  colFilterMenuItems: string[];
  activeCellFilters: Record<ColKey, string | null>;
  columnFilters: Record<ColKey, string>;
  onSelectColFilterItem: (col: ColKey, val: string) => void;
  sortMenuState: {
    open: boolean;
    focusCol: ColKey | null;
    anchorKey: string | null;
    menuVars: Record<string, string>;
  };
  sortMenuRef: React.RefObject<HTMLDivElement | null>;
  sortMenuGroups: SortMenuEntry[];
  sortConfig: SortConfig | null;
  onSelectSortConfig: (next: SortConfig) => void;
  detailsModalData: DetailsModalEntry | null;
  onCloseDetailsModal: () => void;
  onEditDetailsEntity: (title: string) => void;
}

export function TablePortals({
  colFilterMenuState,
  colFilterMenuRef,
  colFilterMenuItems,
  activeCellFilters,
  columnFilters,
  onSelectColFilterItem,
  sortMenuState,
  sortMenuRef,
  sortMenuGroups,
  sortConfig,
  onSelectSortConfig,
  detailsModalData,
  onCloseDetailsModal,
  onEditDetailsEntity,
}: TablePortalsProps) {
  return (
    <>
      {typeof document !== "undefined" && colFilterMenuState.open && colFilterMenuState.col
        ? createPortal(
            <div
              ref={colFilterMenuRef}
              id="ui-col-filter-menu"
              role="menu"
              aria-label={`Filter ${TABLE_COLUMNS.find((c) => c.id === colFilterMenuState.col)?.label || colFilterMenuState.col}`}
              className={`${styles.sortMenu} ${styles.colFilterMenu} ${styles.sortMenuOpen}`}
              style={{
                "--local-menu-top": colFilterMenuState.menuVars["--local-menu-top"],
                "--local-menu-bottom": colFilterMenuState.menuVars["--local-menu-bottom"],
                "--local-menu-left": colFilterMenuState.menuVars["--local-menu-left"],
                "--local-menu-right": colFilterMenuState.menuVars["--local-menu-right"],
                "--local-menu-min-width": colFilterMenuState.menuVars["--local-menu-min-width"],
              }}
            >
              <div className={styles.colFilterHeader}>
                Filter {TABLE_COLUMNS.find((c) => c.id === colFilterMenuState.col)?.label || colFilterMenuState.col}
              </div>
              {colFilterMenuItems.length === 0 ? (
                <div className={styles.colFilterEmpty}>No matching items</div>
              ) : (
                colFilterMenuItems.map((val) => {
                  const activeCol = colFilterMenuState.col!;
                  const currentSel = activeCellFilters[activeCol] || columnFilters[activeCol].trim();
                  const isSelected = Boolean(currentSel && currentSel.toLowerCase() === val.toLowerCase());
                  return (
                    <Button
                      key={val}
                      type="button"
                      variant="ghost"
                      size="sm"
                      role="menuitemcheckbox"
                      aria-checked={isSelected}
                      className={`${styles.sortMenuItem}${isSelected ? ` ${styles.sortMenuItemActive}` : ""}`}
                      data-val={val}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectColFilterItem(activeCol, val);
                      }}
                    >
                      <span>{val}</span>
                      <span className={styles.sortItemCheck}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </span>
                    </Button>
                  );
                })
              )}
            </div>,
            document.body,
          )
        : null}

      {typeof document !== "undefined" && sortMenuState.open
        ? createPortal(
            <div
              ref={sortMenuRef}
              id="ui-sort-menu"
              className={`${styles.sortMenu} ${styles.sortMenuOpen}`}
              style={{
                "--local-menu-top": sortMenuState.menuVars["--local-menu-top"],
                "--local-menu-bottom": sortMenuState.menuVars["--local-menu-bottom"],
                "--local-menu-left": sortMenuState.menuVars["--local-menu-left"],
                "--local-menu-right": sortMenuState.menuVars["--local-menu-right"],
                "--local-menu-min-width": sortMenuState.menuVars["--local-menu-min-width"],
              }}
            >
              {sortMenuGroups.map((entry) => {
                if ("isDivider" in entry && entry.isDivider) {
                  return <div key={entry.id} className={styles.sortMenuDivider} />;
                }
                const row = entry as SortRowGroup;
                const isRowActive = Boolean(sortConfig && sortConfig.col === row.col);
                return (
                  <div
                    key={row.col}
                    className={`${styles.sortMenuRow}${isRowActive ? ` ${styles.sortMenuRowActive}` : ""}`}
                    data-col={row.col}
                  >
                    <span className={styles.sortRowLabel}>{row.label}</span>
                    <div className={styles.sortRowActions}>
                      {row.buttons.map((btn) => {
                        const isBtnActive = Boolean(sortConfig && sortConfig.id === btn.id);
                        return (
                          <Button
                            key={btn.id}
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={`${styles.sortDirBtn}${isBtnActive ? ` ${styles.sortDirBtnActive}` : ""}`}
                            data-id={btn.id}
                            data-col={btn.col}
                            data-dir={btn.dir}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectSortConfig({
                                id: btn.id,
                                col: btn.col,
                                dir: btn.dir,
                                label: btn.fullLabel,
                              });
                            }}
                          >
                            {btn.btnLabel}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}

      {detailsModalData ? (
        <Modal
          open
          onClose={onCloseDetailsModal}
          title={detailsModalData.title}
          size="md"
          id="custom-details-modal"
          headerExtra={
            <div className={styles.modalHeaderExtras}>
              <Badge variant="success">{detailsModalData.status}</Badge>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                id="modal-edit-action-btn"
                onClick={() => onEditDetailsEntity(detailsModalData.title)}
              >
                <QrewIcon name="edit" size={13} />
                <span>Edit {detailsModalData.entityType}</span>
              </Button>
            </div>
          }
        >
          <div className={styles.modalInfoBox}>
            <div className={styles.modalInfoLabel}>Created At</div>
            <div className={styles.modalInfoValue}>{detailsModalData.createdAt}</div>
          </div>

          <div className={styles.modalSectionTitle}>{detailsModalData.sectionTitle}</div>
          <div className={styles.modalSubtableWrapper}>
            <table className={styles.modalSubtable}>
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
                    <td className={styles.subtableFileCell}>{row.fileName}</td>
                    <td>
                      <span className={styles.subtableStatusPill}>{row.status}</span>
                    </td>
                    <td className={styles.subtableDateCell}>{row.arrivalDate}</td>
                    <td className={styles.subtableAmountCell}>{row.expenses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
