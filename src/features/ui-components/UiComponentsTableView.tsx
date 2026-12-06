"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { QrewIcon } from "@/components/ui/Icons";
import { DETAILS_MODAL_DATA, INITIAL_EXPENSES } from "@/lib/seed-data";
import type { DetailsModalEntry, ExpenseRecord } from "@/lib/types";

type ColKey = "recordId" | "spentBy" | "category" | "amount" | "date" | "file";
type AllColKey = ColKey | "actions";

interface SortRowButton {
  id: string;
  col: ColKey;
  dir: "asc" | "desc";
  btnLabel: string;
  fullLabel: string;
}

interface SortRowGroup {
  isDivider?: false;
  col: ColKey;
  label: string;
  buttons: [SortRowButton, SortRowButton];
}

type SortMenuEntry = SortRowGroup | { isDivider: true; id: string };

const SORT_ROW_GROUPS: SortRowGroup[] = [
  {
    col: "date",
    label: "Date",
    buttons: [
      { id: "date-desc", col: "date", dir: "desc", btnLabel: "Newest", fullLabel: "Date (Newest)" },
      { id: "date-asc", col: "date", dir: "asc", btnLabel: "Oldest", fullLabel: "Date (Oldest)" },
    ],
  },
  {
    col: "spentBy",
    label: "Spent By",
    buttons: [
      { id: "spentBy-asc", col: "spentBy", dir: "asc", btnLabel: "A-Z", fullLabel: "Spent By (A-Z)" },
      { id: "spentBy-desc", col: "spentBy", dir: "desc", btnLabel: "Z-A", fullLabel: "Spent By (Z-A)" },
    ],
  },
  {
    col: "category",
    label: "Category",
    buttons: [
      { id: "category-asc", col: "category", dir: "asc", btnLabel: "A-Z", fullLabel: "Category (A-Z)" },
      { id: "category-desc", col: "category", dir: "desc", btnLabel: "Z-A", fullLabel: "Category (Z-A)" },
    ],
  },
  {
    col: "amount",
    label: "Amount",
    buttons: [
      { id: "amount-asc", col: "amount", dir: "asc", btnLabel: "Lowest", fullLabel: "Amount (Lowest)" },
      { id: "amount-desc", col: "amount", dir: "desc", btnLabel: "Highest", fullLabel: "Amount (Highest)" },
    ],
  },
  {
    col: "file",
    label: "File / Project",
    buttons: [
      { id: "file-asc", col: "file", dir: "asc", btnLabel: "A-Z", fullLabel: "File / Project (A-Z)" },
      { id: "file-desc", col: "file", dir: "desc", btnLabel: "Z-A", fullLabel: "File / Project (Z-A)" },
    ],
  },
  {
    col: "recordId",
    label: "File ID",
    buttons: [
      { id: "recordId-asc", col: "recordId", dir: "asc", btnLabel: "Asc (default)", fullLabel: "File ID (Asc) (default)" },
      { id: "recordId-desc", col: "recordId", dir: "desc", btnLabel: "Desc", fullLabel: "File ID (Desc)" },
    ],
  },
];

const SEARCH_MENU_COLS = new Set<ColKey>(["spentBy", "category", "file"]);

const TABLE_COLUMNS: Array<{ id: AllColKey; label: string }> = [
  { id: "recordId", label: "File ID" },
  { id: "spentBy", label: "Spent By" },
  { id: "category", label: "Category" },
  { id: "amount", label: "Amount" },
  { id: "date", label: "Date" },
  { id: "file", label: "File / Project" },
  { id: "actions", label: "Action" },
];

const DEFAULT_WIDTHS: Record<AllColKey, number> = {
  recordId: 140,
  spentBy: 220,
  category: 170,
  amount: 135,
  date: 150,
  file: 190,
  actions: 170,
};

const MIN_COLUMN_WIDTHS: Record<AllColKey, number> = {
  recordId: 100,
  spentBy: 95,
  category: 95,
  amount: 90,
  date: 85,
  file: 115,
  actions: 105,
};

