"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, isApiError, queryKeys, useAdjustCommerceStock } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Modal, Stack, Textarea } from "@/components/ui";
import { mapCommerceApiErrors } from "../commerce-products-helpers";
import {
  formatInsufficientStockError,
  formatVariantOptions,
  type InventoryVariantRow,
} from "../commerce-stock-helpers";

interface AdjustStockModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly variant: InventoryVariantRow | null;
  readonly onClose: () => void;
}

export function AdjustStockModal({
  open,
  tenantId,
  officeId,
  variant,
  onClose,
}: AdjustStockModalProps) {
  const qc = useQueryClient();
  const { showToast } = useUiFeedback();
  const adjustMutation = useAdjustCommerceStock(tenantId, officeId);

  const [deltaInput, setDeltaInput] = useState("");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [insufficientStockError, setInsufficientStockError] = useState<string | null>(null);
  const [refreshedStock, setRefreshedStock] = useState<number | null>(null);

  if (!variant) return null;

  const displayedStock = refreshedStock ?? variant.stockOnHand;
  const mapped = mapCommerceApiErrors(adjustMutation.error, "Could not adjust stock.", {
    renderedFields: ["delta", "note"],
  });
  const alertMessage =
    localError ?? insufficientStockError ?? (mapped.isUnauthorized ? null : mapped.formError);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!variant) return;
    setLocalError(null);
    setInsufficientStockError(null);

    const trimmedDelta = deltaInput.trim();
    const delta = Number(trimmedDelta);
    if (!trimmedDelta || !Number.isInteger(delta) || delta === 0) {
      setLocalError("Enter a non-zero whole number for delta (e.g. -2 or 5).");
      return;
    }

    const trimmedNote = note.trim();
    if (!trimmedNote) {
      setLocalError("Note is required for stock adjustments.");
      return;
    }

    try {
      const movement = await adjustMutation.mutateAsync({
        variantId: variant.id,
        body: { delta, note: trimmedNote },
      });
      showToast(
        `Adjusted ${variant.sku} by ${delta > 0 ? `+${delta}` : delta} (on hand: ${movement.stockAfter}).`,
        "success"
      );
      onClose();
    } catch (error) {
      if (isApiError(error) && error.code === "INSUFFICIENT_STOCK") {
        void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
        let latestStock: number | null = null;
        try {
          const freshProduct = await api.commerce.getProduct(tenantId, officeId, variant.productId);
          qc.setQueryData(
            queryKeys.commerce.productDetail(tenantId, officeId, variant.productId),
            freshProduct
          );
          const freshVariant = freshProduct.variants.find((v) => v.id === variant.id);
          if (freshVariant) {
            latestStock = freshVariant.stockOnHand;
            setRefreshedStock(freshVariant.stockOnHand);
          }
        } catch {
          // Fall back to generic message if product refresh fails.
        }
        setInsufficientStockError(formatInsufficientStockError(latestStock));
      }
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Adjust stock — ${variant.sku}`}
      description={`${variant.productName} · ${formatVariantOptions(variant.options)} · Current on hand: ${displayedStock}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={adjustMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="ec-adjust-stock-form" loading={adjustMutation.isPending}>
            Save adjustment
          </Button>
        </>
      }
    >
      <form id="ec-adjust-stock-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {alertMessage ? <Alert variant="danger" title={alertMessage} /> : null}

          <Input
            label="Delta"
            type="number"
            step={1}
            required
            placeholder="e.g. -1 or 5"
            hint="Use a negative number to deduct or positive number to add."
            value={deltaInput}
            onChange={(e) => {
              setDeltaInput(e.target.value);
              setLocalError(null);
              setInsufficientStockError(null);
            }}
            error={mapped.fieldErrors.delta}
          />

          <Textarea
            label="Reason note"
            required
            rows={3}
            placeholder="Describe why stock is being adjusted"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setLocalError(null);
            }}
            error={mapped.fieldErrors.note}
          />
        </Stack>
      </form>
    </Modal>
  );
}
