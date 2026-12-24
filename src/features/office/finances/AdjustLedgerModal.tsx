"use client";

import React, { useRef, useState } from "react";
import { useAdjustLedger } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  Grid,
  Input,
  Modal,
  SegmentedPills,
  Select,
  Stack,
  Textarea,
} from "@/components/ui";
import type { CurrencyCode } from "@/contracts";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";
import {
  currencyOptions,
  mapFinancesApiError,
  parseAdjustmentAmountInput,
  todayIsoDate,
} from "./finances-helpers";

interface AdjustLedgerModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly clientId: string;
  readonly clientName: string;
  /** The currency the form starts in. */
  readonly currencyCode: string;
  /** The choices; with one or none, there is nothing to choose. */
  readonly currencies?: readonly string[];
  readonly onClose: () => void;
  readonly onSuccess?: () => void;
}

export function AdjustLedgerModal({
  open,
  tenantId,
  officeId,
  clientId,
  clientName,
  currencyCode: defaultCurrency,
  currencies = [],
  onClose,
  onSuccess,
}: AdjustLedgerModalProps) {
  const { showToast } = useUiFeedback();
  const adjustMutation = useAdjustLedger(tenantId, officeId);

  const [direction, setDirection] = useState<"charge" | "credit">("charge");
  const [pickedCurrency, setPickedCurrency] = useState<string | null>(null);
  const currency = pickedCurrency ?? defaultCurrency;
  const currencyChoice = currencyOptions(currencies, defaultCurrency);
  const [amountInput, setAmountInput] = useState("");
  const [occurredOn, setOccurredOn] = useState(todayIsoDate());
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const idempotency = useIdempotencyKey(open, {
    clientId,
    direction,
    currency,
    amountInput,
    occurredOn,
    reason,
  });
  const submittingRef = useRef(false);

  function resetForm() {
    setDirection("charge");
    setPickedCurrency(null);
    setAmountInput("");
    setOccurredOn(todayIsoDate());
    setReason("");
    setFormError(null);
    setFieldErrors({});
  }

  function handleClose() {
    if (adjustMutation.isPending) return;
    resetForm();
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (adjustMutation.isPending || submittingRef.current) return;
    setFormError(null);
    const errors: Record<string, string> = {};

    const parsedAmount = parseAdjustmentAmountInput(amountInput, direction, currency);
    if (!parsedAmount.ok) {
      errors.amountMinor = parsedAmount.message;
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      errors.reason = "Enter a reason for this adjustment";
    }
    if (occurredOn && occurredOn > todayIsoDate()) {
      errors.occurredOn = "Statement date cannot be in the future";
    }

    if (Object.keys(errors).length > 0 || !parsedAmount.ok) {
      setFieldErrors(errors);
      return;
    }

    submittingRef.current = true;
    try {
      await adjustMutation.mutateAsync({
        clientId,
        idempotencyKey: idempotency.key,
        body: {
          amountMinor: parsedAmount.minor,
          currency: currency as CurrencyCode,
          reason: trimmedReason,
          ...(occurredOn ? { occurredOn } : {}),
        },
      });
      idempotency.reset();
      showToast(`Posted adjustment for ${clientName}`, "success");
      resetForm();
      onSuccess?.();
      onClose();
    } catch (err) {
      idempotency.markError();
      const mapped = mapFinancesApiError(err, "Failed to post adjustment.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Manual ledger adjustment"
      description={`Post a debit or credit adjustment for ${clientName}.`}
      size="sm"
      closeDisabled={adjustMutation.isPending}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleClose}
            disabled={adjustMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="adjust-ledger-form"
            variant="primary"
            size="sm"
            loading={adjustMutation.isPending}
            disabled={adjustMutation.isPending}
          >
            Post adjustment
          </Button>
        </>
      }
    >
      <form id="adjust-ledger-form" onSubmit={(e) => void handleSubmit(e)}>
        <Stack gap="4">
          {formError ? <Alert variant="danger" title="Could not post adjustment" description={formError} /> : null}

          <SegmentedPills
            activeId={direction}
            onChange={(val) => setDirection(val === "credit" ? "credit" : "charge")}
            options={[
              { id: "charge", label: "Increase balance owed" },
              { id: "credit", label: "Credit / reduce owed" },
            ]}
          />

          {currencyChoice.length > 1 ? (
            <Select
              label="Currency"
              value={currency}
              options={currencyChoice}
              hint="This changes the balance in this currency only."
              disabled={adjustMutation.isPending}
              error={fieldErrors.currency}
              onChange={(e) => setPickedCurrency(e.target.value)}
            />
          ) : null}

          <Grid columns={{ base: 1, sm: 2 }} gap="4">
            <Input
              label={`Amount (${currency})`}
              value={amountInput}
              placeholder="0.00"
              disabled={adjustMutation.isPending}
              error={fieldErrors.amountMinor}
              onChange={(e) => setAmountInput(e.target.value)}
            />
            <Input
              label="Statement date"
              type="date"
              max={todayIsoDate()}
              value={occurredOn}
              disabled={adjustMutation.isPending}
              error={fieldErrors.occurredOn}
              onChange={(e) => setOccurredOn(e.target.value)}
            />
          </Grid>

          <Textarea
            label="Reason"
            value={reason}
            placeholder="Explain why this adjustment is being posted"
            maxLength={500}
            rows={3}
            disabled={adjustMutation.isPending}
            error={fieldErrors.reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Stack>
      </form>
    </Modal>
  );
}
