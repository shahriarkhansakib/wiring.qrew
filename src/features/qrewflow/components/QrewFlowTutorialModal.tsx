"use client";

import { Button, Modal } from "@/components/ui";
import styles from "./QrewFlowTutorialModal.module.css";

interface QrewFlowTutorialModalProps {
  open: boolean;
  onClose: () => void;
}

export function QrewFlowTutorialModal({ open, onClose }: QrewFlowTutorialModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Workflow editor guide"
      description="A quick guide to building and validating a workflow."
      size="md"
      footer={
        <Button variant="primary" size="sm" type="button" onClick={onClose}>
          Got it
        </Button>
      }
    >
      <ol className={styles.steps}>
        <li>
          <strong>1. Add and manage states.</strong> Use <b>Add state</b> to place a state at
          the center of the canvas. Right-click a state to rename it, change its type, or delete
          it.
        </li>
        <li>
          <strong>2. Connect states.</strong> Drag from a source handle to a target handle, or
          click a source handle then a target handle. Hover a transition to delete it or insert a
          state between its endpoints.
        </li>
        <li>
          <strong>3. Manage transitions.</strong> Select a transition and press{" "}
          <kbd className={styles.kbd}>Delete</kbd> or{" "}
          <kbd className={styles.kbd}>Backspace</kbd> to remove it.
        </li>
        <li>
          <strong>4. Validate and publish.</strong> Choose <b>Validate</b> to find disconnected
          states or missing initial/final states. Resolve warnings before publishing.
        </li>
        <li>
          <strong>5. Undo and redo.</strong> Use the toolbar buttons,{" "}
          <kbd className={styles.kbd}>Ctrl+Z</kbd>, or{" "}
          <kbd className={styles.kbd}>Ctrl+Shift+Z</kbd>.
        </li>
      </ol>
    </Modal>
  );
}
