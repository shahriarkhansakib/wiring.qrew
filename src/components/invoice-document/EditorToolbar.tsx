"use client";

import React from "react";
import { Badge, Button, QrewIcon } from "@/components/ui";
import { hasAnyCapability, type InvoiceDocumentCapabilities } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface EditorToolbarProps {
  capabilities: InvoiceDocumentCapabilities;
  canUndo: boolean;
  canRedo: boolean;
  sidebarOpen: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAddSection: () => void;
  onAddColumn: () => void;
  onToggleSidebar: () => void;
}

export function EditorToolbar({
  capabilities,
  canUndo,
  canRedo,
  sidebarOpen,
  onUndo,
  onRedo,
  onAddSection,
  onAddColumn,
  onToggleSidebar,
}: EditorToolbarProps) {
  const anyEditable = hasAnyCapability(capabilities);

  if (!anyEditable) {
    return (
      <div className={styles.toolbar}>
        <Badge variant="neutral">Read-only</Badge>
      </div>
    );
  }

  return (
    <div className={styles.toolbar}>
      <div className={styles.toolbarGroup}>
        <Button
          size="sm"
          variant="outline"
          disabled={!canUndo}
          onClick={onUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          Undo
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
        >
          Redo
        </Button>
      </div>

      <div className={styles.toolbarGroup}>
        {capabilities.sections ? (
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<QrewIcon name="plus" size={14} />}
            onClick={onAddSection}
          >
            Add section
          </Button>
        ) : null}
        {capabilities.columns ? (
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<QrewIcon name="plus" size={14} />}
            onClick={onAddColumn}
          >
            Add column
          </Button>
        ) : null}
        {capabilities.formulas || capabilities.constants || capabilities.reservedRows ? (
          <Button
            size="sm"
            variant={sidebarOpen ? "secondary" : "outline"}
            onClick={onToggleSidebar}
          >
            {sidebarOpen ? "Hide panel" : "Tokens & catalog"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
