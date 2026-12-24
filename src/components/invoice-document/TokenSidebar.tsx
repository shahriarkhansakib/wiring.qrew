"use client";

import React, { useState } from "react";
import { DecimalStringSchema } from "@/contracts/qrew1/invoices";
import { Button, Input, QrewIcon, Tooltip } from "@/components/ui";
import type { Row, TokenId } from "@/lib/formula";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import type { FormulaTokenItem, TokenCategory, TokenPoolData } from "./ops/formula-tokens";
import { isValidNumericInput, sanitizeTransientNumeric } from "./ops/numeric-input";
import { TokenLegendModal } from "./TokenLegendModal";
import { TokenSectionTree } from "./TokenSectionTree";
import { TokenSidebarReservedTab } from "./TokenSidebarReservedTab";
import type { InvoiceDocumentCapabilities } from "./types";
import styles from "./TokenSidebar.module.css";

interface TokenSidebarProps {
  document: InvoiceDocument;
  tokenPool: TokenPoolData;
  cyclicReasons: ReadonlyMap<TokenId, string>;
  capabilities: InvoiceDocumentCapabilities;
  hasActiveFormula: boolean;
  onInsertTokenName: (name: string) => void;
  onAddConstant: (label: string, value: string) => void;
  onUpdateConstant: (constantId: TokenId, patch: { label?: string; value?: string }) => void;
  onRequestDeleteConstant: (constantId: TokenId, label: string) => void;
  onOpenNewReservedRow: () => void;
  onEditReservedRow: (row: Row) => void;
  onInsertReservedRow: (reservedRowId: TokenId, sectionId: TokenId) => void;
  onRequestDeleteReservedRow: (reservedRowId: TokenId, label: string) => void;
  onClose: () => void;
}

const CATEGORY_DOT_CLASS: Record<TokenCategory, string> = {
  constant: styles.dotConstant!,
  header: styles.dotHeader!,
  column: styles.dotColumn!,
  row: styles.dotRow!,
  section: styles.dotSection!,
  grandTotal: styles.dotGrandTotal!,
};

