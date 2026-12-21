"use client";

import React from "react";
import { Button, DropdownMenu, Input, QrewIcon } from "@/components/ui";
import type { Section, TokenId } from "@/lib/formula";
import type { InvoiceDocumentCapabilities } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface SectionHeaderRowProps {
  section: Section;
  sectionIndex: number;
  sectionCount: number;
  colSpan: number;
  capabilities: InvoiceDocumentCapabilities;
  onUpdateTitle: (sectionId: TokenId, title: string) => void;
  onMoveSection: (sectionId: TokenId, toIndex: number) => void;
  onDeleteSection: (sectionId: TokenId) => void;
  onAddRow: (sectionId: TokenId, origin: "template" | "custom") => void;
  onAddCharge: (sectionId: TokenId) => void;
  onDropReservedRow: (reservedRowId: TokenId, sectionId: TokenId) => void;
}

export function SectionHeaderRow({
  section,
  sectionIndex,
  sectionCount,
  colSpan,
  capabilities,
  onUpdateTitle,
  onMoveSection,
  onDeleteSection,
  onAddRow,
  onAddCharge,
  onDropReservedRow,
}: SectionHeaderRowProps) {
  return (
    <tr
      className={styles.sectionBanner}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("application/x-qrew-reserved")) {
          e.preventDefault();
        }
      }}
      onDrop={(e) => {
        const reservedId = e.dataTransfer.getData("application/x-qrew-reserved");
        if (reservedId) {
          e.preventDefault();
          onDropReservedRow(reservedId, section.id);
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
                aria-label={`Section ${sectionIndex + 1} title`}
                onChange={(e) => onUpdateTitle(section.id, e.target.value)}
              />
            ) : (
              <span className={styles.sectionTitleStatic}>{section.title}</span>
            )}
          </div>

          <div className={styles.toolbarGroup}>
            {capabilities.rows ? (
              <Button size="sm" variant="outline" onClick={() => onAddRow(section.id, "template")}>
                + Row
              </Button>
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
                      <Button size="sm" variant="ghost" aria-label={`Section ${section.title} actions`}>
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
                    aria-label={`Delete section ${section.title}`}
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
