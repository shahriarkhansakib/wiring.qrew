"use client";

import React from "react";
import { Button, DropdownMenu, Input, QrewIcon, type DropdownMenuEntry } from "@/components/ui";
import type { Column, Row, Section, TokenId } from "@/lib/formula";
import type { InvoiceDocumentCapabilities } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface SectionHeaderRowProps {
  section: Section;
  sectionIndex: number;
  sectionCount: number;
  colSpan: number;
  columns: readonly Column[];
  reservedRows: readonly Row[];
  capabilities: InvoiceDocumentCapabilities;
  isRowDragOver: boolean;
  onUpdateTitle: (sectionId: TokenId, title: string) => void;
  onMoveSection: (sectionId: TokenId, toIndex: number) => void;
  onDeleteSection: (sectionId: TokenId) => void;
  onAddRow: (sectionId: TokenId, origin: "template" | "custom") => void;
  onInsertReservedRow: (reservedRowId: TokenId, sectionId: TokenId) => void;
  onAddCharge: (sectionId: TokenId) => void;
  onDropReservedRow: (reservedRowId: TokenId, sectionId: TokenId) => void;
  onRowDragOverSection: (sectionId: TokenId) => void;
  onDropRowOnSection: (sectionId: TokenId) => void;
}

export function SectionHeaderRow({
  section,
  sectionIndex,
  sectionCount,
  colSpan,
  columns,
  reservedRows,
  capabilities,
  isRowDragOver,
  onUpdateTitle,
  onMoveSection,
  onDeleteSection,
  onAddRow,
  onInsertReservedRow,
  onAddCharge,
  onDropReservedRow,
  onRowDragOverSection,
  onDropRowOnSection,
}: SectionHeaderRowProps) {
  const descCol =
    columns.find((c) => c.role === "description") ?? columns.find((c) => c.type === "text");
  const sectionFallbackTitle = section.title.trim() || `Section ${sectionIndex + 1}`;

  const addRowMenuItems: DropdownMenuEntry[] = [
    {
      id: "blank-row",
      label: "Blank row",
      onSelect: () => onAddRow(section.id, "template"),
    },
    ...(reservedRows.length > 0
      ? [
          { id: "sep-reserved", type: "separator" as const },
          ...reservedRows.map((r, idx) => ({
            id: `reserved-${r.id}`,
            label: (descCol ? r.cells[descCol.id]?.trim() : "") || `Reserved Row ${idx + 1}`,
            onSelect: () => onInsertReservedRow(r.id, section.id),
          })),
        ]
      : []),
  ];

  return (
    <tr
      className={`${styles.sectionBanner} ${isRowDragOver ? styles.sectionDragOver : ""}`.trim()}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-qrew-reserved")) {
          e.preventDefault();
          return;
        }
        if (capabilities.arrange && e.dataTransfer.types.includes("application/x-qrew-row")) {
          e.preventDefault();
          onRowDragOverSection(section.id);
        }
      }}
      onDrop={(e) => {
        const reservedId = e.dataTransfer.getData("application/x-qrew-reserved");
        if (reservedId) {
          e.preventDefault();
          onDropReservedRow(reservedId, section.id);
          return;
        }
        if (capabilities.arrange && e.dataTransfer.types.includes("application/x-qrew-row")) {
          e.preventDefault();
          onDropRowOnSection(section.id);
        }
      }}
    >
      <td colSpan={colSpan}>
        <div className={styles.sectionBar}>
          <div className={styles.sectionTitleGroup}>
            {capabilities.sections ? (
              <Input
                size="sm"
                containerClassName={styles.sectionTitleInput}
                value={section.title}
                placeholder={`Section ${sectionIndex + 1} (optional)`}
                aria-label={`Section ${sectionIndex + 1} title`}
                onChange={(e) => onUpdateTitle(section.id, e.target.value)}
              />
            ) : (
              <span className={styles.sectionTitleStatic}>{sectionFallbackTitle}</span>
            )}
          </div>

          <div className={styles.toolbarGroup}>
            {capabilities.rows ? (
              <DropdownMenu
                align="right"
                trigger={
                  <Button
                    size="sm"
                    variant="outline"
                    rightIcon={<QrewIcon name="chevronDown" size={12} />}
                  >
                    + Row
                  </Button>
                }
                items={addRowMenuItems}
              />
            ) : null}
            {capabilities.oneOffRows ? (
              <Button size="sm" variant="outline" onClick={() => onAddRow(section.id, "custom")}>
                + One-off row
              </Button>
            ) : null}
            {capabilities.sections ? (
              <>
                {capabilities.formulas ? (
                  <Button size="sm" variant="outline" onClick={() => onAddCharge(section.id)}>
                    + Charge
                  </Button>
                ) : null}
                {capabilities.arrange && sectionCount > 1 ? (
                  <DropdownMenu
                    align="right"
                    trigger={
                      <Button size="sm" variant="ghost" aria-label={`Section ${sectionFallbackTitle} actions`}>
                        <QrewIcon name="chevronDown" size={14} />
                      </Button>
                    }
                    items={[
                      {
                        id: "sec-up",
                        label: "Move section up",
                        disabled: sectionIndex === 0,
                        onSelect: () => onMoveSection(section.id, sectionIndex - 1),
                      },
                      {
                        id: "sec-down",
                        label: "Move section down",
                        disabled: sectionIndex >= sectionCount - 1,
                        onSelect: () => onMoveSection(section.id, sectionIndex + 1),
                      },
                      { id: "sec-sep", type: "separator" },
                      {
                        id: "sec-del",
                        label: "Delete section",
                        danger: true,
                        onSelect: () => onDeleteSection(section.id),
                      },
                    ]}
                  />
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    aria-label={`Delete section ${sectionFallbackTitle}`}
                    onClick={() => onDeleteSection(section.id)}
                  >
                    <QrewIcon name="trash" size={14} />
                  </Button>
                )}
              </>
            ) : null}
          </div>
        </div>
      </td>
    </tr>
  );
}
