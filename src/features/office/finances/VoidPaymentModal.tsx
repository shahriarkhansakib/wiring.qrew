"use client";

import React, { useState } from "react";
import { useVoidPayment } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Modal, Stack, Textarea } from "@/components/ui";
import type { PaymentDto } from "@/contracts";
import { formatAmountInOfficeCurrency, mapFinancesApiError } from "./finances-helpers";
import styles from "./OfficeFinancesView.module.css";

interface VoidPaymentModalProps {
  readonly payment: PaymentDto | null;
  readonly tenantId: string;
  readonly officeId: string;
  readonly currencyCode: string | null;
  readonly onClose: () => void;
  readonly onSuccess?: () => void;
}

export function VoidPaymentModal({
  payment,
  tenantId,
  officeId,
  currencyCode,
  onClose,
  onSuccess,
}: VoidPaymentModalProps) {
  const { showToast } = useUiFeedback();
  const voidMutation = useVoidPayment(tenantId, officeId);

  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function handleClose() {
    if (voidMutation.isPending) return;
    setReason("");
    setFormError(null);
    setFieldErrors({});
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payment) return;
    setFormError(null);

    const trimmed = reason.trim();
    if (!trimmed) {
      setFieldErrors({ reason: "Enter a reason for voiding this payment" });
      return;
    }

    try {
      await voidMutation.mutateAsync({
        paymentId: payment.id,
        body: { reason: trimmed },
      });
      showToast(`Voided payment ${payment.number}`, "success");
      setReason("");
      setFieldErrors({});
      onSuccess?.();
      onClose();
    } catch (err) {
      const mapped = mapFinancesApiError(err, "Failed to void payment.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <Modal
      open={Boolean(payment)}
      onClose={handleClose}
      title="Void payment"
      description="Voiding posts a reversing entry in the client ledger while keeping the MR number."
      size="sm"
      closeDisabled={voidMutation.isPending}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleClose}
            disabled={voidMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="void-payment-form"
            variant="danger"
            size="sm"
            loading={voidMutation.isPending}
            disabled={voidMutation.isPending}
          >
            Void payment
          </Button>
        </>
      }
    >
      {payment ? (
        <form id="void-payment-form" onSubmit={(e) => void handleSubmit(e)}>
          <Stack gap="4">
            {formError ? <Alert variant="danger" title="Could not void payment" description={formError} /> : null}

            <div className={styles.paymentPreview}>
              <strong className={styles.mono}>{payment.number}</strong>
              <span>
                {formatAmountInOfficeCurrency(payment.amountMinor, currencyCode)} · {payment.methodName} · {payment.paidOn}
              </span>
            </div>

            <Textarea
              label="Reason"
              value={reason}
              placeholder="Explain why this payment is being voided"
              maxLength={500}
              rows={3}
              disabled={voidMutation.isPending}
              error={fieldErrors.reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Stack>
        </form>
      ) : null}
    </Modal>
  );
}
