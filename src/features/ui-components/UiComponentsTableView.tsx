"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { QrewIcon } from "@/components/ui/Icons";
import { DETAILS_MODAL_DATA, INITIAL_EXPENSES } from "@/lib/seed-data";
import type { DetailsModalEntry, ExpenseRecord } from "@/lib/types";

type ColKey = "recordId" | "spentBy" | "category" | "amount" | "date" | "file";
type AllColKey = ColKey | "actions";

interface SortOption {
  id: string;
  col: ColKey | null;
  dir: "asc" | "desc" | null;
  label: string;
  isDivider?: boolean;
}

const SORT_OPTIONS: SortOption[] = [
  { id: "date-desc", col: "date", dir: "desc", label: "Date (Newest)" },
  { id: "date-asc", col: "date", dir: "asc", label: "Date (Oldest)" },
  { id: "spentBy-asc", col: "spentBy", dir: "asc", label: "Spent By (A-Z)" },
  { id: "spentBy-desc", col: "spentBy", dir: "desc", label: "Spent By (Z-A)" },
  { id: "category-asc", col: "category", dir: "asc", label: "Category (A-Z)" },
  { id: "category-desc", col: "category", dir: "desc", label: "Category (Z-A)" },
  { id: "amount-asc", col: "amount", dir: "asc", label: "Amount (Lowest)" },
  { id: "amount-desc", col: "amount", dir: "desc", label: "Amount (Highest)" },
  { id: "file-asc", col: "file", dir: "asc", label: "File / Project (A-Z)" },
  { id: "file-desc", col: "file", dir: "desc", label: "File / Project (Z-A)" },
  { id: "recordId-asc", col: "recordId", dir: "asc", label: "Record ID (Asc)" },
  { id: "recordId-desc", col: "recordId", dir: "desc", label: "Record ID (Desc)" },
];

