"use client";

import React, { useState } from "react";
import { Badge, Button, EmptyState, QrewIcon, Select } from "@/components/ui";
import type { Row, TokenId } from "@/lib/formula";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import type { InvoiceDocumentCapabilities } from "./types";
import styles from "./TokenSidebar.module.css";

interface TokenSidebarReservedTabProps {
  document: InvoiceDocument;
  capabilities: InvoiceDocumentCapabilities;
  onOpenNewReservedRow: () => void;
  onEditReservedRow: (row: Row) => void;
  onInsertReservedRow: (reservedRowId: TokenId, sectionId: TokenId) => void;
  onRequestDeleteReservedRow: (reservedRowId: TokenId, label: string) => void;
}

export function TokenSidebarReservedTab({
  document,
  capabilities,
  onOpenNewReservedRow,
  onEditReservedRow,
  onInsertReservedRow,
  onRequestDeleteReservedRow,
}: TokenSidebarReservedTabProps) {
  const [targetSectionId, setTargetSectionId] = useState(document.sections[0]?.id ?? "");
  const effectiveSectionId = document.sections.some((s) => s.id === targetSectionId)
    ? targetSectionId
    : (document.sections[0]?.id ?? "");

  const descCol =
    document.columns.find((c) => c.role === "description") ??
    document.columns.find((c) => c.type === "text");

  return (
    <div className={styles.group}>
      {capabilities.reservedRows && capabilities.reservedCatalog !== false ? (
        <Button
          size="sm"
          variant="primary"
          leftIcon={<QrewIcon name="plus" size={14} />}
          onClick={onOpenNewReservedRow}
        >
          New reserved row
        </Button>
      ) : null}

      {document.sections.length > 1 ? (
        <Select
          label="Insert into section"
          size="sm"
          options={document.sections.map((s, idx) => ({
            value: s.id,
            label: s.title.trim() || `Section ${idx + 1}`,
          }))}
          value={effectiveSectionId}
          onChange={(e) => setTargetSectionId(e.target.value)}
        />
      ) : null}

      {document.reservedRows.length === 0 ? (
        <EmptyState
          size="sm"
          title="No reserved rows"
          description="Save reusable rows here to insert into sections."
        />
      ) : (
        <div className={styles.tokenList}>
          {document.reservedRows.map((r, idx) => {
            const title =
              (descCol ? r.cells[descCol.id]?.trim() : "") || `Reserved Row ${idx + 1}`;
            const populatedCount = Object.values(r.cells).filter((v) => v !== "").length;
            return (
              <div
                key={r.id}
                draggable={capabilities.reservedRows || capabilities.rows}
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-qrew-reserved", r.id);
                }}
                className={styles.tokenRow}
              >
                <div className={styles.tokenInfo}>
                  <span className={styles.tokenName}>{title}</span>
                  <span className={styles.tokenSub}>
                    {populatedCount} field{populatedCount === 1 ? "" : "s"}
                    {r.formula ? " · fx" : ""}
                    {r.locked ? " · Locked" : ""}
                  </span>
                </div>
                <div className={styles.tokenActions}>
                  {r.locked ? <Badge variant="neutral">Locked</Badge> : null}
                  {(capabilities.reservedRows || capabilities.rows) && effectiveSectionId ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onInsertReservedRow(r.id, effectiveSectionId)}
                    >
                      Insert
                    </Button>
                  ) : null}
                  {capabilities.reservedRows && capabilities.reservedCatalog !== false ? (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        iconOnly
                        aria-label={`Edit reserved row ${title}`}
                        onClick={() => onEditReservedRow(r)}
                      >
                        <QrewIcon name="edit" size={12} />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        iconOnly
                        aria-label={`Delete reserved row ${title}`}
                        onClick={() => onRequestDeleteReservedRow(r.id, title)}
                      >
                        <QrewIcon name="trash" size={12} />
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
