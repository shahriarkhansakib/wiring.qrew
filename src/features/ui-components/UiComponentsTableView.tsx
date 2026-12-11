"use client";

import React, { useRef } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import type { DetailsModalEntry, ExpenseRecord } from "@/lib/types";
import { AmountSplitModal } from "./table/AmountSplitModal";
import { DateDepthModal } from "./table/DateDepthModal";
import { FolderGroupView } from "./table/FolderGroupView";
import { TableEmptyState } from "./table/TableEmptyState";
import { TableHeaderRow } from "./table/TableHeaderRow";
import { TablePortals } from "./table/TablePortals";
import { TableRecordRow } from "./table/TableRecordRow";
import { TableToolbar } from "./table/TableToolbar";
import { TreeGroupView } from "./table/TreeGroupView";
import { DETAILS_MODAL_DATA } from "./table/sample-data";
import { DATE_DEPTH_OPTIONS, type ViewMode } from "./table/types";
import { useTableColumnLayout } from "./table/useTableColumnLayout";
import { useTableMenus } from "./table/useTableMenus";
import { useTableRecordsState } from "./table/useTableRecordsState";
import gridStyles from "./table/table-grid.module.css";
import shellStyles from "./table/table-shell.module.css";

export function UiComponentsTableView({
  embedded = false,
  maxRows,
}: {
  embedded?: boolean;
  maxRows?: number;
} = {}) {
  const { showToast } = useUiFeedback();
  const tableRef = useRef<HTMLTableElement | null>(null);

  const state = useTableRecordsState({ maxRows });
  const {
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
  } = useTableColumnLayout({
    embedded,
    currentTab: state.currentTab,
    viewMode: state.viewMode,
  });

  const {
    groupByMenuOpen,
    setGroupByMenuOpen,
    viewMenuOpen,
    setViewMenuOpen,
    sortMenuState,
    setSortMenuState,
    colFilterMenuState,
    setColFilterMenuState,
    detailsModalData,
    setDetailsModalData,
    groupByWrapRef,
    sortMenuRef,
    colFilterMenuRef,
    openColFilterMenu,
    openSortMenu,
    sortMenuGroups,
    colFilterMenuItems,
    closeAllMenus,
  } = useTableMenus({
    expenses: state.expenses,
    currentTab: state.currentTab,
    columnOrder,
    columnFilters: state.columnFilters,
    activeCellFilters: state.activeCellFilters,
    viewWrapRef,
    justDraggedRef,
    setOpenHeaderSearch: state.setOpenHeaderSearch,
  });

  const resetAllFilters = () =>
    state.resetAllFilters(() =>
      setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev)),
    );

  const openDetails = (key: string, type: string) => {
    const entry: DetailsModalEntry = DETAILS_MODAL_DATA[key] || {
      title: key,
      status: "Active",
      entityType: type || "Client",
      createdAt: "Nov 22, 2026",
      sectionTitle: "Client Files",
      subtable: [
        { fileName: key, status: "Active", arrivalDate: "Nov 21, 2026", expenses: "$342.00" },
      ],
    };
    setDetailsModalData(entry);
  };

  const switchViewMode = (nextMode: ViewMode) => {
    if (nextMode === state.viewMode) return;
    state.setViewMode(nextMode);
    state.setExpandedTreeKeys({});
    state.setFolderPath([]);
    closeAllMenus();
  };

  const renderHeaderRow = (nested: boolean) => (
    <TableHeaderRow
      nested={nested}
      orderedColumns={orderedColumns}
      isColumnShown={isColumnShown}
      colWidths={colWidths}
      effectiveActionsWidth={effectiveActionsWidth}
      isActionsExpanded={isActionsExpanded}
      resizingCol={resizingCol}
      columnFilters={state.columnFilters}
      emptyFilters={state.emptyFilters}
      openHeaderSearch={state.openHeaderSearch}
      sortConfig={state.sortConfig}
      colFilterMenuOpen={colFilterMenuState.open}
      colFilterMenuCol={colFilterMenuState.col}
      onOpenSortMenu={openSortMenu}
      onOpenColFilterMenu={openColFilterMenu}
      onCloseColFilterMenu={() =>
        setColFilterMenuState((prev) => ({ ...prev, open: false, col: null }))
      }
      onSetOpenHeaderSearch={(col, open) =>
        state.setOpenHeaderSearch((prev) => ({ ...prev, [col]: open }))
      }
      onColumnFilterChange={(col, value) => {
        state.setColumnFilters((prev) => ({ ...prev, [col]: value }));
        state.setActiveCellFilters((prev) => ({ ...prev, [col]: null }));
      }}
      onToggleEmptyFilter={(col) => {
        const next = !state.emptyFilters[col];
        state.setEmptyFilters((prev) => ({ ...prev, [col]: next }));
        showToast(
          next ? `Showing only empty/missing records for ${col}` : `Cleared empty filter for ${col}`,
          "info",
        );
      }}
      onResizerMouseDown={handleResizerMouseDown}
      onResizerDoubleClick={handleResizerDoubleClick}
    />
  );

  const renderRecordRow = (item: ExpenseRecord) => (
    <TableRecordRow
      key={item.id}
      item={item}
      orderedColumns={orderedColumns}
      isColumnShown={isColumnShown}
      activeCellFilters={state.activeCellFilters}
      columnFilters={state.columnFilters}
      searchQuery={state.searchQuery}
      isActionsExpanded={isActionsExpanded}
      viewMode={state.viewMode}
      onCellClick={state.handleCellClick}
      onOpenDetails={openDetails}
      onEditRecord={state.openEditRecordModal}
      onArchiveRecord={state.handleArchiveRecord}
      onUnarchiveRecord={state.handleUnarchiveRecord}
      onDeleteRecord={state.handleDeleteRecord}
    />
  );

  const renderNestedRecordsTable = (rows: ExpenseRecord[]) => (
    <table className={`${gridStyles.dataTable} ${gridStyles.nestedTable}`}>
      <thead>{renderHeaderRow(true)}</thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={visibleColCount} className={gridStyles.nestedEmpty}>
              {state.hasAnyFilter ? "No matching records in this group" : "No records in this group"}
            </td>
          </tr>
        ) : (
          rows.map((item) => renderRecordRow(item))
        )}
      </tbody>
    </table>
  );

  const renderEmptyStateCard = () => (
    <div className={shellStyles.emptyCard}>
      <TableEmptyState
        currentTab={state.currentTab}
        hasAnyFilter={state.hasAnyFilter}
        onSwitchToActive={() => state.switchTab("active")}
        onResetFilters={resetAllFilters}
      />
    </div>
  );

  return (
    <div className={`${shellStyles.container}${embedded ? ` ${shellStyles.containerEmbedded}` : ""}`}>
      <TableToolbar
        embedded={embedded}
        currentTab={state.currentTab}
        hasAnyFilter={state.hasAnyFilter}
        viewMode={state.viewMode}
        searchQuery={state.searchQuery}
        filteredCount={state.list.length}
        totalCount={state.totalCount}
        groupBy={state.groupBy}
        activeGroupByLabel={state.activeGroupByLabel}
        dateMaxDepth={state.dateMaxDepth}
        amountSplitCount={state.amountSplitPoints.length}
        groupByMenuOpen={groupByMenuOpen}
        sortConfig={state.sortConfig}
        sortMenuOpen={sortMenuState.open}
        sortMenuAnchorKey={sortMenuState.anchorKey}
        viewMenuOpen={viewMenuOpen}
        menuColumns={menuColumns}
        columnVisibility={columnVisibility}
        visibleColCount={visibleColCount}
        pointerDrag={pointerDrag}
        viewWrapRef={viewWrapRef}
        viewMenuRef={viewMenuRef}
        groupByWrapRef={groupByWrapRef}
        justDraggedRef={justDraggedRef}
        onResetFilters={resetAllFilters}
        onSwitchTab={state.switchTab}
        onOpenAddRecord={state.openAddRecordModal}
        onSwitchViewMode={switchViewMode}
        onSearchChange={state.setSearchQuery}
        onToggleGroupByMenu={() => {
          setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
          setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
          setViewMenuOpen(false);
          setGroupByMenuOpen((prev) => !prev);
        }}
        onSelectGroupBy={(next) => {
          state.setGroupBy(next);
          setGroupByMenuOpen(false);
          state.setExpandedTreeKeys({});
          state.setFolderPath([]);
        }}
        onOpenDateDepth={() => {
          setGroupByMenuOpen(false);
          state.setDateDepthModalOpen(true);
        }}
        onOpenAmountSplits={() => {
          setGroupByMenuOpen(false);
          state.setAmountModalOpen(true);
        }}
        onToggleSortMenu={(anchorEl) => openSortMenu(anchorEl, null, "toolbar-sort")}
        onToggleViewMenu={() => {
          setSortMenuState((prev) => (prev.open ? { ...prev, open: false, anchorKey: null } : prev));
          setColFilterMenuState((prev) => (prev.open ? { ...prev, open: false, col: null } : prev));
          setGroupByMenuOpen(false);
          setViewMenuOpen((prev) => !prev);
        }}
        onViewItemMouseDown={handleViewItemMouseDown}
        onToggleColumnVisibility={(colId) => {
          if (columnVisibility[colId] && visibleColCount <= 1) {
            showToast("At least one column must be visible", "warning");
            return;
          }
          setColumnVisibility((prev) => ({ ...prev, [colId]: !prev[colId] }));
        }}
      />

      {state.viewMode === "list" ? (
        <div className={gridStyles.tableWrapper} ref={wrapperRef}>
          <table
            ref={tableRef}
            className={gridStyles.dataTable}
            id="expense-data-table"
            style={{
              "--local-table-width": `${totalTableWidth}px`,
              "--local-table-min-width": "0",
            }}
          >
            <thead>{renderHeaderRow(false)}</thead>
            <tbody id="expense-table-body">
              {state.list.length === 0 ? (
                <tr>
                  <td colSpan={visibleColCount} className={shellStyles.listEmptyCell}>
                    <TableEmptyState
                      currentTab={state.currentTab}
                      hasAnyFilter={state.hasAnyFilter}
                      onSwitchToActive={() => state.switchTab("active")}
                      onResetFilters={resetAllFilters}
                    />
                  </td>
                </tr>
              ) : (
                state.list.map((item) => renderRecordRow(item))
              )}
            </tbody>
          </table>
        </div>
      ) : state.viewMode === "tree" ? (
        <TreeGroupView
          nodes={state.groupedHierarchy}
          expandedKeys={state.expandedTreeKeys}
          onToggleKey={(key) =>
            state.setExpandedTreeKeys((prev) => ({ ...prev, [key]: !prev[key] }))
          }
          renderNestedRecordsTable={renderNestedRecordsTable}
          renderEmptyStateCard={renderEmptyStateCard}
          isEmptyList={state.tabRecords.length === 0}
        />
      ) : (
        <FolderGroupView
          nodes={state.groupedHierarchy}
          groupBy={state.groupBy}
          activeGroupByLabel={state.activeGroupByLabel}
          folderPath={state.folderPath}
          onChangePath={state.setFolderPath}
          renderNestedRecordsTable={renderNestedRecordsTable}
          renderEmptyStateCard={renderEmptyStateCard}
          isEmptyList={state.tabRecords.length === 0}
        />
      )}

      {state.amountModalOpen ? (
        <AmountSplitModal
          open
          rows={state.tabRecords}
          initialPoints={state.amountSplitPoints}
          onClose={() => state.setAmountModalOpen(false)}
          onApply={(nextPoints) => {
            state.setAmountSplitPoints(nextPoints);
            state.setGroupBy("amount");
            state.setExpandedTreeKeys({});
            state.setFolderPath([]);
            state.setAmountModalOpen(false);
            showToast(
              nextPoints.length === 0
                ? "Amount grouped into 1 combined folder"
                : `Created ${nextPoints.length + 1} amount folders`,
              "success",
            );
          }}
        />
      ) : null}

      {state.dateDepthModalOpen ? (
        <DateDepthModal
          open
          rows={state.tabRecords}
          initialDepth={state.dateMaxDepth}
          onClose={() => state.setDateDepthModalOpen(false)}
          onApply={(nextDepth) => {
            state.setDateMaxDepth(nextDepth);
            state.setGroupBy("date");
            state.setExpandedTreeKeys({});
            state.setFolderPath([]);
            state.setDateDepthModalOpen(false);
            const label = DATE_DEPTH_OPTIONS.find((d) => d.id === nextDepth)?.label || "Date";
            showToast(`Date depth set to ${label}`, "success");
          }}
        />
      ) : null}

      <TablePortals
        colFilterMenuState={colFilterMenuState}
        colFilterMenuRef={colFilterMenuRef}
        colFilterMenuItems={colFilterMenuItems}
        activeCellFilters={state.activeCellFilters}
        columnFilters={state.columnFilters}
        onSelectColFilterItem={(activeCol, val) => {
          state.handleCellClick(activeCol, val);
          setColFilterMenuState((prev) => ({ ...prev, open: false, col: null }));
        }}
        sortMenuState={sortMenuState}
        sortMenuRef={sortMenuRef}
        sortMenuGroups={sortMenuGroups}
        sortConfig={state.sortConfig}
        onSelectSortConfig={(next) => {
          state.setSortConfig(next);
          setSortMenuState((prev) => ({ ...prev, open: false, anchorKey: null }));
        }}
        detailsModalData={detailsModalData}
        onCloseDetailsModal={() => setDetailsModalData(null)}
        onEditDetailsEntity={(title) => {
          setDetailsModalData(null);
          showToast(`Editing ${title}...`, "info");
        }}
      />
    </div>
  );
}
