"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import type { DataTableSortDirection } from "./data-table-engine";
import { computeDropdownPosition } from "./dropdown-menu";
import { Input } from "./input";
import styles from "./DataTable.module.css";

export interface DataTableHeaderMenuProps {
  header: string;
  sortable: boolean;
  filterable: boolean;
  sortDirection?: DataTableSortDirection;
  onSelectSort: (direction: DataTableSortDirection | null) => void;
  includeValue: string;
  excludeValue: string;
  emptyOnly: boolean;
  onChangeInclude: (val: string) => void;
  onChangeExclude: (val: string) => void;
  onToggleEmpty: () => void;
  /** The table holds one page of a longer list, so these tools cover that page only. */
  pageOnly: boolean;
}

/** The tools of one column behind one button, so headers stay as narrow as their label. */
export function DataTableHeaderMenu(props: DataTableHeaderMenuProps) {
  const { header, sortDirection, includeValue, excludeValue, emptyOnly } = props;
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();
  const isFiltered = Boolean(includeValue.trim() || excludeValue.trim() || emptyOnly);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={[styles.thToolBtn, isFiltered ? styles.thToolBtnActive : ""]
          .filter(Boolean)
          .join(" ")}
        aria-label={`${header} column tools${isFiltered ? ", filter active" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={isFiltered ? `${header} is filtered` : `Sort or filter ${header}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill={isFiltered ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 5h18l-7 8.5V19l-4 2v-7.5z" />
        </svg>
      </button>
      {open
        ? createPortal(
            <HeaderMenuPanel
              {...props}
              sortDirection={sortDirection}
              id={panelId}
              triggerRef={triggerRef}
              isFiltered={isFiltered}
              onClose={close}
            />,
            document.body
          )
        : null}
    </>
  );
}

function HeaderMenuPanel({
  id,
  triggerRef,
  isFiltered,
  onClose,
  header,
  sortable,
  filterable,
  sortDirection,
  onSelectSort,
  includeValue,
  excludeValue,
  emptyOnly,
  onChangeInclude,
  onChangeExclude,
  onToggleEmpty,
  pageOnly,
}: DataTableHeaderMenuProps & {
  id: string;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  isFiltered: boolean;
  onClose: (returnFocus: boolean) => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const trigger = triggerRef.current;
      const panel = panelRef.current;
      if (!trigger || !panel) return;
      const size = panel.getBoundingClientRect();
      const pos = computeDropdownPosition(
        trigger.getBoundingClientRect(),
        { width: size.width, height: size.height },
        { width: window.innerWidth, height: window.innerHeight },
        { align: "right" }
      );
      if (!pos.triggerVisible) {
        onClose(false);
        return;
      }
      panel.style.top = `${pos.top}px`;
      panel.style.left = `${pos.left}px`;
    };
    place();
    panelRef.current?.querySelector<HTMLElement>("input, button")?.focus();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [onClose, triggerRef]);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      onClose(false);
    };
    // Capture phase: a drawer or modal around the table must not close on the same Escape.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose(true);
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [onClose, triggerRef]);

  const selectSort = (direction: DataTableSortDirection) =>
    onSelectSort(sortDirection === direction ? null : direction);

  return (
    <div
      ref={panelRef}
      id={id}
      role="dialog"
      aria-label={`${header} column tools`}
      className={styles.headerMenu}
    >
      {filterable ? (
        <>
          <Input
            label="Contains"
            size="sm"
            value={includeValue}
            onChange={(e) => onChangeInclude(e.target.value)}
          />
          <Input
            label="Does not contain"
            size="sm"
            value={excludeValue}
            onChange={(e) => onChangeExclude(e.target.value)}
          />
          <Checkbox label="Only empty" checked={emptyOnly} onChange={onToggleEmpty} />
        </>
      ) : null}
      {sortable ? (
        <div className={styles.sortMenuRow}>
          <span className={styles.sortMenuCol}>Sort</span>
          <div className={styles.sortMenuBtns}>
            {(["asc", "desc"] as const).map((direction) => (
              <Button
                key={direction}
                size="sm"
                variant={sortDirection === direction ? "primary" : "ghost"}
                aria-pressed={sortDirection === direction}
                onClick={() => selectSort(direction)}
              >
                {direction === "asc" ? "Asc" : "Desc"}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      {isFiltered ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            onChangeInclude("");
            onChangeExclude("");
            if (emptyOnly) onToggleEmpty();
          }}
        >
          Clear filter
        </Button>
      ) : null}
      {pageOnly ? <p className={styles.pageNote}>Covers this page only, not the whole list.</p> : null}
    </div>
  );
}