function isEmptyValue(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  const str = String(val).trim();
  return str === "" || str === "-" || str === "—" || str === "N/A" || str === "None";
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

function getNextRecordId(records: ExpenseRecord[]): string {
  let maxNum = 0;
  for (const rec of records) {
    const m = /^REC-(\d+)$/i.exec(String(rec.recordId || "").trim());
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `REC-${String(maxNum + 1).padStart(3, "0")}`;
}

function getTodayFormattedDate(): string {
  return new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

function normalizeExpenseAmount(raw: string, fallbackAmount = "$0.00", fallbackNum = 0): { amount: string; numericAmount: number } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { amount: fallbackAmount, numericAmount: fallbackNum };
  }
  const cleanNumeric = trimmed.replace(/[$,\s]/g, "");
  const parsed = parseFloat(trimmed.replace(/[^0-9.]/g, ""));
  if (!Number.isNaN(parsed) && /^\d+(?:\.\d+)?$/.test(cleanNumeric)) {
    return { amount: `$${parsed.toFixed(2)}`, numericAmount: parsed };
  }
  return {
    amount: trimmed.startsWith("$") ? trimmed : `$${trimmed}`,
    numericAmount: !Number.isNaN(parsed) ? parsed : fallbackNum,
  };
}

function ExpenseRecordForm({
  item,
  defaultRecordId,
  submitLabel,
  onSave,
  onCancel,
}: {
  item: ExpenseRecord | null;
  defaultRecordId: string;
  submitLabel: string;
  onSave: (payload: Omit<ExpenseRecord, "id" | "archived">) => void;
  onCancel: () => void;
}) {
  const [recordId, setRecordId] = useState(item ? item.recordId : defaultRecordId);
  const [spentBy, setSpentBy] = useState(item ? item.spentBy : "");
  const [category, setCategory] = useState(item ? item.category : "Office");
  const [amount, setAmount] = useState(item ? item.amount : "");
  const [date, setDate] = useState(item ? item.date : getTodayFormattedDate());
  const [file, setFile] = useState(item ? item.file : "");
  const [description, setDescription] = useState(item ? item.description : "");

  return (
    <form
      id="expense-record-form"
      onSubmit={(e) => {
        e.preventDefault();
        const normalized = normalizeExpenseAmount(
          amount,
          item ? item.amount : "$0.00",
          item ? item.numericAmount : 0
        );
        onSave({
          recordId: recordId.trim() || defaultRecordId,
          spentBy: spentBy.trim() || item?.spentBy || "-",
          category,
          amount: normalized.amount,
          numericAmount: normalized.numericAmount,
          date: date.trim() || item?.date || getTodayFormattedDate(),
          file: file.trim() || item?.file || "-",
          description: description.trim() || "-",
        });
      }}
    >
      <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div className="form-row-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div className="form-group">
            <label className="form-label">
              File ID <span className="required">*</span>
            </label>
            <input
              type="text"
              className="form-input"
              id="edit-record-id"
              placeholder="e.g. REC-011"
              value={recordId}
              onChange={(e) => setRecordId(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">
              Spent By <span className="required">*</span>
            </label>
            <input
              type="text"
              className="form-input"
              id="edit-spent-by"
              placeholder="e.g. Sakib"
              value={spentBy}
              onChange={(e) => setSpentBy(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="form-row-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div className="form-group">
            <label className="form-label">
              Category <span className="required">*</span>
            </label>
            <select className="form-input" id="edit-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="Office">Office</option>
              <option value="MMD">MMD</option>
              <option value="Levy Fund">Levy Fund</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">
              Amount <span className="required">*</span>
            </label>
            <input
              type="text"
              className="form-input"
              id="edit-amount"
              placeholder="e.g. $250.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="form-row-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div className="form-group">
            <label className="form-label">
              Date <span className="required">*</span>
            </label>
            <input
              type="text"
              className="form-input"
              id="edit-date"
              placeholder="e.g. Dec 05, 2026"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">
              File / Project <span className="required">*</span>
            </label>
            <input
              type="text"
              className="form-input"
              id="edit-file"
              placeholder="e.g. Schumi 2"
              value={file}
              onChange={(e) => setFile(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Description / Notes</label>
          <input
            type="text"
            className="form-input"
            id="edit-desc"
            placeholder="Optional description or notes"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" id="btn-save-expense">
          {submitLabel}
        </button>
      </div>
    </form>
  );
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
  const [activeCellFilters, setActiveCellFilters] = useState<Record<ColKey, string | null>>({
    recordId: null,
    spentBy: null,
    category: null,
    amount: null,
    date: null,
    file: null,
  });
  const [columnFilters, setColumnFilters] = useState<Record<ColKey, string>>({
    recordId: "",
    spentBy: "",
    category: "",
    amount: "",
    date: "",
    file: "",
  });
  const [emptyFilters, setEmptyFilters] = useState<Record<ColKey, boolean>>({
    recordId: false,
    spentBy: false,
    category: false,
    amount: false,
    date: false,
    file: false,
  });
  const [openHeaderSearch, setOpenHeaderSearch] = useState<Record<ColKey, boolean>>({
    recordId: false,
    spentBy: false,
    category: false,
    amount: false,
    date: false,
    file: false,
  });
  const [sortConfig, setSortConfig] = useState<{ id: string; col: ColKey; dir: "asc" | "desc"; label: string } | null>({
    id: "recordId-asc",
    col: "recordId",
    dir: "asc",
    label: "File ID (Asc) (default)",
  });
  const [columnOrder, setColumnOrder] = useState<AllColKey[]>(() => TABLE_COLUMNS.map((c) => c.id));
  const [columnVisibility, setColumnVisibility] = useState<Record<AllColKey, boolean>>(() => ({
    recordId: true,
    spentBy: true,
    category: true,
    amount: true,
    date: !embedded,
    file: !embedded,
    actions: true,
  }));
  const [colWidths, setColWidths] = useState<Record<AllColKey, number>>({ ...DEFAULT_WIDTHS });
  const [wrapperWidth, setWrapperWidth] = useState(0);
  const [resizingCol, setResizingCol] = useState<AllColKey | null>(null);

  // Dropdown / Drag / Modal states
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
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const colFilterMenuRef = useRef<HTMLDivElement | null>(null);
  const justDraggedRef = useRef(false);
  const headerSearchInputRefs = useRef<Partial<Record<ColKey, HTMLInputElement | null>>>({});

  const orderedColumns = useMemo(() => {
    return columnOrder
      .map((id) => TABLE_COLUMNS.find((c) => c.id === id))
      .filter((c): c is { id: AllColKey; label: string } => Boolean(c));
  }, [columnOrder]);

  const menuColumns = useMemo(() => {
    const order = pointerDrag ? pointerDrag.startOrder : columnOrder;
    return order
      .map((id) => TABLE_COLUMNS.find((c) => c.id === id))
      .filter((c): c is { id: AllColKey; label: string } => Boolean(c));
  }, [pointerDrag, columnOrder]);

  const handleViewItemMouseDown = (e: React.MouseEvent<HTMLDivElement>, colId: AllColKey) => {
    if (e.button !== 0) return;
    const menuEl = viewMenuRef.current;
    if (!menuEl) return;

    const itemEls = Array.from(menuEl.querySelectorAll<HTMLElement>(".view-menu-item"));
    if (itemEls.length < 2) return;

    const startY = e.clientY;
    const startOrder = [...columnOrder];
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
        const nextOrder = [...startOrder];
        nextOrder.splice(startIndex, 1);
        nextOrder.splice(nextTargetIndex, 0, colId);
        setColumnOrder(nextOrder);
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
        const finalOrder = [...startOrder];
        finalOrder.splice(startIndex, 1);
        finalOrder.splice(currentTargetIndex, 0, colId);
        setColumnOrder(finalOrder);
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
  }, []);

  const otherVisibleWidthSum = useMemo(() => {
    return orderedColumns.reduce((sum, col) => {
      if (col.id === "actions" || !columnVisibility[col.id]) return sum;
      return sum + colWidths[col.id];
    }, 0);
  }, [orderedColumns, columnVisibility, colWidths]);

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

  // Close menus & empty header search boxes on outside click / scroll / resize / Escape
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (viewWrapRef.current && !viewWrapRef.current.contains(target) && !justDraggedRef.current) {
        setViewMenuOpen(false);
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
      if (tableRef.current) {
        setOpenHeaderSearch((prev) => {
          let changed = false;
          const next = { ...prev };
          (Object.keys(prev) as ColKey[]).forEach((col) => {
            if (prev[col] && !columnFilters[col]?.trim()) {
              const container = tableRef.current?.querySelector(`.th-search-container[data-col="${col}"]`);
              const insideColFilterMenu = colFilterMenuState.open && colFilterMenuState.col === col && colFilterMenuRef.current?.contains(target);
              if ((!container || !container.contains(target)) && !insideColFilterMenu) {
                next[col] = false;
                changed = true;
              }
            }
          });
          return changed ? next : prev;
        });
      }
    };

    const onScrollOrResize = () => {
      setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
      setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDetailsModalData(null);
        setViewMenuOpen(false);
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
    const spaceBelow = window.innerHeight - rect.bottom;
    const posStyle: React.CSSProperties = {
      position: "fixed",
      zIndex: 999999,
      minWidth: `${menuWidth}px`,
    };

    if (spaceBelow < 240 && rect.top > spaceBelow) {
      posStyle.top = "auto";
      posStyle.bottom = `${Math.max(8, window.innerHeight - rect.top + 6)}px`;
    } else {
      posStyle.top = `${rect.bottom + 6}px`;
      posStyle.bottom = "auto";
    }

    if (rect.left + menuWidth > window.innerWidth - 12) {
      posStyle.left = "auto";
      posStyle.right = `${Math.max(12, window.innerWidth - rect.right)}px`;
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
      setSortMenuState({ open: true, focusCol, anchorKey, style: posStyle });
    },
    [sortMenuState.open, sortMenuState.anchorKey]
  );

  // Filtered + Sorted list
  const { list, activeCount, archivedCount, hasAnyFilter } = useMemo(() => {
    const actCount = expenses.filter((e) => !e.archived).length;
    const archCount = expenses.filter((e) => e.archived).length;

    let rows = expenses.filter((e) => (currentTab === "active" ? !e.archived : e.archived));

    if (activeCellFilters.recordId) rows = rows.filter((r) => r.recordId === activeCellFilters.recordId);
    if (activeCellFilters.spentBy) rows = rows.filter((r) => r.spentBy === activeCellFilters.spentBy);
    if (activeCellFilters.category) rows = rows.filter((r) => r.category === activeCellFilters.category);
    if (activeCellFilters.amount) rows = rows.filter((r) => r.amount === activeCellFilters.amount);
    if (activeCellFilters.date) rows = rows.filter((r) => r.date === activeCellFilters.date);
    if (activeCellFilters.file) rows = rows.filter((r) => r.file === activeCellFilters.file);

    (Object.keys(columnFilters) as ColKey[]).forEach((col) => {
      const q = columnFilters[col]?.trim().toLowerCase();
      if (q) {
        rows = rows.filter((item) => (item[col] || "").toLowerCase().includes(q));
      }
    });

    (Object.keys(emptyFilters) as ColKey[]).forEach((col) => {
      if (emptyFilters[col]) {
        rows = rows.filter((item) => isEmptyValue(item[col]));
      }
    });

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      rows = rows.filter(
        (item) =>
          (item.recordId || "").toLowerCase().includes(q) ||
          item.spentBy.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.amount.toLowerCase().includes(q) ||
          item.date.toLowerCase().includes(q) ||
          item.file.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
      );
    }

    if (sortConfig && sortConfig.col) {
      const { col, dir } = sortConfig;
      rows = [...rows].sort((a, b) => {
        const valA = a[col];
        const valB = b[col];
        const emptyA = isEmptyValue(valA);
        const emptyB = isEmptyValue(valB);

        if (emptyA && !emptyB) return 1;
        if (!emptyA && emptyB) return -1;
        if (emptyA && emptyB) return 0;

        let diff = 0;
        if (col === "amount") {
          const numA = a.numericAmount != null ? a.numericAmount : parseFloat(String(valA).replace(/[^0-9.]/g, "")) || 0;
          const numB = b.numericAmount != null ? b.numericAmount : parseFloat(String(valB).replace(/[^0-9.]/g, "")) || 0;
          diff = dir === "asc" ? numA - numB : numB - numA;
        } else if (col === "date") {
          const timeA = new Date(valA).getTime() || 0;
          const timeB = new Date(valB).getTime() || 0;
          diff = dir === "asc" ? timeA - timeB : timeB - timeA;
        } else {
          const strA = String(valA || "").trim().toLowerCase();
          const strB = String(valB || "").trim().toLowerCase();
          diff =
            dir === "asc"
              ? strA.localeCompare(strB, undefined, { numeric: true, sensitivity: "base" })
              : strB.localeCompare(strA, undefined, { numeric: true, sensitivity: "base" });
        }

        if (diff !== 0) return diff;
        const idA = String(a.recordId || a.id);
        const idB = String(b.recordId || b.id);
        return dir === "asc" ? idA.localeCompare(idB) : idB.localeCompare(idA);
      });
    }

    const anyFilter = Boolean(
      Object.values(activeCellFilters).some(Boolean) ||
        Object.values(columnFilters).some((v) => v.trim().length > 0) ||
        Object.values(emptyFilters).some(Boolean) ||
        searchQuery.trim()
    );

    return { list: rows, activeCount: actCount, archivedCount: archCount, hasAnyFilter: anyFilter };
  }, [expenses, currentTab, activeCellFilters, columnFilters, emptyFilters, searchQuery, sortConfig]);

  const resetAllFilters = () => {
    setActiveCellFilters({ recordId: null, spentBy: null, category: null, amount: null, date: null, file: null });
    setColumnFilters({ recordId: "", spentBy: "", category: "", amount: "", date: "", file: "" });
    setEmptyFilters({ recordId: false, spentBy: false, category: false, amount: false, date: false, file: false });
    setOpenHeaderSearch({ recordId: false, spentBy: false, category: false, amount: false, date: false, file: false });
    setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
    setSearchQuery("");
  };

  // Excel-style Independent Column Resizing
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
      content: (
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
              setCurrentTab("active");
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
      content: (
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
        setExpenses((prev) => prev.map((r) => (r.id === item.id ? { ...r, archived: true } : r)));
        showToast(`Record ${item.recordId} moved to Archived`, "info");
      },
    });
  };

  const handleUnarchiveRecord = (item: ExpenseRecord) => {
    setExpenses((prev) => prev.map((r) => (r.id === item.id ? { ...r, archived: false } : r)));
    showToast(`Record ${item.recordId} restored to Active Records`, "success");
  };

  const sortMenuGroups = useMemo<SortMenuEntry[]>(() => {
    if (!sortMenuState.focusCol) {
      return [...SORT_ROW_GROUPS];
    }
    const focusGroup = SORT_ROW_GROUPS.filter((g) => g.col === sortMenuState.focusCol);
    const otherGroups = SORT_ROW_GROUPS.filter((g) => g.col !== sortMenuState.focusCol);
    return [...focusGroup, { isDivider: true, id: "div1" }, ...otherGroups];
  }, [sortMenuState.focusCol]);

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

  const renderTh = (colKey: ColKey, label: string) => {
    if (!columnVisibility[colKey]) return null;
    const isSearchActive = Boolean(columnFilters[colKey]);
    const isEmptyActive = Boolean(emptyFilters[colKey]);
    const isSortActive = Boolean(sortConfig && sortConfig.col === colKey);
    const isOpenSearch = openHeaderSearch[colKey] || isSearchActive;
    const width = colWidths[colKey];
    const isNarrowCol = width < 175;

    return (
      <th
        key={colKey}
        className={`resizable-th${isNarrowCol ? " is-narrow-col" : ""}`}
        data-col={colKey}
        style={{ width: `${width}px`, minWidth: `${width}px`, maxWidth: `${width}px` }}
      >
        <div className="th-header-inner">
          <span
            className="th-title-text"
            style={{ cursor: "pointer" }}
            title={`Click to sort by ${label}`}
            onClick={(e) => {
              e.stopPropagation();
              openSortMenu(e.currentTarget, colKey, `th-title-${colKey}`);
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
                    setOpenHeaderSearch((prev) => ({ ...prev, [colKey]: true }));
                    if (SEARCH_MENU_COLS.has(colKey)) {
                      openColFilterMenu(colKey, e.currentTarget);
                    }
                    setTimeout(() => headerSearchInputRefs.current[colKey]?.focus(), 50);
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
                  ref={(el) => {
                    headerSearchInputRefs.current[colKey] = el;
                  }}
                  type="text"
                  className="th-search-input"
                  placeholder="Search..."
                  data-col={colKey}
                  value={columnFilters[colKey]}
                  autoComplete="off"
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const val = e.target.value;
                    setColumnFilters((prev) => ({ ...prev, [colKey]: val }));
                    setActiveCellFilters((prev) => ({ ...prev, [colKey]: null }));
                  }}
                  onFocus={(e) => {
                    if (SEARCH_MENU_COLS.has(colKey) && (!colFilterMenuState.open || colFilterMenuState.col !== colKey)) {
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
                openSortMenu(e.currentTarget, colKey, `th-sort-${colKey}`);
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
        <div
          className={`col-resizer${resizingCol === colKey ? " resizing" : ""}`}
          title="Drag to resize column (double-click to reset)"
          onMouseDown={(e) => handleResizerMouseDown(e, colKey)}
          onDoubleClick={(e) => handleResizerDoubleClick(e, colKey)}
        />
      </th>
    );
  };

  return (
    <div className={`ui-table-container${embedded ? " ui-table-container--embedded" : ""}`}>
      {!embedded ? (
        <div className="ui-table-top-actions">
          <button
            type="button"
            className="btn-add-record"
            id="btn-add-record"
            title="Add a new expense record"
            onClick={openAddRecordModal}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>Add Record</span>
          </button>
        </div>
      ) : null}
      {/* Toolbar */}
      <div className="ui-table-toolbar">
        <div className="ui-toolbar-left">
          <div className="ui-segmented-control" role="tablist">
            <button
              type="button"
              className={`segmented-control-btn${currentTab === "active" ? " active" : ""}`}
              data-tab="active"
              id="tab-btn-active"
              title="View Active Clients"
              onClick={() => setCurrentTab("active")}
            >
              <span>Active Clients</span>
            </button>
            <button
              type="button"
              className={`segmented-control-btn${currentTab === "archived" ? " active" : ""}`}
              data-tab="archived"
              id="tab-btn-archived"
              title="View Archived"
              onClick={() => setCurrentTab("archived")}
            >
              <span>Archived</span>
            </button>
          </div>

          <div className="ui-search-wrap">
            <span className="ui-search-icon">
              <QrewIcon name="search" />
            </span>
            <input
              type="text"
              id="expense-table-search"
              className="ui-search-input"
              placeholder="Search records across all fields..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoComplete="off"
            />
          </div>

          {!embedded ? (
            <div className="ui-table-meta-badge" id="ui-table-badge">
              Showing {list.length} of {totalCount} {tabName} records
            </div>
          ) : null}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            id="btn-reset-filters"
            style={{ display: hasAnyFilter ? "inline-flex" : "none", padding: "3px 10px", fontSize: "12px" }}
            onClick={resetAllFilters}
          >
            Reset Filters ✕
          </button>
        </div>

        <div className="ui-toolbar-right">
          <div className="ui-sort-dropdown-wrap">
            <span className="sort-by-label">Sort by:</span>
            <button
              type="button"
              className={`btn-sort-toggle${sortMenuState.open && sortMenuState.anchorKey === "toolbar-sort" ? " is-active" : ""}`}
              id="btn-sort-toggle"
              aria-expanded={sortMenuState.open && sortMenuState.anchorKey === "toolbar-sort"}
              title="Sort records"
              onClick={(e) => {
                e.stopPropagation();
                openSortMenu(e.currentTarget, null, "toolbar-sort");
              }}
            >
              <span id="current-sort-label">{sortConfig ? sortConfig.label : "Default"}</span>
              <svg className="sort-chevron-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
          </div>

          <div className="ui-view-dropdown-wrap" ref={viewWrapRef}>
            <button
              type="button"
              className={`btn-view-toggle${viewMenuOpen ? " is-active" : ""}`}
              id="btn-view-toggle"
              aria-expanded={viewMenuOpen}
              title="Customize Columns"
              onClick={(e) => {
                e.stopPropagation();
                setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
                setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
                setViewMenuOpen((prev) => !prev);
              }}
            >
              <svg className="view-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
              className={`ui-view-menu${viewMenuOpen ? " is-open" : ""}${pointerDrag ? " is-reordering" : ""}`}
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
                      const visibleCount = Object.values(columnVisibility).filter(Boolean).length;
                      if (columnVisibility[col.id] && visibleCount <= 1) {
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

      {/* Data Table */}
      <div className="ui-data-table-wrapper" ref={wrapperRef}>
        <table
          ref={tableRef}
          className="ui-data-table"
          id="expense-data-table"
          style={{ width: `${totalTableWidth}px`, minWidth: 0 }}
        >
          <thead>
            <tr>
              {orderedColumns.map((col) => {
                if (col.id === "actions") {
                  if (!columnVisibility.actions) return null;
                  return (
                    <th
                      key="actions"
                      className={`resizable-th${isActionsExpanded ? " is-actions-expanded" : ""}`}
                      data-col="actions"
                      style={{
                        width: `${effectiveActionsWidth}px`,
                        minWidth: `${effectiveActionsWidth}px`,
                        maxWidth: `${effectiveActionsWidth}px`,
                      }}
                    >
                      <div className="th-header-inner">
                        <span className="th-title-text">Action</span>
                      </div>
                      <div
                        className={`col-resizer${resizingCol === "actions" ? " resizing" : ""}`}
                        title="Drag to resize column (double-click to reset)"
                        onMouseDown={(e) => handleResizerMouseDown(e, "actions")}
                        onDoubleClick={(e) => handleResizerDoubleClick(e, "actions")}
                      />
                    </th>
                  );
                }
                return renderTh(col.id, col.label);
              })}
            </tr>
          </thead>

          <tbody id="expense-table-body">
            {list.length === 0 ? (
              currentTab === "archived" && !hasAnyFilter ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "48px 20px" }}>
                    <div style={{ fontSize: "26px", marginBottom: "8px" }}>📦</div>
                    <div style={{ fontSize: "15px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "6px" }}>
                      No archived records
                    </div>
                    <div style={{ fontSize: "13px", color: "var(--text-muted)", marginBottom: "14px" }}>
                      Records archived from the Active tab will appear here. You can unarchive them anytime.
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm" id="btn-switch-to-active" onClick={() => setCurrentTab("active")}>
                      Go to Active Records
                    </button>
                  </td>
                </tr>
              ) : (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "48px 20px" }}>
                    <div style={{ fontSize: "15px", fontWeight: 600, color: "var(--text-primary)", marginBottom: "6px" }}>
                      No matching records found
                    </div>
                    <div style={{ fontSize: "13px", color: "var(--text-muted)", marginBottom: "14px" }}>
                      Try clearing cell filters or search queries
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm" id="btn-clear-search-empty" onClick={resetAllFilters}>
                      Reset All Filters
                    </button>
                  </td>
                </tr>
              )
            ) : (
              list.map((item) => {
                return (
                  <tr key={item.id} data-id={item.id}>
                    {orderedColumns.map((col) => {
                      if (!columnVisibility[col.id]) return null;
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
                            className={`filterable-cell${activeCellFilters.date === item.date ? " cell-filter-active" : ""}`}
                            data-col="date"
                            style={{ color: "var(--text-muted)", fontSize: "13px", whiteSpace: "nowrap" }}
                            title={`Click to filter by ${item.date}`}
                            onClick={() => handleCellClick("date", item.date)}
                          >
                            {renderHighlightedText(item.date, [columnFilters.date, searchQuery])}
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
                        <td key="actions" data-col="actions" className={isActionsExpanded ? "is-actions-expanded" : undefined}>
                          <div className="ui-table-actions">
                            <button
                              type="button"
                              className="btn-action-pill edit-btn"
                              data-action="edit"
                              title="Edit expense record"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditRecordModal(item);
                              }}
                            >
                              <QrewIcon name="edit" />
                              <span>Edit</span>
                            </button>
                            {item.archived ? (
                              <button
                                type="button"
                                className="btn-action-pill unarchive-btn"
                                data-action="unarchive"
                                title="Restore to Active records"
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
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn-action-pill archive-btn"
                                data-action="archive"
                                title="Archive expense record"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleArchiveRecord(item);
                                }}
                              >
                                <QrewIcon name="trash" />
                                <span>Archive</span>
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Column Search Item Menu Portal (Spent By, Category, File / Project) */}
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
