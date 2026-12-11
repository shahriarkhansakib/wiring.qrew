"use client";

import { useMemo, useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import type { ExpenseRecord } from "@/lib/types";
import { ExpenseRecordForm } from "./ExpenseRecordForm";
import {
  applyFiltersAndSortToHierarchy,
  buildGroupedHierarchy,
  filterRecords,
  formatArchivedTimestamp,
  getNextRecordId,
  sortRecords,
  type TableFilterCriteria,
} from "./grouping";
import { INITIAL_EXPENSES } from "./sample-data";
import { createColRecord } from "./table-helpers";
import {
  DEFAULT_SORT_CONFIG,
  GROUP_BY_OPTIONS,
  type ColKey,
  type DateDepth,
  type GroupByKey,
  type SortConfig,
  type ViewMode,
} from "./types";

/** Manages expense table records, filter/sort/group state, and record CRUD modals. */
export function useTableRecordsState({ maxRows }: { maxRows?: number }) {
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() =>
    (maxRows ? INITIAL_EXPENSES.slice(0, maxRows) : INITIAL_EXPENSES).map((e) => ({ ...e })),
  );
  const [currentTab, setCurrentTab] = useState<"active" | "archived">("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCellFilters, setActiveCellFilters] = useState<Record<ColKey, string | null>>(() =>
    createColRecord(null),
  );
  const [columnFilters, setColumnFilters] = useState<Record<ColKey, string>>(() =>
    createColRecord(""),
  );
  const [emptyFilters, setEmptyFilters] = useState<Record<ColKey, boolean>>(() =>
    createColRecord(false),
  );
  const [openHeaderSearch, setOpenHeaderSearch] = useState<Record<ColKey, boolean>>(() =>
    createColRecord(false),
  );
  const [sortConfig, setSortConfig] = useState<SortConfig | null>(() => ({
    ...DEFAULT_SORT_CONFIG,
  }));
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [groupBy, setGroupBy] = useState<GroupByKey>("date");
  const [dateMaxDepth, setDateMaxDepth] = useState<DateDepth>("date");
  const [amountSplitPoints, setAmountSplitPoints] = useState<number[]>([]);
  const [expandedTreeKeys, setExpandedTreeKeys] = useState<Record<string, boolean>>({});
  const [folderPath, setFolderPath] = useState<string[]>([]);
  const [amountModalOpen, setAmountModalOpen] = useState(false);
  const [dateDepthModalOpen, setDateDepthModalOpen] = useState(false);

  const filterCriteria = useMemo<TableFilterCriteria>(
    () => ({ activeCellFilters, columnFilters, emptyFilters, searchQuery }),
    [activeCellFilters, columnFilters, emptyFilters, searchQuery],
  );

  const { tabRecords, list, activeCount, archivedCount, hasAnyFilter } = useMemo(() => {
    const actCount = expenses.filter((e) => !e.archived).length;
    const archCount = expenses.filter((e) => e.archived).length;
    const currentTabRows = expenses.filter((e) =>
      currentTab === "active" ? !e.archived : e.archived,
    );
    const filteredRows = filterRecords(currentTabRows, filterCriteria);
    const sortedRows = sortRecords(filteredRows, sortConfig);
    const anyFilter = Boolean(
      Object.values(activeCellFilters).some(Boolean) ||
        Object.values(columnFilters).some((v) => v.trim().length > 0) ||
        Object.values(emptyFilters).some(Boolean) ||
        searchQuery.trim(),
    );

    return {
      tabRecords: currentTabRows,
      list: sortedRows,
      activeCount: actCount,
      archivedCount: archCount,
      hasAnyFilter: anyFilter,
    };
  }, [
    expenses,
    currentTab,
    filterCriteria,
    activeCellFilters,
    columnFilters,
    emptyFilters,
    searchQuery,
    sortConfig,
  ]);

  const totalCount = currentTab === "active" ? activeCount : archivedCount;
  const activeGroupByLabel = GROUP_BY_OPTIONS.find((g) => g.id === groupBy)?.label || "Date";

  const groupedHierarchy = useMemo(() => {
    const baseNodes = buildGroupedHierarchy(
      tabRecords,
      groupBy,
      sortConfig,
      amountSplitPoints,
      dateMaxDepth,
    );
    return applyFiltersAndSortToHierarchy(baseNodes, filterCriteria, sortConfig);
  }, [tabRecords, groupBy, sortConfig, amountSplitPoints, dateMaxDepth, filterCriteria]);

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

  const resetAllFilters = (onCloseColFilter?: () => void) => {
    setActiveCellFilters(createColRecord(null));
    setColumnFilters(createColRecord(""));
    setEmptyFilters(createColRecord(false));
    setOpenHeaderSearch(createColRecord(false));
    onCloseColFilter?.();
    setSearchQuery("");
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
          key={`add-${nextId}-${expenses.length}`}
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
            if (currentTab === "archived") switchTab("active");
            closeModal();
            showToast(
              `Added record ${newRecord.recordId} (${newRecord.spentBy} - ${newRecord.amount})`,
              "success",
            );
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
          key={`edit-${item.id}-${item.recordId}-${item.amount}-${item.date}`}
          item={item}
          defaultRecordId={item.recordId}
          submitLabel="Save Changes"
          onCancel={closeModal}
          onSave={(patch) => {
            setExpenses((prev) => prev.map((r) => (r.id === item.id ? { ...r, ...patch } : r)));
            closeModal();
            showToast(
              `Record updated for ${patch.category || item.category} (${patch.amount || item.amount})`,
              "success",
            );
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
          prev.map((r) =>
            r.id === item.id ? { ...r, archived: true, archivedAt: archivedTimestamp } : r,
          ),
        );
        showToast(`Record ${item.recordId} moved to Archived`, "info");
      },
    });
  };

  const handleUnarchiveRecord = (item: ExpenseRecord) => {
    setExpenses((prev) =>
      prev.map((r) => (r.id === item.id ? { ...r, archived: false, archivedAt: undefined } : r)),
    );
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

  return {
    expenses,
    currentTab,
    searchQuery,
    setSearchQuery,
    activeCellFilters,
    setActiveCellFilters,
    columnFilters,
    setColumnFilters,
    emptyFilters,
    setEmptyFilters,
    openHeaderSearch,
    setOpenHeaderSearch,
    sortConfig,
    setSortConfig,
    viewMode,
    setViewMode,
    groupBy,
    setGroupBy,
    dateMaxDepth,
    setDateMaxDepth,
    amountSplitPoints,
    setAmountSplitPoints,
    expandedTreeKeys,
    setExpandedTreeKeys,
    folderPath,
    setFolderPath,
    amountModalOpen,
    setAmountModalOpen,
    dateDepthModalOpen,
    setDateDepthModalOpen,
    tabRecords,
    list,
    totalCount,
    hasAnyFilter,
    activeGroupByLabel,
    groupedHierarchy,
    switchTab,
    resetAllFilters,
    handleCellClick,
    openAddRecordModal,
    openEditRecordModal,
    handleArchiveRecord,
    handleUnarchiveRecord,
    handleDeleteRecord,
  };
}
