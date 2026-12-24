"use client";

import React, { useState } from "react";
import { isApiError, useVoidInvoice } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Modal, Stack, Textarea } from "@/components/ui";
import type { InvoiceDto, InvoiceStatus } from "@/contracts/qrew1/invoices";
import { staleInvoiceTitle } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";

interface VoidInvoiceModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoiceId: string;
  readonly invoiceNumber: string;
  readonly status: InvoiceStatus;
  readonly lockVersion: number;
  readonly onVoided: (voided: InvoiceDto) => void;
  readonly onReload?: () => void;
}

export function VoidInvoiceModal({
  open,
  onClose,
  tenantId,
  officeId,
  invoiceId,
  invoiceNumber,
  status,
  lockVersion,
  onVoided,
  onReload,
}: VoidInvoiceModalProps) {
  const { showToast } = useUiFeedback();
  const voidMutation = useVoidInvoice(tenantId, officeId, invoiceId);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<{ code?: string; message: string } | null>(null);

  const handleClose = () => {
    setReason("");
    setReasonError(null);
    setSubmitError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError("Enter a reason for voiding this invoice.");
      return;
    }
    setReasonError(null);
    setSubmitError(null);

    try {
      const result = await voidMutation.mutateAsync({ lockVersion, reason: trimmed });
      showToast(`Voided ${invoiceNumber}`, "success");
      onVoided(result);
      onClose();
    } catch (err) {
      if (isApiError(err)) {
        const fieldErr = err.details.find((d) => d.field === "reason");
        if (fieldErr) setReasonError(fieldErr.message);
        setSubmitError({ code: err.code, message: err.message });
      } else {
        setSubmitError({ message: "Could not void this invoice. Try again." });
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={`Void ${invoiceNumber}`}
      description="This action is final and cannot be undone."
    >
      <form onSubmit={(e) => void handleSubmit(e)}>
        <Stack gap="4">
          <Alert
            variant="warning"
            title="Voiding is permanent"
            description={
              status === "issued"
                ? "The invoice will be marked VOID and its charge will be reversed on the client ledger."
                : "This draft will be permanently marked VOID and can no longer be edited or issued."
            }
          />

          {submitError && (
            <Alert
              variant="danger"
              title={staleInvoiceTitle(submitError.code) ?? submitError.message}
              action={
                staleInvoiceTitle(submitError.code) && onReload ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onClose();
                      onReload();
                    }}
                  >
                    Reload
                  </Button>
                ) : undefined
              }
            />
          )}

          <Textarea
            label="Reason"
            value={reason}
            maxLength={500}
            rows={3}
            placeholder="Why is this invoice being voided?"
            error={reasonError ?? undefined}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError(null);
            }}
            required
          />

          <div className={styles.modalActions}>
            <Button type="button" variant="secondary" onClick={handleClose} disabled={voidMutation.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={voidMutation.isPending}
              loading={voidMutation.isPending}
            >
              Void invoice
            </Button>
          </div>
        </Stack>
      </form>
    </Modal>
  );
}
