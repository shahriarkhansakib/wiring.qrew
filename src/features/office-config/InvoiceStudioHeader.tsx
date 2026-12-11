"use client";

import React from "react";
import { Button, Input, QrewIcon } from "@/components/ui";
import type { InvoiceTemplate } from "@/lib/types";
import styles from "./InvoiceTemplates.module.css";

interface InvoiceStudioHeaderProps {
  template: InvoiceTemplate;
  sidebarOpen: boolean;
  isSaving: boolean;
  onBack: () => void;
  onChangeName: (name: string) => void;
  onBlurName: (name: string) => void;
  onToggleSidebar: () => void;
  onPreview: () => void;
  onSave: () => void;
}

export function InvoiceStudioHeader({
  template,
  sidebarOpen,
  isSaving,
  onBack,
  onChangeName,
  onBlurName,
  onToggleSidebar,
  onPreview,
  onSave,
}: InvoiceStudioHeaderProps) {
  return (
    <header className={styles.studioHeader}>
      <div className={styles.studioHeaderLeft}>
        <Button
          variant="ghost"
          size="md"
          iconOnly
          id="btn-studio-back"
          className={styles.backArrowBtn}
          title="Back to Invoice Templates"
          aria-label="Back to Invoice Templates"
          onClick={onBack}
        >
          <QrewIcon name="chevronLeft" size={18} />
        </Button>

        <Input
          id="designer-title-input"
          size="sm"
          containerClassName={styles.titleFieldWrap}
          className={styles.titleInput}
          value={template.name}
          placeholder="Template Name"
          title="Click to edit template name"
          aria-label="Template Name"
          onChange={(e) => onChangeName(e.target.value)}
          onBlur={(e) => onBlurName(e.target.value.trim() || "Untitled Template")}
        />
      </div>

      <div className={styles.studioHeaderRight}>
        <Button
          variant={sidebarOpen ? "secondary" : "outline"}
          size="sm"
          id="btn-toggle-sidebar"
          title={sidebarOpen ? "Hide Token Pool Sidebar" : "Show Token Pool Sidebar"}
          aria-label="Toggle Token Pool Sidebar"
          onClick={onToggleSidebar}
        >
          {sidebarOpen ? "# Hide Tokens" : "# Show Tokens"}
        </Button>

        <Button variant="secondary" size="sm" id="btn-preview-template" onClick={onPreview}>
          Preview
        </Button>

        <Button
          variant="primary"
          size="sm"
          id="btn-save-template"
          loading={isSaving}
          leftIcon={<QrewIcon name="check" size={14} />}
          onClick={onSave}
        >
          Save
        </Button>
      </div>
    </header>
  );
}

interface InvoiceStudioFormulaBarProps {
  formulaBarRef: React.RefObject<HTMLDivElement | null>;
  tokenLabel: string;
  formulaDraft: string;
  hasSelectedCell: boolean;
  onChangeDraft: (val: string) => void;
  onCommit: (eq: string) => void;
  onCancelSelection: () => void;
  onBlurCommit: () => void;
}

export function InvoiceStudioFormulaBar({
  formulaBarRef,
  tokenLabel,
  formulaDraft,
  hasSelectedCell,
  onChangeDraft,
  onCommit,
  onCancelSelection,
  onBlurCommit,
}: InvoiceStudioFormulaBarProps) {
  return (
    <div className={styles.formulaBarContainer}>
      <div className={styles.formulaSpacer} aria-hidden="true" />
      <div ref={formulaBarRef} className={styles.formulaBar}>
        <div className={styles.formulaPrefix}>
          <span className={styles.formulaFx}>fx</span>
          <span
            id="designer-active-token-badge"
            className={`${styles.formulaToken} ${
              tokenLabel !== "no cell selected" ? styles.formulaTokenActive : ""
            }`.trim()}
          >
            {tokenLabel}
          </span>
        </div>
        <Input
          id="designer-formula-input"
          size="sm"
          containerClassName={styles.formulaInputWrap}
          className={styles.formulaInput}
          value={formulaDraft}
          onChange={(e) => onChangeDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onCommit(formulaDraft.trim() || "0");
            } else if (e.key === "Escape") {
              onCancelSelection();
            }
          }}
          onBlur={onBlurCommit}
          placeholder={hasSelectedCell ? "Enter number or = FORMULA..." : ""}
          aria-label="Formula input"
          spellCheck={false}
          autoComplete="off"
        />
      </div>
    </div>
  );
}