export function TokenSidebar({
  document,
  tokenPool,
  cyclicReasons,
  capabilities,
  hasActiveFormula,
  onInsertTokenName,
  onAddConstant,
  onUpdateConstant,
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
  const [legendOpen, setLegendOpen] = useState(false);
  const [showConstForm, setShowConstForm] = useState(false);
  const [constLabel, setConstLabel] = useState("");
  const [constValue, setConstValue] = useState("0");
  const [editingConstId, setEditingConstId] = useState<TokenId | null>(null);
  const [editConstLabel, setEditConstLabel] = useState("");
  const [editConstValue, setEditConstValue] = useState("0");

  const canInsert = capabilities.formulas && hasActiveFormula;
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  const renderTokenRow = (
    token: FormulaTokenItem,
    extraActions?: React.ReactNode,
  ) => {
    const cyclicReason = cyclicReasons.get(token.id);
    const isCyclic = Boolean(cyclicReason);
    const rowClasses = [styles.tokenRow, isCyclic ? styles.tokenRowCyclic : ""]
      .filter(Boolean)
      .join(" ");

    const content = (
      <div key={token.id} className={rowClasses}>
        <div className={styles.tokenLeft}>
          <span
            className={`${styles.categoryDot} ${CATEGORY_DOT_CLASS[token.category]}`}
            aria-hidden="true"
          />
          <div className={styles.tokenInfo}>
            <span className={`${styles.tokenName} ${isCyclic ? styles.tokenNameCyclic : ""}`}>
              {token.name}
            </span>
            <span className={styles.tokenSub}>{token.subLabel}</span>
          </div>
        </div>

        <div className={styles.tokenRight}>
          {token.liveValue !== null ? (
            <span className={styles.tokenValue}>{token.liveValue}</span>
          ) : null}
          {isCyclic ? (
            <span className={styles.cyclicWarnIcon} aria-hidden="true">
              <QrewIcon name="alert" size={12} />
            </span>
          ) : canInsert ? (
            <Button
              size="sm"
              variant="ghost"
              onMouseDown={keepFocus}
              onClick={() => onInsertTokenName(token.name)}
              title={`Insert [${token.name}]`}
            >
              Insert
            </Button>
          ) : null}
          {extraActions}
        </div>
      </div>
    );

    if (cyclicReason) {
      return (
        <Tooltip key={token.id} content={cyclicReason} placement="top">
          {content}
        </Tooltip>
      );
    }

    return content;
  };

  return (
    <aside className={styles.sidebar} aria-label="Tokens and reserved rows">
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <h3 className={styles.title}>Document toolbox</h3>
          <div className={styles.headerActions}>
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label="Token pool legend"
              title="Token pool legend"
              onClick={() => setLegendOpen(true)}
            >
              <QrewIcon name="info" size={14} />
            </Button>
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
                        const label = constLabel.trim();
                        const val = sanitizeTransientNumeric(constValue) || "0";
                        if (!label || !DecimalStringSchema.safeParse(val).success) return;
                        onAddConstant(label, val);
                        setConstLabel("");
                        setConstValue("0");
                        setShowConstForm(false);
                      }}
                    >
                      Add constant
                    </Button>
                  </div>
                </div>
              ) : null}

              {tokenPool.constants.length === 0 ? (
                <span className={styles.sectionHint}>No constants defined yet.</span>
              ) : (
                <div className={styles.tokenList}>
                  {tokenPool.constants.map((c) => {
                    if (editingConstId === c.id && capabilities.constants) {
                      return (
                        <div key={c.id} className={styles.constantForm}>
                          <Input
                            size="sm"
                            aria-label="Constant name"
                            value={editConstLabel}
                            onChange={(e) => setEditConstLabel(e.target.value)}
                          />
                          <Input
                            size="sm"
                            inputMode="decimal"
                            aria-label="Constant value"
                            value={editConstValue}
                            onChange={(e) => {
                              if (isValidNumericInput(e.target.value)) {
                                setEditConstValue(e.target.value);
                              }
                            }}
                          />
                          <div className={styles.formButtons}>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingConstId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                const label = editConstLabel.trim();
                                const value = sanitizeTransientNumeric(editConstValue) || "0";
                                if (!label || !DecimalStringSchema.safeParse(value).success) return;
                                onUpdateConstant(c.id, { label, value });
                                setEditingConstId(null);
                              }}
                            >
                              Save
                            </Button>
                          </div>
                        </div>
                      );
                    }

                    return renderTokenRow(
                      c,
                      capabilities.constants ? (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            iconOnly
                            aria-label={`Edit constant ${c.name}`}
                            onClick={() => {
                              setEditingConstId(c.id);
                              setEditConstLabel(c.name);
                              setEditConstValue(c.liveValue ?? "0");
                            }}
                          >
                            <QrewIcon name="edit" size={12} />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            iconOnly
                            aria-label={`Delete constant ${c.name}`}
                            onClick={() => onRequestDeleteConstant(c.id, c.name)}
                          >
                            <QrewIcon name="trash" size={12} />
                          </Button>
                        </>
                      ) : null,
                    );
                  })}
                </div>
              )}
            </div>

            <div className={styles.group}>
              <div className={styles.groupHeader}>
                <span className={styles.groupTitle}>Header & Invoice</span>
              </div>
              <span className={styles.sectionHint}>
                Exchange Rate and numeric header inputs.
              </span>
              <div className={styles.tokenList}>
                {tokenPool.headerFields.map((item) => renderTokenRow(item))}
              </div>
            </div>

            <div className={styles.group}>
              <div className={styles.groupHeader}>
                <span className={styles.groupTitle}>Number Columns</span>
              </div>
              <span className={styles.sectionHint}>
                Use inside row or column formulas.
              </span>
              <div className={styles.tokenList}>
                {tokenPool.numberColumns.map((col) => renderTokenRow(col))}
              </div>
            </div>

            <div className={styles.group}>
              <div className={styles.groupHeader}>
                <span className={styles.groupTitle}>Sections</span>
              </div>
              <TokenSectionTree
                sections={tokenPool.sections}
                renderTokenRow={(t) => renderTokenRow(t)}
              />
            </div>
          </>
        ) : (
          <TokenSidebarReservedTab
            document={document}
            capabilities={capabilities}
            onOpenNewReservedRow={onOpenNewReservedRow}
            onEditReservedRow={onEditReservedRow}
            onInsertReservedRow={onInsertReservedRow}
            onRequestDeleteReservedRow={onRequestDeleteReservedRow}
          />
        )}
      </div>

      {tab === "tokens" ? (
        <div className={styles.pinnedFooter}>{renderTokenRow(tokenPool.grandTotal)}</div>
      ) : null}

      <TokenLegendModal open={legendOpen} onClose={() => setLegendOpen(false)} />
    </aside>
  );
}
