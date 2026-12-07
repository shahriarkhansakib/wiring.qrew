"use client";

import React from "react";
import type { IconName } from "@/lib/types";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { QrewIcon } from "./Icons";
import { Modal } from "./modal";

export type ConfirmDialogVariant = "default" | "danger";

export interface ConfirmDialogDoNotAskAgain {
  label?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmDialogVariant;
  loading?: boolean;
  icon?: IconName;
  doNotAskAgain?: ConfirmDialogDoNotAskAgain;
  dismissible?: boolean;
}

/**
 * Confirmation dialog built on `Modal`, supporting destructive variants,
 * safe-action initial focus, async loading states, and an optional
 * "Don't ask again" preference checkbox.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  loading = false,
  icon,
  doNotAskAgain,
  dismissible = true,
}: ConfirmDialogProps) {
  const handleClose = () => {
    if (loading) return;
    onClose();
  };

  const handleConfirm = () => {
    if (loading) return;
    onConfirm();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      size="sm"
      dismissible={dismissible}
      closeDisabled={loading}
      className="qrew-ui-confirm-dialog"
      footer={
        <>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleClose}
            disabled={loading}
            autoFocus={variant === "danger"}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant === "danger" ? "danger" : "primary"}
            size="sm"
            loading={loading}
            disabled={loading}
            onClick={handleConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="qrew-ui-confirm-layout">
        {icon ? (
          <div
            className={`qrew-ui-confirm-icon qrew-ui-confirm-icon--${variant}`}
            aria-hidden="true"
          >
            <QrewIcon name={icon} size={18} />
          </div>
        ) : null}
        <div className="qrew-ui-confirm-content">
          <div className="qrew-ui-confirm-message">{description}</div>
          {doNotAskAgain ? (
            <Checkbox
              label={doNotAskAgain.label ?? "Don't ask me again"}
              checked={doNotAskAgain.checked}
              disabled={loading}
              onChange={(e) => doNotAskAgain.onChange(e.target.checked)}
            />
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
