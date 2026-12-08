"use client";

import React from "react";
import { Button } from "@/components/ui";
import type { ExpenseRecord } from "@/lib/types";
import { formatTotalCurrency } from "./grouping";
import type { GroupByKey, HierarchyGroupNode } from "./types";
import "./table-folders.css";

interface FolderGroupViewProps {
  nodes: HierarchyGroupNode[];
  groupBy: GroupByKey;
  activeGroupByLabel: string;
  folderPath: string[];
  onChangePath: (nextPath: string[]) => void;
  renderNestedRecordsTable: (rows: ExpenseRecord[]) => React.ReactNode;
  renderEmptyStateCard: () => React.ReactNode;
  isEmptyList: boolean;
}

/** Drill-down folder explorer displaying themed folder silhouettes and breadcrumb navigation. */
export function FolderGroupView({
  nodes,
  groupBy,
  activeGroupByLabel,
  folderPath,
  onChangePath,
  renderNestedRecordsTable,
  renderEmptyStateCard,
  isEmptyList,
}: FolderGroupViewProps) {
  if (isEmptyList) {
    return (
      <div className="qrew-tbl-folder-view" id="expense-folder-view">
        {renderEmptyStateCard()}
      </div>
    );
  }

  const selectedL1 = folderPath[0] ? nodes.find((g) => g.key === folderPath[0]) : undefined;
  const selectedL2 =
    selectedL1 && selectedL1.subGroups && folderPath[1]
      ? selectedL1.subGroups.find((m) => m.key === folderPath[1])
      : undefined;
  const selectedL3 =
    selectedL2 && selectedL2.subDays && folderPath[2]
      ? selectedL2.subDays.find((d) => d.key === folderPath[2])
      : undefined;

  let breadcrumbNodes: Array<{ label: string; targetPath: string[] }> = [
    { label: activeGroupByLabel, targetPath: [] },
  ];
  let currentFolders: Array<{ key: string; label: string; tag: string; subtitle: string; totalAmount: number }> | null =
    null;
  let leafItems: ExpenseRecord[] | null = null;
  let summaryText = "";

  if (!selectedL1) {
    currentFolders = nodes.map((g) => ({
      key: g.key,
      label: g.label,
      tag: groupBy === "date" ? "Year" : activeGroupByLabel,
      subtitle: g.subGroups
        ? `${g.subGroups.length} ${g.subGroups.length === 1 ? "month" : "months"} · ${g.recordCount} ${g.recordCount === 1 ? "record" : "records"}`
        : `${g.recordCount} ${g.recordCount === 1 ? "record" : "records"}`,
      totalAmount: g.totalAmount,
    }));
    summaryText = `${nodes.length} ${nodes.length === 1 ? "folder" : "folders"} · ${nodes.reduce((a, b) => a + b.recordCount, 0)} records`;
  } else if (selectedL1.subGroups && !selectedL2) {
    breadcrumbNodes = [
      { label: activeGroupByLabel, targetPath: [] },
      { label: selectedL1.label, targetPath: [selectedL1.key] },
    ];
    currentFolders = selectedL1.subGroups.map((m) => ({
      key: m.key,
      label: m.label,
      tag: "Month",
      subtitle: m.subDays
        ? `${m.subDays.length} ${m.subDays.length === 1 ? "date" : "dates"} · ${m.recordCount} ${m.recordCount === 1 ? "record" : "records"}`
        : `${m.recordCount} ${m.recordCount === 1 ? "record" : "records"}`,
      totalAmount: m.totalAmount,
    }));
    summaryText = `${selectedL1.subGroups.length} ${selectedL1.subGroups.length === 1 ? "month" : "months"} · ${formatTotalCurrency(selectedL1.totalAmount)}`;
  } else if (selectedL2 && selectedL2.subDays && !selectedL3) {
    breadcrumbNodes = [
      { label: activeGroupByLabel, targetPath: [] },
      { label: selectedL1.label, targetPath: [selectedL1.key] },
      { label: selectedL2.label, targetPath: [selectedL1.key, selectedL2.key] },
    ];
    currentFolders = selectedL2.subDays.map((d) => ({
      key: d.key,
      label: d.label,
      tag: "Date",
      subtitle: `${d.recordCount} ${d.recordCount === 1 ? "record" : "records"}`,
      totalAmount: d.totalAmount,
    }));
    summaryText = `${selectedL2.subDays.length} ${selectedL2.subDays.length === 1 ? "date" : "dates"} · ${formatTotalCurrency(selectedL2.totalAmount)}`;
  } else if (selectedL3 && selectedL2) {
    breadcrumbNodes = [
      { label: activeGroupByLabel, targetPath: [] },
      { label: selectedL1.label, targetPath: [selectedL1.key] },
      { label: selectedL2.label, targetPath: [selectedL1.key, selectedL2.key] },
      { label: selectedL3.label, targetPath: [selectedL1.key, selectedL2.key, selectedL3.key] },
    ];
    leafItems = selectedL3.items;
    summaryText = `${leafItems.length} ${leafItems.length === 1 ? "record" : "records"} · ${formatTotalCurrency(selectedL3.totalAmount)}`;
  } else if (selectedL2) {
    breadcrumbNodes = [
      { label: activeGroupByLabel, targetPath: [] },
      { label: selectedL1.label, targetPath: [selectedL1.key] },
      { label: selectedL2.label, targetPath: [selectedL1.key, selectedL2.key] },
    ];
    leafItems = selectedL2.items || [];
    summaryText = `${leafItems.length} ${leafItems.length === 1 ? "record" : "records"} · ${formatTotalCurrency(selectedL2.totalAmount)}`;
  } else {
    breadcrumbNodes = [
      { label: activeGroupByLabel, targetPath: [] },
      { label: selectedL1.label, targetPath: [selectedL1.key] },
    ];
    leafItems = selectedL1.items || [];
    summaryText = `${leafItems.length} ${leafItems.length === 1 ? "record" : "records"} · ${formatTotalCurrency(selectedL1.totalAmount)}`;
  }

  return (
    <div className="qrew-tbl-folder-view" id="expense-folder-view">
      <div className="qrew-tbl-folder-breadcrumb-bar">
        <div className="qrew-tbl-folder-breadcrumbs">
          {breadcrumbNodes.length > 1 ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="qrew-tbl-folder-back-btn"
              id="btn-folder-back"
              onClick={() => onChangePath(breadcrumbNodes[breadcrumbNodes.length - 2].targetPath)}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
              <span>Back</span>
            </Button>
          ) : null}
          {breadcrumbNodes.map((crumb, idx) => {
            const isLast = idx === breadcrumbNodes.length - 1;
            return (
              <React.Fragment key={crumb.label + idx}>
                {idx > 0 ? <span className="qrew-tbl-folder-crumb-sep">/</span> : null}
                {isLast ? (
                  <span className="qrew-tbl-folder-crumb-current">{crumb.label}</span>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="qrew-tbl-folder-crumb-btn"
                    onClick={() => onChangePath(crumb.targetPath)}
                  >
                    {crumb.label}
                  </Button>
                )}
              </React.Fragment>
            );
          })}
        </div>
        <div className="qrew-tbl-folder-summary-badge">{summaryText}</div>
      </div>

      {currentFolders ? (
        <div className="qrew-tbl-folder-grid">
          {currentFolders.map((folder) => (
            <Button
              key={folder.key}
              type="button"
              variant="ghost"
              className="qrew-tbl-folder-card"
              data-folder-key={folder.key}
              onClick={() => onChangePath([...folderPath.slice(0, breadcrumbNodes.length - 1), folder.key])}
            >
              <div className="qrew-tbl-folder-tab" aria-hidden="true" />
              <div className="qrew-tbl-folder-body">
                <div className="qrew-tbl-folder-card-top">
                  <span className="qrew-tbl-folder-pocket-tag">{folder.tag}</span>
                  <svg className="qrew-tbl-folder-arrow" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </div>
                <div className="qrew-tbl-folder-card-title">{folder.label}</div>
                <div className="qrew-tbl-folder-card-meta">
                  <span>{folder.subtitle}</span>
                  <span className="qrew-tbl-folder-card-total">{formatTotalCurrency(folder.totalAmount)}</span>
                </div>
              </div>
            </Button>
          ))}
        </div>
      ) : leafItems ? (
        <div className="qrew-tbl-folder-table-wrap">{renderNestedRecordsTable(leafItems)}</div>
      ) : null}
    </div>
  );
}
