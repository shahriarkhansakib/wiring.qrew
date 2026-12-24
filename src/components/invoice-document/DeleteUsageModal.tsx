"use client";

import React, { useState } from "react";
import { Alert, Button, Checkbox, Modal } from "@/components/ui";
import type { FormulaUsage } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface DeleteUsageModalProps {
  open: boolean;
  itemName: string;
  usages: readonly FormulaUsage[];
  canSkipConfirm?: boolean;
  /** A line of the template on an invoice: the formulas go on without it. */
  countsAsZero?: boolean;
  /** Undo cannot bring it back: that needs a permission the person does not have. */
  permanent?: boolean;
  onCancel: () => void;
  onConfirm: (dontAskAgain: boolean) => void;
}

function DeleteUsageModalBody({
  itemName,
  usages,
  canSkipConfirm,
  countsAsZero,
  permanent,
  onCancel,
  onConfirm,
}: Omit<DeleteUsageModalProps, "open">) {
  const [dontAskAgain, setDontAskAgain] = useState(false);

  return (
    <Modal
      open
      onClose={onCancel}
      title={`Delete ${itemName}?`}
      size="sm"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" onClick={() => onConfirm(dontAskAgain)}>
            {usages.length > 0 ? "Delete anyway" : "Delete"}
          </Button>
        </>
      }
    >
      {permanent ? (
        <Alert
          variant="warning"
          title="You cannot undo this"
          description="Bringing it back needs a permission you do not have."
        />
      ) : null}
      {usages.length > 0 ? (
        <div>
          <Alert
            variant="warning"
            title={`Used by ${usages.length} formula${usages.length === 1 ? "" : "s"}`}
            description={
              countsAsZero
                ? "Once deleted, it counts as 0 in the formulas below."
                : "Deleting this item will break the formulas below until they are updated."
            }
          />
          <ul className={styles.usageList}>
            {usages.map((u, idx) => (
              <li key={`${u.label}-${idx}`}>{u.label}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className={styles.cellWrap}>
          <p>
            Remove &ldquo;{itemName}&rdquo; from this document?
            {permanent ? null : " You can undo this action."}
          </p>
          {canSkipConfirm && !permanent ? (
            <Checkbox
              label="Don't ask again in this document"
              checked={dontAskAgain}
              onChange={(e) => setDontAskAgain(e.target.checked)}
            />
          ) : null}
        </div>
      )}
    </Modal>
  );
}

export function DeleteUsageModal({
  open,
  itemName,
  usages,
  canSkipConfirm,
  countsAsZero,
  permanent,
  onCancel,
  onConfirm,
}: DeleteUsageModalProps) {
  if (!open) return null;
  return (
    <DeleteUsageModalBody
      key={`${itemName}-${usages.length}`}
      itemName={itemName}
      usages={usages}
      canSkipConfirm={canSkipConfirm}
      countsAsZero={countsAsZero}
      permanent={permanent}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