const TABLE_COLUMNS: Array<{ id: AllColKey; label: string }> = [
  { id: "recordId", label: "Record ID" },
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

function EditExpenseForm({
  item,
  onSave,
  onCancel,
}: {
  item: ExpenseRecord;
  onSave: (patch: Partial<ExpenseRecord>) => void;
  onCancel: () => void;
}) {
  const [spentBy, setSpentBy] = useState(item.spentBy);
  const [category, setCategory] = useState(item.category);
  const [amount, setAmount] = useState(item.amount);
  const [date, setDate] = useState(item.date);
  const [file, setFile] = useState(item.file);
  const [description, setDescription] = useState(item.description);

  return (
    <form
      id="edit-expense-form"
      onSubmit={(e) => {
        e.preventDefault();
        const nextAmount = amount.trim() || item.amount;
        const parsedNum = parseFloat(nextAmount.replace(/[^0-9.]/g, ""));
        onSave({
          spentBy: spentBy.trim() || item.spentBy,
          category,
          amount: nextAmount,
          numericAmount: !Number.isNaN(parsedNum) ? parsedNum : item.numericAmount,
          date: date.trim() || item.date,
          file: file.trim() || item.file,
          description: description.trim() || "-",
        });
      }}
    >
      <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div className="form-group">
          <label className="form-label">
            Spent By <span className="required">*</span>
          </label>
          <input type="text" className="form-input" id="edit-spent-by" value={spentBy} onChange={(e) => setSpentBy(e.target.value)} required />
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
            <input type="text" className="form-input" id="edit-amount" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>
        </div>
        <div className="form-row-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div className="form-group">
            <label className="form-label">
              Date <span className="required">*</span>
            </label>
            <input type="text" className="form-input" id="edit-date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label">
              File / Project <span className="required">*</span>
            </label>
            <input type="text" className="form-input" id="edit-file" value={file} onChange={(e) => setFile(e.target.value)} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Description / Notes</label>
          <input type="text" className="form-input" id="edit-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" id="btn-save-expense">
          Save Changes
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
    id: "date-desc",
    col: "date",
    dir: "desc",
    label: "Date (Newest)",
  });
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
  const [resizingCol, setResizingCol] = useState<AllColKey | null>(null);

  // Dropdown / Modal states
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [sortMenuState, setSortMenuState] = useState<{
    open: boolean;
    focusCol: ColKey | null;
    anchorKey: string | null;
    style: React.CSSProperties;
  }>({ open: false, focusCol: null, anchorKey: null, style: {} });
  const [detailsModalData, setDetailsModalData] = useState<DetailsModalEntry | null>(null);

  const tableRef = useRef<HTMLTableElement | null>(null);
  const viewWrapRef = useRef<HTMLDivElement | null>(null);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const headerSearchInputRefs = useRef<Partial<Record<ColKey, HTMLInputElement | null>>>({});

  const totalTableWidth = useMemo(() => {
    return TABLE_COLUMNS.reduce((sum, col) => (columnVisibility[col.id] ? sum + colWidths[col.id] : sum), 0);
  }, [columnVisibility, colWidths]);

  // Close menus & empty header search boxes on outside click / scroll / resize / Escape
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (viewWrapRef.current && !viewWrapRef.current.contains(target)) {
        setViewMenuOpen(false);
      }
      if (sortMenuState.open) {
        const insideSortMenu = sortMenuRef.current?.contains(target);
        const insideSortBtn = target.closest("#btn-sort-toggle, .th-sort-btn, .th-title-text");
        if (!insideSortMenu && !insideSortBtn) {
          setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
        }
      }
      if (tableRef.current) {
        setOpenHeaderSearch((prev) => {
          let changed = false;
          const next = { ...prev };
          (Object.keys(prev) as ColKey[]).forEach((col) => {
            if (prev[col] && !columnFilters[col]?.trim()) {
              const container = tableRef.current?.querySelector(`.th-search-container[data-col="${col}"]`);
              if (!container || !container.contains(target)) {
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
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDetailsModalData(null);
        setViewMenuOpen(false);
        setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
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
  }, [columnFilters, sortMenuState.open]);

  const openSortMenu = useCallback(
    (anchorEl: HTMLElement, focusCol: ColKey | null, anchorKey: string) => {
      if (sortMenuState.open && sortMenuState.anchorKey === anchorKey) {
        setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
        return;
      }

      const rect = anchorEl.getBoundingClientRect();
      const menuWidth = 224;
      const spaceBelow = window.innerHeight - rect.bottom;
      const posStyle: React.CSSProperties = {
        position: "fixed",
        zIndex: 999999,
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
    setSearchQuery("");
  };

  // Excel-style Independent Column Resizing
  const handleResizerMouseDown = (e: React.MouseEvent, col: AllColKey) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.pageX;
    const startWidth = colWidths[col];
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

  const openEditRecordModal = (item: ExpenseRecord) => {
    openModal({
      title: "Edit Expense Record",
      content: (
        <EditExpenseForm
          item={item}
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

  const sortMenuOptions = useMemo(() => {
    if (!sortMenuState.focusCol) {
      return [...SORT_OPTIONS, { isDivider: true, id: "div1", col: null, dir: null, label: "" }, { id: "clear", col: null, dir: null, label: "Clear Sorting (Default)" }];
    }
    const colOpts = SORT_OPTIONS.filter((o) => o.col === sortMenuState.focusCol);
    const otherOpts = SORT_OPTIONS.filter((o) => o.col !== sortMenuState.focusCol);
    return [
      ...colOpts,
      { isDivider: true, id: "div1", col: null, dir: null, label: "" },
      { id: "clear", col: null, dir: null, label: "Clear Sorting (Default)" },
      { isDivider: true, id: "div2", col: null, dir: null, label: "" },
      ...otherOpts,
    ];
  }, [sortMenuState.focusCol]);

  const totalCount = currentTab === "active" ? activeCount : archivedCount;
  const tabName = currentTab === "active" ? "active" : "archived";

  const renderTh = (colKey: ColKey, label: string) => {
    if (!columnVisibility[colKey]) return null;
    const isSearchActive = Boolean(columnFilters[colKey]);
    const isEmptyActive = Boolean(emptyFilters[colKey]);
    const isSortActive = Boolean(sortConfig && sortConfig.col === colKey);
    const isOpenSearch = openHeaderSearch[colKey] || isSearchActive;
    const width = colWidths[colKey];

    return (
      <th
        key={colKey}
        className="resizable-th"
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

          <div className={`th-tools-group${isSearchActive ? " has-open-search" : ""}`}>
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
                  } else {
                    setOpenHeaderSearch((prev) => ({ ...prev, [colKey]: true }));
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
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      if (!columnFilters[colKey].trim()) {
                        setOpenHeaderSearch((prev) => ({ ...prev, [colKey]: false }));
                      } else {
                        setColumnFilters((prev) => ({ ...prev, [colKey]: "" }));
                        setActiveCellFilters((prev) => ({ ...prev, [colKey]: null }));
                        setOpenHeaderSearch((prev) => ({ ...prev, [colKey]: false }));
                      }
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

            <div className={`ui-view-menu${viewMenuOpen ? " is-open" : ""}`} id="ui-view-menu">
              {TABLE_COLUMNS.map((col) => {
                const isVisible = columnVisibility[col.id] !== false;
                return (
                  <div
                    key={col.id}
                    className={`view-menu-item${isVisible ? "" : " is-hidden"}`}
                    data-col={col.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      const visibleCount = Object.values(columnVisibility).filter(Boolean).length;
                      if (columnVisibility[col.id] && visibleCount <= 1) {
                        showToast("At least one column must be visible", "warning");
                        return;
                      }
                      setColumnVisibility((prev) => ({ ...prev, [col.id]: !prev[col.id] }));
                    }}
                  >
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
      <div className="ui-data-table-wrapper">
        <table
          ref={tableRef}
          className="ui-data-table"
          id="expense-data-table"
          style={{ width: `${totalTableWidth}px`, minWidth: 0 }}
        >
          <thead>
            <tr>
              {renderTh("recordId", "Record ID")}
              {renderTh("spentBy", "Spent By")}
              {renderTh("category", "Category")}
              {renderTh("amount", "Amount")}
              {renderTh("date", "Date")}
              {renderTh("file", "File / Project")}
              {columnVisibility.actions ? (
                <th
                  className="resizable-th"
                  data-col="actions"
                  style={{ width: `${colWidths.actions}px`, minWidth: `${colWidths.actions}px`, maxWidth: `${colWidths.actions}px` }}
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
              ) : null}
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
                    {columnVisibility.recordId ? (
                      <td
                        className={`record-id-cell filterable-cell${activeCellFilters.recordId === item.recordId ? " cell-filter-active" : ""}`}
                        data-col="recordId"
                        title={`Click to filter by ${item.recordId}`}
                        onClick={() => handleCellClick("recordId", item.recordId)}
                      >
                        <span className="record-id-badge">
                          {renderHighlightedText(item.recordId, [columnFilters.recordId, searchQuery])}
                        </span>
                      </td>
                    ) : null}

                    {columnVisibility.spentBy ? (
                      <td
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
                    ) : null}

                    {columnVisibility.category ? (
                      <td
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
                    ) : null}

                    {columnVisibility.amount ? (
                      <td
                        className={`filterable-cell${activeCellFilters.amount === item.amount ? " cell-filter-active" : ""}`}
                        data-col="amount"
                        style={{ fontWeight: 700, fontFamily: "var(--font-mono)", fontSize: "13.5px", color: "var(--text-primary)" }}
                        title={`Click to filter by ${item.amount}`}
                        onClick={() => handleCellClick("amount", item.amount)}
                      >
                        {renderHighlightedText(item.amount, [columnFilters.amount, searchQuery])}
                      </td>
                    ) : null}

                    {columnVisibility.date ? (
                      <td
                        className={`filterable-cell${activeCellFilters.date === item.date ? " cell-filter-active" : ""}`}
                        data-col="date"
                        style={{ color: "var(--text-muted)", fontSize: "13px", whiteSpace: "nowrap" }}
                        title={`Click to filter by ${item.date}`}
                        onClick={() => handleCellClick("date", item.date)}
                      >
                        {renderHighlightedText(item.date, [columnFilters.date, searchQuery])}
                      </td>
                    ) : null}

                    {columnVisibility.file ? (
                      <td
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
                    ) : null}

                    {columnVisibility.actions ? (
                      <td data-col="actions">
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
                    ) : null}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Floating Sort Menu Portal */}
      {typeof document !== "undefined" && sortMenuState.open
        ? createPortal(
            <div ref={sortMenuRef} id="ui-sort-menu" className="ui-sort-menu is-open" style={sortMenuState.style}>
              {sortMenuOptions.map((opt) => {
                if (opt.isDivider) {
                  return <div key={opt.id} className="sort-menu-divider" />;
                }
                const isSelected = (sortConfig && sortConfig.id === opt.id) || (!sortConfig && !opt.col);
                return (
                  <div
                    key={opt.id}
                    className={`sort-menu-item${isSelected ? " is-active" : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!opt.col || !opt.dir) {
                        setSortConfig(null);
                      } else {
                        setSortConfig({ id: opt.id, col: opt.col, dir: opt.dir, label: opt.label });
                      }
                      setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
                    }}
                  >
                    <span className="sort-item-label">{opt.label}</span>
                    <span className="sort-item-check">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </span>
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
