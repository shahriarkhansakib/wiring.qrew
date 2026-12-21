"use client";

import React from "react";
import { Alert, Button, Modal } from "@/components/ui";
import type { FormulaUsage } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface DeleteUsageModalProps {
  open: boolean;
  itemName: string;
  usages: readonly FormulaUsage[];
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteUsageModal({
  open,
  itemName,
  usages,
  onCancel,
  onConfirm,
}: DeleteUsageModalProps) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={`Delete ${itemName}?`}
      size="sm"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" onClick={onConfirm}>
            {usages.length > 0 ? "Delete anyway" : "Delete"}
          </Button>
        </>
      }
    >
      {usages.length > 0 ? (
        <div>
          <Alert
            variant="warning"
            title={`Used by ${usages.length} formula${usages.length === 1 ? "" : "s"}`}
            description="Deleting this item will break the formulas below until they are updated."
          />
          <ul className={styles.usageList}>
            {usages.map((u, idx) => (
              <li key={`${u.label}-${idx}`}>{u.label}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p>Remove &ldquo;{itemName}&rdquo; from this document? You can undo this action.</p>
      )}
    </Modal>
  );
}
