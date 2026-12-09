"use client";

import React, { useState } from "react";
import { useAdjustEcommerceStock } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  DataTable,
  Grid,
  Input,
  Modal,
  Select,
  Stack,
  Textarea,
  type DataTableColumn,
} from "@/components/ui";
import type {
  CurrencyCode,
  EcommerceProductDto,
  EcommerceSupplierDto,
  StockMovementDto,
} from "@/contracts";
import { formatMoney, parseMajorInput } from "@/lib/money";
import { extractApiErrors } from "../../office-ui-helpers";
import {
  formatIsoDateTime,
  getAvailableUnits,
  STOCK_ADD_REASONS,
  STOCK_REDUCE_REASONS,
} from "../ecommerce-helpers";

export function StockFormModal({
  open,
  officeId,
  currency,
  action,
  products,
  suppliers,
  initialProductId,
  onClose,
}: {
  open: boolean;
  officeId: string;
  currency: CurrencyCode;
  action: "add" | "reduce";
  products: readonly EcommerceProductDto[];
  suppliers: readonly EcommerceSupplierDto[];
  initialProductId: string;
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const adjustMutation = useAdjustEcommerceStock(officeId);
  const reasons = action === "add" ? STOCK_ADD_REASONS : STOCK_REDUCE_REASONS;

  const [productId, setProductId] = useState(initialProductId || products[0]?.id || "");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState<string>(reasons[0]);
  const [supplierId, setSupplierId] = useState("");
  const [purchaseCostInput, setPurchaseCostInput] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedProduct = products.find((p) => p.id === productId);
  const { fieldErrors, formError } = extractApiErrors(adjustMutation.error);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const qty = Number.parseInt(quantity, 10);
    if (!productId || !Number.isInteger(qty) || qty <= 0) {
      setLocalError("Enter a positive whole-number quantity.");
      return;
    }
    let purchaseCostMinor: number | null = null;
    if (action === "add" && purchaseCostInput.trim()) {
      const parsedCost = parseMajorInput(purchaseCostInput, currency);
      if (!parsedCost.ok || parsedCost.minor < 0) {
        setLocalError(
          parsedCost.ok ? `Enter a valid purchase cost in ${currency}.` : parsedCost.message
        );
        return;
      }
      purchaseCostMinor = parsedCost.minor;
    }

    try {
      await adjustMutation.mutateAsync({
        productId,
        body: {
          action,
          quantity: qty,
          reason,
          ...(supplierId ? { supplierId } : {}),
          ...(purchaseCostMinor !== null ? { purchaseCostMinor } : {}),
          ...(referenceNumber.trim() ? { referenceNumber: referenceNumber.trim() } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      });
      showToast(
        `${qty} unit(s) ${action === "add" ? "added to" : "reduced from"} ${selectedProduct?.name ?? "product"}.`,
        "success"
      );
      onClose();
    } catch {
      // surfaced via extractApiErrors
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={action === "add" ? "Add stock" : "Reduce stock"}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={adjustMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="ec-stock-form" loading={adjustMutation.isPending}>
            {action === "add" ? "Add stock" : "Reduce stock"}
          </Button>
        </>
      }
    >
      <form id="ec-stock-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {localError || formError ? (
            <Alert variant="danger" title={localError ?? formError ?? "Unable to adjust stock"} />
          ) : null}

          <Select
            label="Product"
            required
            value={productId}
            options={products.map((p) => ({
              value: p.id,
              label: `${p.name} (${getAvailableUnits(p)} available)`,
            }))}
            onChange={(e) => setProductId(e.target.value)}
          />

          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Input
              label="Quantity"
              type="number"
              min={1}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              error={fieldErrors.quantity}
            />
            <Select
              label="Reason"
              required
              value={reason}
              options={reasons.map((r) => ({ value: r, label: r }))}
              onChange={(e) => setReason(e.target.value)}
              error={fieldErrors.reason}
            />
          </Grid>

          {action === "add" ? (
            <Grid columns={{ base: 1, sm: 2 }} gap="3">
              <Select
                label="Supplier"
                required={reason === "New Purchase"}
                value={supplierId}
                options={[
                  { value: "", label: "Select supplier" },
                  ...suppliers
                    .filter((s) => s.lifecycleStatus === "active")
                    .map((s) => ({ value: s.id, label: s.name })),
                ]}
                onChange={(e) => setSupplierId(e.target.value)}
                error={fieldErrors.supplierId}
              />
              <Input
                label={`Purchase cost (${currency})`}
                inputMode="decimal"
                value={purchaseCostInput}
                onChange={(e) => setPurchaseCostInput(e.target.value)}
                error={fieldErrors.purchaseCostMinor}
              />
            </Grid>
          ) : null}

          <Input
            label="Reference number"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
          />
          <Textarea
            label="Notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Stack>
      </form>
    </Modal>
  );
}

export function StockHistoryModal({
  open,
  product,
  movements,
  onClose,
}: {
  open: boolean;
  product: EcommerceProductDto | null;
  movements: readonly StockMovementDto[];
  onClose: () => void;
}) {
  if (!product) return null;
  const filtered = movements.filter((m) => m.productId === product.id);
  const columns: DataTableColumn<StockMovementDto>[] = [
    { key: "date", header: "Date", render: (m) => formatIsoDateTime(m.createdAt) },
    { key: "type", header: "Type", render: (m) => m.transactionType },
    { key: "reason", header: "Reason", render: (m) => m.reason },
    {
      key: "change",
      header: "Change",
      align: "right",
      render: (m) => `${m.change > 0 ? "+" : ""}${m.change}`,
    },
    {
      key: "cost",
      header: "Cost",
      align: "right",
      render: (m) =>
        m.purchaseCostMinor !== null ? formatMoney(m.purchaseCostMinor, m.currency) : "—",
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Stock history — ${product.name}`}
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <DataTable
        columns={columns}
        rows={filtered}
        rowKey={(m) => m.id}
        emptyTitle="No stock movements"
        emptyDescription="Stock additions, deductions, and order fulfillments will appear here."
      />
    </Modal>
  );
}
