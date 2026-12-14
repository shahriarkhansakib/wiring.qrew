"use client";

import React, { useState } from "react";
import { useReceiveCommerceStock } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Modal, Stack, Textarea } from "@/components/ui";
import { mapCommerceApiErrors } from "../commerce-products-helpers";
import { formatVariantOptions, type InventoryVariantRow } from "../commerce-stock-helpers";

interface ReceiveStockModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly variant: InventoryVariantRow | null;
  readonly onClose: () => void;
}

export function ReceiveStockModal({
  open,
  tenantId,
  officeId,
  variant,
  onClose,
}: ReceiveStockModalProps) {
  const { showToast } = useUiFeedback();
  const receiveMutation = useReceiveCommerceStock(tenantId, officeId);

  const [quantityInput, setQuantityInput] = useState("1");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  if (!variant) return null;

  const mapped = mapCommerceApiErrors(receiveMutation.error, "Could not receive stock.", {
    renderedFields: ["quantity", "note"],
  });
  const alertMessage = localError ?? (mapped.isUnauthorized ? null : mapped.formError);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!variant) return;
    setLocalError(null);

    const trimmedQty = quantityInput.trim();
    const quantity = Number(trimmedQty);
    if (!trimmedQty || !Number.isInteger(quantity) || quantity < 1) {
      setLocalError("Enter a whole number quantity of at least 1.");
      return;
    }

    const trimmedNote = note.trim();
    try {
      const movement = await receiveMutation.mutateAsync({
        variantId: variant.id,
        body: {
          quantity,
          ...(trimmedNote ? { note: trimmedNote } : {}),
        },
      });
      showToast(
        `Received ${quantity} unit(s) for ${variant.sku} (on hand: ${movement.stockAfter}).`,
        "success"
      );
      onClose();
    } catch {
      // Surfaced via mapCommerceApiErrors
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Receive stock — ${variant.sku}`}
      description={`${variant.productName} · ${formatVariantOptions(variant.options)} · Current on hand: ${variant.stockOnHand}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={receiveMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="ec-receive-stock-form" loading={receiveMutation.isPending}>
            Receive stock
          </Button>
        </>
      }
    >
      <form id="ec-receive-stock-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {alertMessage ? <Alert variant="danger" title={alertMessage} /> : null}

          <Input
            label="Quantity"
            type="number"
            min={1}
            step={1}
            required
            value={quantityInput}
            onChange={(e) => {
              setQuantityInput(e.target.value);
              setLocalError(null);
            }}
            error={mapped.fieldErrors.quantity}
          />

          <Textarea
            label="Note (optional)"
            rows={2}
            placeholder="Supplier delivery reference or packing note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            error={mapped.fieldErrors.note}
          />
        </Stack>
      </form>
    </Modal>
  );
}
