"use client";

import React from "react";
import { Alert, Badge, Button, Input } from "@/components/ui";
import styles from "./InvoiceDocumentEditor.module.css";

interface FormulaBarProps {
  canEditFormulas: boolean;
  targetLabel: string | null;
  draft: string;
  parseError: string | null;
  onChangeDraft: (value: string) => void;
  onCommit: () => void;
  onClearSelection: () => void;
}

export function FormulaBar({
  canEditFormulas,
  targetLabel,
  draft,
  parseError,
  onChangeDraft,
  onCommit,
  onClearSelection,
}: FormulaBarProps) {
  if (!canEditFormulas) return null;

  return (
    <div className={styles.cellWrap}>
      <div className={styles.formulaBar}>
        <span className={styles.formulaFx}>fx</span>
        {targetLabel ? (
          <span className={styles.formulaTargetBadge}>{targetLabel}</span>
        ) : (
          <Badge variant="neutral">Select a formula cell</Badge>
        )}
        <Input
          size="sm"
          containerClassName={styles.formulaInputWrap}
          className={styles.formulaInput}
          value={draft}
          disabled={!targetLabel}
          placeholder={
            targetLabel
              ? "Enter expression (e.g. [Qty] * [Unit Price]) or leave blank"
              : "Click a calculated column, row amount, charge, or total"
          }
          aria-label="Formula expression"
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => onChangeDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onCommit();
            } else if (e.key === "Escape") {
              onClearSelection();
            }
          }}
        />
        {targetLabel ? (
          <Button size="sm" variant="primary" onClick={onCommit}>
            Apply
          </Button>
        ) : null}
      </div>
      {parseError ? <Alert variant="danger" title="Formula error" description={parseError} /> : null}
    </div>
  );
}
