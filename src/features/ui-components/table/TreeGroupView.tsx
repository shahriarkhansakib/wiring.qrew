"use client";

import React from "react";
import { Button } from "@/components/ui";
import type { ExpenseRecord } from "@/lib/types";
import { formatTotalCurrency } from "./grouping";
import type { HierarchyGroupNode } from "./types";
import "./table-tree.css";

interface TreeGroupViewProps {
  nodes: HierarchyGroupNode[];
  expandedKeys: Record<string, boolean>;
  onToggleKey: (key: string) => void;
  renderNestedRecordsTable: (rows: ExpenseRecord[]) => React.ReactNode;
  renderEmptyStateCard: () => React.ReactNode;
  isEmptyList: boolean;
}

function ChevronSvg({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

/** Multi-open hierarchical Tree view supporting Year/Month/Date or single-level categorical groups. */
export function TreeGroupView({
  nodes,
  expandedKeys,
  onToggleKey,
  renderNestedRecordsTable,
  renderEmptyStateCard,
  isEmptyList,
}: TreeGroupViewProps) {
  if (isEmptyList) {
    return (
      <div className="qrew-tbl-tree-view" id="expense-tree-view">
        {renderEmptyStateCard()}
      </div>
    );
  }

  return (
    <div className="qrew-tbl-tree-view" id="expense-tree-view">
      {nodes.map((node) => {
        const isExpanded = Boolean(expandedKeys[node.key]);
        const subCountLabel = node.subGroups
          ? `${node.subGroups.length} ${node.subGroups.length === 1 ? "month" : "months"} · ${node.recordCount} ${node.recordCount === 1 ? "record" : "records"}`
          : `${node.recordCount} ${node.recordCount === 1 ? "record" : "records"}`;

        return (
          <div key={node.key} className="qrew-tbl-tree-node-card" data-tree-key={node.key}>
            <Button
              type="button"
              variant="ghost"
              className={`qrew-tbl-tree-row-btn${isExpanded ? " is-expanded" : ""}`}
              onClick={() => onToggleKey(node.key)}
            >
              <div className="qrew-tbl-tree-row-left">
                <span className="qrew-tbl-tree-chevron">
                  <ChevronSvg size={14} />
                </span>
                <span className="qrew-tbl-tree-node-icon">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 3v12" />
                    <circle cx="18" cy="6" r="3" />
                    <circle cx="6" cy="18" r="3" />
                    <path d="M18 9a9 9 0 0 1-9 9" />
                  </svg>
                </span>
                <span className="qrew-tbl-tree-node-title">{node.label}</span>
              </div>
              <div className="qrew-tbl-tree-row-right">
                <span className="qrew-tbl-tree-count-pill">{subCountLabel}</span>
                <span className="qrew-tbl-tree-total-pill">{formatTotalCurrency(node.totalAmount)}</span>
              </div>
            </Button>

            {isExpanded ? (
              node.subGroups ? (
                <div className="qrew-tbl-tree-children">
                  {node.subGroups.map((sub) => {
                    const isSubExpanded = Boolean(expandedKeys[sub.key]);
                    const monthCountLabel = sub.subDays
                      ? `${sub.subDays.length} ${sub.subDays.length === 1 ? "date" : "dates"} · ${sub.recordCount} ${sub.recordCount === 1 ? "record" : "records"}`
                      : `${sub.recordCount} ${sub.recordCount === 1 ? "record" : "records"}`;

                    return (
                      <div key={sub.key} className="qrew-tbl-tree-subnode-card" data-tree-key={sub.key}>
                        <Button
                          type="button"
                          variant="ghost"
                          className={`qrew-tbl-tree-row-btn qrew-tbl-tree-subrow-btn${isSubExpanded ? " is-expanded" : ""}`}
                          onClick={() => onToggleKey(sub.key)}
                        >
                          <div className="qrew-tbl-tree-row-left">
                            <span className="qrew-tbl-tree-chevron">
                              <ChevronSvg size={14} />
                            </span>
                            <span className="qrew-tbl-tree-node-icon">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                <line x1="16" y1="2" x2="16" y2="6" />
                                <line x1="8" y1="2" x2="8" y2="6" />
                                <line x1="3" y1="10" x2="21" y2="10" />
                              </svg>
                            </span>
                            <span className="qrew-tbl-tree-node-title">{sub.label}</span>
                          </div>
                          <div className="qrew-tbl-tree-row-right">
                            <span className="qrew-tbl-tree-count-pill">{monthCountLabel}</span>
                            <span className="qrew-tbl-tree-total-pill">{formatTotalCurrency(sub.totalAmount)}</span>
                          </div>
                        </Button>

                        {isSubExpanded ? (
                          sub.subDays ? (
                            <div className="qrew-tbl-tree-l3-children">
                              {sub.subDays.map((day) => {
                                const isDayExpanded = Boolean(expandedKeys[day.key]);
                                return (
                                  <div key={day.key} className="qrew-tbl-tree-leaf-node-card" data-tree-key={day.key}>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      className={`qrew-tbl-tree-row-btn qrew-tbl-tree-leaf-row-btn${isDayExpanded ? " is-expanded" : ""}`}
                                      onClick={() => onToggleKey(day.key)}
                                    >
                                      <div className="qrew-tbl-tree-row-left">
                                        <span className="qrew-tbl-tree-chevron">
                                          <ChevronSvg size={13} />
                                        </span>
                                        <span className="qrew-tbl-tree-node-title">{day.label}</span>
                                      </div>
                                      <div className="qrew-tbl-tree-row-right">
                                        <span className="qrew-tbl-tree-count-pill">
                                          {day.recordCount} {day.recordCount === 1 ? "record" : "records"}
                                        </span>
                                        <span className="qrew-tbl-tree-total-pill">{formatTotalCurrency(day.totalAmount)}</span>
                                      </div>
                                    </Button>
                                    {isDayExpanded ? (
                                      <div className="qrew-tbl-tree-leaf-table-wrap">{renderNestedRecordsTable(day.items)}</div>
                                    ) : null}
                                  </div>
                                );
                              })}
                            </div>
                          ) : sub.items ? (
                            <div className="qrew-tbl-tree-leaf-table-wrap">{renderNestedRecordsTable(sub.items)}</div>
                          ) : null
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : node.items ? (
                <div className="qrew-tbl-tree-leaf-table-wrap">{renderNestedRecordsTable(node.items)}</div>
              ) : null
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
