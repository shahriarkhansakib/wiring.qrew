"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  useCommerceCustomers,
  useCommerceProductDetails,
  useCommerceProducts,
  useCreateCommerceOrder,
} from "@/api";
import { Can } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  Grid,
  Input,
  Modal,
  Select,
  Stack,
  Textarea,
} from "@/components/ui";
import type { OrderDetailDto } from "@/contracts";
import { formatMoney, formatMoneyOrNeutral, parseMajorInput } from "@/lib/money";
import { uuidV7 } from "@/lib/uuid-v7";
import {
  computeOrderEstimate,
  extractInsufficientStockMessages,
  formatOrderNumber,
  mergeOrderDraftLines,
  type OrderDraftLine,
} from "../commerce-orders-helpers";
import { mapCommerceApiErrors } from "../commerce-products-helpers";
import { formatVariantOptions } from "../commerce-stock-helpers";
import { InlineOrderCustomerForm } from "./InlineOrderCustomerForm";
import { OrderItemsPickerSection, type AvailableOrderVariant } from "./OrderItemsPickerSection";
import styles from "../ecommerce.module.css";

interface CreateCommerceOrderModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly currency: string | null;
  readonly onClose: () => void;
  readonly onCreated: (order: OrderDetailDto) => void;
}

export function CreateCommerceOrderModal({
  open,
  tenantId,
  officeId,
  currency,
  onClose,
  onCreated,
}: CreateCommerceOrderModalProps) {
  const { showToast } = useUiFeedback();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  // One Idempotency-Key per form opening; reused across retries of the same submit.
  const [idempotencyKey] = useState(() => uuidV7());
  const submittingRef = useRef(false);

  const customersQuery = useCommerceCustomers(
    open ? tenantId : "",
    open ? officeId : "",
    { status: "active", pageSize: 100 }
  );
  const productsQuery = useCommerceProducts(tenantId, officeId, {
    status: "active",
    pageSize: 100,
  });
  const productIds = useMemo(
    () => (open ? (productsQuery.data?.items ?? []).map((p) => p.id) : []),
    [open, productsQuery.data?.items]
  );
  const productDetailMap = useCommerceProductDetails(tenantId, officeId, productIds);

  const createOrderMutation = useCreateCommerceOrder(tenantId, officeId);

  const [customerId, setCustomerId] = useState("");
  const [inlineCustomerOpen, setInlineCustomerOpen] = useState(false);

  const [variantSearch, setVariantSearch] = useState("");
  const [lines, setLines] = useState<OrderDraftLine[]>([]);
  const [discountInput, setDiscountInput] = useState("0");
  /** Blank means the office default, which Qrew adds when the order is created. */
  const [deliveryFeeInput, setDeliveryFeeInput] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const customers = useMemo(() => customersQuery.data?.items ?? [], [customersQuery.data?.items]);
  const selectedCustomerId = customerId || customers[0]?.id || "";

  const availableVariants = useMemo(() => {
    const q = variantSearch.trim().toLowerCase();
    const list: AvailableOrderVariant[] = [];

    for (const product of productsQuery.data?.items ?? []) {
      const detail = productDetailMap.get(product.id);
      if (!detail) continue;
      for (const variant of detail.variants) {
        if (variant.status !== "active") continue;
        if (q) {
          const optText = formatVariantOptions(variant.options).toLowerCase();
          const matches =
            product.name.toLowerCase().includes(q) ||
            variant.sku.toLowerCase().includes(q) ||
            optText.includes(q);
          if (!matches) continue;
        }
        list.push({
          variantId: variant.id,
          productName: product.name,
          sku: variant.sku,
          options: variant.options,
          priceMinor: variant.priceMinor,
          stockOnHand: variant.stockOnHand,
        });
      }
    }
    return list;
  }, [productsQuery.data?.items, productDetailMap, variantSearch]);

  const parsedDiscount = parseMajorInput(discountInput || "0", currency ?? "");
  const parsedDeliveryFee = parseMajorInput(deliveryFeeInput || "0", currency ?? "");
  const discountMinor = parsedDiscount.ok ? parsedDiscount.minor : 0;
  const usesDefaultDeliveryFee = deliveryFeeInput.trim() === "";
  const deliveryFeeMinor = parsedDeliveryFee.ok ? parsedDeliveryFee.minor : 0;

  const estimate = useMemo(
    () => computeOrderEstimate({ lines, discountMinor, deliveryFeeMinor }),
    [lines, discountMinor, deliveryFeeMinor]
  );

  const stockErrorInfo = extractInsufficientStockMessages(createOrderMutation.error);
  const mappedOrderErrors = mapCommerceApiErrors(
    createOrderMutation.error,
    "Could not create order.",
    {
      renderedFields: [
        "customerId",
        "discountMinor",
        "deliveryFeeMinor",
        "shippingAddress",
        "note",
        "items.*.quantity",
      ],
    }
  );

  function handleAddVariant(variant: (typeof availableVariants)[number]) {
    setLocalError(null);
    setLines((prev) =>
      mergeOrderDraftLines([
        ...prev,
        {
          variantId: variant.variantId,
          productName: variant.productName,
          sku: variant.sku,
          options: variant.options,
          unitPriceMinor: variant.priceMinor,
          stockOnHand: variant.stockOnHand,
          quantity: 1,
        },
      ])
    );
  }

  function handleLineQuantityChange(variantId: string, rawQty: string) {
    const qty = Math.max(1, Number.parseInt(rawQty, 10) || 1);
    setLines((prev) =>
      prev.map((line) => (line.variantId === variantId ? { ...line, quantity: qty } : line))
    );
  }

  function handleRemoveLine(variantId: string) {
    setLines((prev) => prev.filter((line) => line.variantId !== variantId));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (createOrderMutation.isPending || submittingRef.current) return;
    if (!selectedCustomerId) {
      setLocalError("Select or create a customer.");
      return;
    }
    if (lines.length === 0) {
      setLocalError("Add at least one variant to the order.");
      return;
    }
    if (!parsedDiscount.ok) {
      setLocalError(parsedDiscount.message);
      return;
    }
    if (!parsedDeliveryFee.ok) {
      setLocalError(parsedDeliveryFee.message);
      return;
    }
    if (estimate.discountExceedsSubtotal) {
      setLocalError("Discount cannot exceed the subtotal.");
      return;
    }

    setLocalError(null);
    submittingRef.current = true;
    try {
      const created = await createOrderMutation.mutateAsync({
        idempotencyKey,
        body: {
          customerId: selectedCustomerId,
          items: lines.map((line) => ({
            variantId: line.variantId,
            quantity: line.quantity,
          })),
          shippingAddress: shippingAddress.trim() || null,
          note: note.trim() || null,
          discountMinor: parsedDiscount.minor,
          ...(usesDefaultDeliveryFee ? {} : { deliveryFeeMinor: parsedDeliveryFee.minor }),
        },
      });
      showToast(
        `Order ${formatOrderNumber(created.number)} created (${formatMoney(created.totalMinor, created.currency)}).`,
        "success"
      );
      onCreated(created);
    } catch {
      // surfaced via stockErrorInfo / mappedOrderErrors
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create order"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={createOrderMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="commerce-create-order-form"
            loading={createOrderMutation.isPending}
            disabled={createOrderMutation.isPending}
          >
            Create order
          </Button>
        </>
      }
    >
      <form id="commerce-create-order-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {localError ? <Alert variant="danger" title={localError} /> : null}

          {!mappedOrderErrors.isUnauthorized && stockErrorInfo.isInsufficientStock ? (
            <Alert
              variant="danger"
              title="Insufficient stock for one or more items"
              description={stockErrorInfo.messages.join(" · ")}
            />
          ) : !mappedOrderErrors.isUnauthorized && mappedOrderErrors.formError ? (
            <Alert variant="danger" title={mappedOrderErrors.formError} />
          ) : null}

          <Stack gap="2">
            <Stack direction="horizontal" align="end" gap="2">
              <Select
                label="Customer"
                required
                value={selectedCustomerId}
                options={
                  customers.length > 0
                    ? customers.map((c) => ({
                        value: c.id,
                        label: c.phone ? `${c.name} (${c.phone})` : c.name,
                      }))
                    : [{ value: "", label: "No active customers" }]
                }
                onChange={(e) => setCustomerId(e.target.value)}
                error={mappedOrderErrors.fieldErrors.customerId}
              />
              <Can permission="office.client.create" scope={officeScope}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setInlineCustomerOpen((prev) => !prev)}
                >
                  {inlineCustomerOpen ? "Close" : "New customer"}
                </Button>
              </Can>
            </Stack>

            {inlineCustomerOpen ? (
              <InlineOrderCustomerForm
                tenantId={tenantId}
                officeId={officeId}
                onCreated={(createdId) => {
                  setCustomerId(createdId);
                  setInlineCustomerOpen(false);
                }}
              />
            ) : null}
          </Stack>

          <OrderItemsPickerSection
            currency={currency}
            variantSearch={variantSearch}
            onVariantSearchChange={setVariantSearch}
            availableVariants={availableVariants}
            lines={lines}
            lineStockErrors={stockErrorInfo.lineErrors}
            fieldErrors={mappedOrderErrors.fieldErrors}
            onAddVariant={handleAddVariant}
            onLineQuantityChange={handleLineQuantityChange}
            onRemoveLine={handleRemoveLine}
          />

          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Input
              label={currency ? `Discount (${currency})` : "Discount"}
              value={discountInput}
              onChange={(e) => setDiscountInput(e.target.value)}
              error={
                !parsedDiscount.ok
                  ? parsedDiscount.message
                  : mappedOrderErrors.fieldErrors.discountMinor
              }
            />
            <Input
              label={currency ? `Delivery fee (${currency})` : "Delivery fee"}
              placeholder="Uses the default"
              value={deliveryFeeInput}
              onChange={(e) => setDeliveryFeeInput(e.target.value)}
              error={
                !parsedDeliveryFee.ok
                  ? parsedDeliveryFee.message
                  : mappedOrderErrors.fieldErrors.deliveryFeeMinor
              }
            />
          </Grid>

          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Textarea
              label="Shipping address"
              rows={2}
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              error={mappedOrderErrors.fieldErrors.shippingAddress}
            />
            <Textarea
              label="Order note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              error={mappedOrderErrors.fieldErrors.note}
            />
          </Grid>

          <div className={styles.orderPanel}>
            <Stack gap="2">
              <span className={styles.metaText}>
                Client estimate — final totals are computed by the server
              </span>
              <div className={styles.orderSummaryRow}>
                <span>Estimated subtotal</span>
                <span>{formatMoneyOrNeutral(estimate.subtotalMinor, currency)}</span>
              </div>
              <div className={styles.orderSummaryRow}>
                <span>Discount</span>
                <span>−{formatMoneyOrNeutral(discountMinor, currency)}</span>
              </div>
              <div className={styles.orderSummaryRow}>
                <span>Delivery fee</span>
                <span>
                  {usesDefaultDeliveryFee
                    ? "Default, added on save"
                    : formatMoneyOrNeutral(deliveryFeeMinor, currency)}
                </span>
              </div>
              <div className={styles.orderSummaryTotal}>
                <span>{usesDefaultDeliveryFee ? "Estimated total before delivery" : "Estimated total"}</span>
                <span>{formatMoneyOrNeutral(estimate.totalMinor, currency)}</span>
              </div>
            </Stack>
          </div>
        </Stack>
      </form>
    </Modal>
  );
}
