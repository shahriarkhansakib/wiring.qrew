"use client";

import React, { useState } from "react";
import { Alert, Button, Input, Modal, Stack } from "@/components/ui";
import styles from "./SecurityTab.module.css";

/** Reusable password confirmation modal for enabling or disabling Better Auth 2FA in `http` mode. */
export function TwoFactorPasswordModal({
  open,
  title,
  description,
  confirmLabel,
  confirmVariant = "primary",
  loading,
  error,
  onClearError,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: "primary" | "danger";
  loading: boolean;
  error: string | null;
  onClearError: () => void;
  onClose: () => void;
  onConfirm: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState("");

  const handleClose = () => {
    if (loading) return;
    setPassword("");
    setFieldError("");
    onClearError();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setFieldError("Current password is required.");
      return;
    }
    setFieldError("");
    onClearError();
    try {
      await onConfirm(password);
      setPassword("");
    } catch {
      // Error surfaced via `error` prop from parent.
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      closeDisabled={loading}
      title={title}
      size="sm"
      footer={
        <div className={styles.modalFooterActions}>
          <Button variant="secondary" disabled={loading} onClick={handleClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="twofa-password-confirm-form"
            variant={confirmVariant}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <form id="twofa-password-confirm-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <Stack gap="3">
          <p className={styles.modalCopy}>{description}</p>

          {error ? <Alert variant="danger" title="Verification failed" description={error} /> : null}

          <Input
            id="twofa-confirm-password"
            name="password"
            type="password"
            label="Current Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            error={fieldError}
            disabled={loading}
            required
            onChange={(e) => {
              setPassword(e.target.value);
              setFieldError("");
              onClearError();
            }}
          />
        </Stack>
      </form>
    </Modal>
  );
}
