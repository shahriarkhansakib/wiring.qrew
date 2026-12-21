"use client";

import React, { useState } from "react";
import { Badge, Button, EmptyState, Input, QrewIcon, Select } from "@/components/ui";
import {
  EXCHANGE_RATE_TOKEN,
  type InvoiceDocument,
  type Row,
  type TokenId,
  type TokenLabels,
} from "@/lib/formula";
import { isValidNumericInput } from "./ops/numeric-input";
import type { InvoiceDocumentCapabilities } from "./types";
import styles from "./TokenSidebar.module.css";

interface TokenSidebarProps {
  document: InvoiceDocument;
  labels: TokenLabels;
  capabilities: InvoiceDocumentCapabilities;
  hasActiveFormula: boolean;
  onInsertTokenName: (name: string) => void;
  onAddConstant: (label: string, value: string) => void;
  onRequestDeleteConstant: (constantId: TokenId, label: string) => void;
  onOpenNewReservedRow: () => void;
  onEditReservedRow: (row: Row) => void;
  onInsertReservedRow: (reservedRowId: TokenId, sectionId: TokenId) => void;
  onRequestDeleteReservedRow: (reservedRowId: TokenId, label: string) => void;
  onClose: () => void;
}

export function TokenSidebar({
  document,
  labels,
  capabilities,
  hasActiveFormula,
  onInsertTokenName,
  onAddConstant,
  onRequestDeleteConstant,
  onOpenNewReservedRow,
  onEditReservedRow,
  onInsertReservedRow,
  onRequestDeleteReservedRow,
  onClose,
}: TokenSidebarProps) {
  const [tab, setTab] = useState<"tokens" | "reserved">(
    capabilities.formulas || capabilities.constants ? "tokens" : "reserved",
  );
  const [showConstForm, setShowConstForm] = useState(false);
  const [constLabel, setConstLabel] = useState("");
  const [constValue, setConstValue] = useState("0");
  const [targetSectionId, setTargetSectionId] = useState(document.sections[0]?.id ?? "");

  const effectiveSectionId =
    document.sections.some((s) => s.id === targetSectionId)
      ? targetSectionId
      : (document.sections[0]?.id ?? "");

  const descCol =
    document.columns.find((c) => c.role === "description") ??
    document.columns.find((c) => c.type === "text");

  const renderTokenChip = (id: TokenId, sub?: string) => {
    const name = labels[id] ?? id;
    return (
      <div key={id} className={styles.tokenRow}>
        <div className={styles.tokenInfo}>
          <span className={styles.tokenName}>{name}</span>
          {sub ? <span className={styles.tokenSub}>{sub}</span> : null}
        </div>
        {capabilities.formulas && hasActiveFormula ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onInsertTokenName(name)}
            title={`Insert [${name}]`}
          >
            Insert
          </Button>
        ) : null}
      </div>
    );
  };

  return (
    <aside className={styles.sidebar} aria-label="Tokens and reserved rows">
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <h3 className={styles.title}>Document toolbox</h3>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label="Close toolbox"
            onClick={onClose}
          >
            <QrewIcon name="close" size={14} />
          </Button>
        </div>

        <div className={styles.tabRow}>
          <Button
            size="sm"
            variant={tab === "tokens" ? "secondary" : "ghost"}
            onClick={() => setTab("tokens")}
          >
            Tokens
          </Button>
          <Button
            size="sm"
            variant={tab === "reserved" ? "secondary" : "ghost"}
            onClick={() => setTab("reserved")}
          >
            Reserved ({document.reservedRows.length})
          </Button>
        </div>
      </div>

      <div className={styles.body}>
        {tab === "tokens" ? (
          <>
            <div className={styles.group}>
              <div className={styles.groupHeader}>
                <span className={styles.groupTitle}>Constants</span>
                {capabilities.constants ? (
                  <Button size="sm" variant="ghost" onClick={() => setShowConstForm((v) => !v)}>
                    {showConstForm ? "Cancel" : "+ Add"}
                  </Button>
                ) : null}
              </div>

              {showConstForm && capabilities.constants ? (
                <div className={styles.constantForm}>
                  <Input
                    size="sm"
                    placeholder="Name (e.g. VAT Rate)"
                    value={constLabel}
                    onChange={(e) => setConstLabel(e.target.value)}
                  />
                  <Input
                    size="sm"
                    inputMode="decimal"
                    placeholder="Value (e.g. 0.15)"
                    value={constValue}
                    onChange={(e) => {
                      if (isValidNumericInput(e.target.value)) {
                        setConstValue(e.target.value);
                      }
                    }}
                  />
                  <div className={styles.formButtons}>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        if (!constLabel.trim()) return;
                        onAddConstant(constLabel.trim(), constValue.trim() || "0");
                        setConstLabel("");
                        setConstValue("0");
                        setShowConstForm(false);
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className={styles.tokenList}>
                {renderTokenChip(EXCHANGE_RATE_TOKEN, "Invoice rate")}
                {document.constants.map((c) => (
                  <div key={c.id} className={styles.tokenRow}>
                    <div className={styles.tokenInfo}>
                      <span className={styles.tokenName}>{labels[c.id] ?? c.label}</span>
                      <span className={styles.tokenSub}>= {c.value}</span>
                    </div>
                    <div className={styles.tokenActions}>
                      {capabilities.formulas && hasActiveFormula ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onInsertTokenName(labels[c.id] ?? c.label)}
                        >
                          Insert
                        </Button>
                      ) : null}
                      {capabilities.constants ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          aria-label={`Delete constant ${c.label}`}
                          onClick={() => onRequestDeleteConstant(c.id, c.label)}
                        >
                          <QrewIcon name="trash" size={12} />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.group}>
              <span className={styles.groupTitle}>Number columns</span>
              <div className={styles.tokenList}>
                {document.columns
                  .filter((c) => c.type === "number")
                  .map((c) => renderTokenChip(c.id, c.role === "amount" ? "Amount" : "Column"))}
              </div>
            </div>

            <div className={styles.group}>
              <span className={styles.groupTitle}>Sections</span>
              <div className={styles.tokenList}>
                {document.sections.map((s) => (
                  <React.Fragment key={s.id}>
                    {renderTokenChip(s.baseId, "Base")}
                    {renderTokenChip(s.id, "Subtotal")}
                    {s.charges.map((ch) => renderTokenChip(ch.id, "Charge"))}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </>
        ) : (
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
                  const title = (descCol ? r.cells[descCol.id]?.trim() : "") || `Reserved Row ${idx + 1}`;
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
        )}
      </div>
    </aside>
  );
}
