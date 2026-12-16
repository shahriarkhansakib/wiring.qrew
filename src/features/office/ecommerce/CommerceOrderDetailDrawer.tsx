"use client";

import React, { useMemo, useState } from "react";
import {
  useCancelCommerceOrder,
  useCommerceOrder,
  useUpdateCommerceOrderStatus,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  DescriptionList,
  Drawer,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
  Textarea,
} from "@/components/ui";
import type { OrderStatus } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import {
  formatOrderNumber,
  getOrderActionAccess,
  getOrderSourceLabel,
  ORDER_STATUS_BADGE_VARIANT,
  ORDER_STATUS_LABELS,
} from "./commerce-orders-helpers";
import { mapCommerceApiErrors } from "./commerce-products-helpers";
import { formatIsoDateTime } from "./ecommerce-helpers";
import { formatVariantOptions } from "./commerce-stock-helpers";
import { OrderItemThumb } from "./OrderItemThumb";
import styles from "./ecommerce.module.css";

const TIMELINE_STEPS: readonly OrderStatus[] = ["pending", "confirmed", "shipped", "delivered"];

interface CommerceOrderDetailDrawerProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly orderId: string | null;
  readonly onClose: () => void;
}

export function CommerceOrderDetailDrawer({
  open,
  tenantId,
  officeId,
  orderId,
  onClose,
}: CommerceOrderDetailDrawerProps) {
  const { showToast } = useUiFeedback();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  const canUpdatePerm = useCan("office.commerce.order.update", officeScope).allowed;
  const canCancelPerm = useCan("office.commerce.order.cancel", officeScope).allowed;

  const detailQuery = useCommerceOrder(tenantId, officeId, open ? orderId : null);
  const statusMutation = useUpdateCommerceOrderStatus(tenantId, officeId);
  const cancelMutation = useCancelCommerceOrder(tenantId, officeId);

  const [cancelMode, setCancelMode] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const detail = detailQuery.data;
  const access = detail
    ? getOrderActionAccess({
        status: detail.status,
        canUpdatePerm,
        canCancelPerm,
      })
    : null;

  async function handleAdvanceStatus() {
    if (!detail || !access?.nextStatus) return;
    setActionError(null);
    try {
      const updated = await statusMutation.mutateAsync({
        orderId: detail.id,
        body: { status: access.nextStatus },
      });
      showToast(
        `Order ${formatOrderNumber(updated.number)} marked ${ORDER_STATUS_LABELS[updated.status]}.`,
        "success"
      );
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not update order status.", {
        renderedFields: [],
      });
      if (mapped.isUnauthorized) return;
      setActionError(mapped.formError ?? "Could not update order status.");
      void detailQuery.refetch();
    }
  }

  async function handleConfirmCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    const trimmed = cancelReason.trim();
    if (!trimmed) {
      setActionError("Enter a reason for cancelling this order.");
      return;
    }
    setActionError(null);
    try {
      const cancelled = await cancelMutation.mutateAsync({
        orderId: detail.id,
        body: { reason: trimmed },
      });
      showToast(`Order ${formatOrderNumber(cancelled.number)} cancelled and stock returned.`, "success");
      setCancelMode(false);
      setCancelReason("");
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not cancel order.", {
        renderedFields: [],
      });
      if (mapped.isUnauthorized) return;
      setActionError(mapped.formError ?? "Could not cancel order.");
      void detailQuery.refetch();
    }
  }

  const currentStepIndex = detail ? TIMELINE_STEPS.indexOf(detail.status) : -1;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={detail ? `Order ${formatOrderNumber(detail.number)}` : "Order details"}
      description={detail ? `Placed ${formatIsoDateTime(detail.createdAt)}` : undefined}
      side="right"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {detailQuery.isPending ? (
        <Stack gap="3">
          <Skeleton height={40} />
          <Skeleton height={120} />
          <Skeleton height={180} />
        </Stack>
      ) : detailQuery.error ? (
        <OfficeQueryErrorAlert
          error={detailQuery.error}
          title="Could not load order details"
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detail ? (
        <Stack gap="5">
          {actionError ? <Alert variant="danger" title={actionError} /> : null}

          <Stack direction="horizontal" justify="between" align="center" gap="3">
            <Badge variant={ORDER_STATUS_BADGE_VARIANT[detail.status]}>
              {ORDER_STATUS_LABELS[detail.status]}
            </Badge>
            <Stack direction="horizontal" gap="2">
              {access?.canCancel && !cancelMode ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setActionError(null);
                    setCancelMode(true);
                  }}
                >
                  Cancel order
                </Button>
              ) : null}
              {access?.canAdvance && access.nextActionLabel ? (
                <Button
                  size="sm"
                  loading={statusMutation.isPending}
                  onClick={() => void handleAdvanceStatus()}
                >
                  {access.nextActionLabel}
                </Button>
              ) : null}
            </Stack>
          </Stack>

          {cancelMode && access?.canCancel ? (
            <form onSubmit={handleConfirmCancel}>
              <Card>
                <CardContent>
                  <Stack gap="3">
                    <Textarea
                      label="Cancellation reason"
                      required
                      rows={2}
                      placeholder="Customer requested cancellation, out of delivery area, etc."
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                    />
                    <Stack direction="horizontal" justify="end" gap="2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={cancelMutation.isPending}
                        onClick={() => {
                          setCancelMode(false);
                          setCancelReason("");
                          setActionError(null);
                        }}
                      >
                        Keep order
                      </Button>
                      <Button type="submit" variant="danger" size="sm" loading={cancelMutation.isPending}>
                        Confirm cancel
                      </Button>
                    </Stack>
                  </Stack>
                </CardContent>
              </Card>
            </form>
          ) : null}

          <Section title="Status timeline">
            <div className={styles.orderTimeline}>
              {TIMELINE_STEPS.map((step, idx) => {
                const isCurrent = detail.status === step;
                const isDone = detail.status !== "cancelled" && currentStepIndex > idx;
                const stepClass = isCurrent
                  ? `${styles.orderTimelineStep} ${styles.orderTimelineStepActive}`
                  : isDone
                    ? `${styles.orderTimelineStep} ${styles.orderTimelineStepDone}`
                    : styles.orderTimelineStep;
                return (
                  <span key={step} className={stepClass}>
                    {isDone ? <QrewIcon name="check" size={13} /> : null}
                    <span>{ORDER_STATUS_LABELS[step]}</span>
                  </span>
                );
              })}
              {detail.status === "cancelled" ? (
                <Badge variant="danger">Cancelled</Badge>
              ) : null}
            </div>
            {detail.status === "cancelled" && detail.cancelledAt ? (
              <Alert
                variant="danger"
                title={`Cancelled on ${formatIsoDateTime(detail.cancelledAt)}`}
                description={detail.cancelReason ?? undefined}
              />
            ) : null}
          </Section>

          <Section title="Items snapshot">
            <Stack gap="2">
              {detail.items.map((item) => {
                const optionLabel = formatVariantOptions(item.options);
                return (
                  <div key={item.id} className={styles.orderPickerRow}>
                    <Stack direction="horizontal" gap="2" align="center">
                      <OrderItemThumb
                        tenantId={tenantId}
                        officeId={officeId}
                        productName={item.productName}
                      />
                      <Stack gap="1">
                        <strong>{item.productName}</strong>
                        <span className={styles.metaText}>
                          <span className={styles.mono}>{item.sku}</span>
                          {optionLabel !== "—" ? ` · ${optionLabel}` : ""}
                        </span>
                        <span className={styles.metaText}>
                          {item.quantity} × {formatMoney(item.unitPriceMinor, detail.currency)}
                        </span>
                      </Stack>
                    </Stack>
                    <strong>{formatMoney(item.lineTotalMinor, detail.currency)}</strong>
                  </div>
                );
              })}
            </Stack>
          </Section>

          <Section title="Totals">
            <div className={styles.orderPanel}>
              <Stack gap="2">
                <div className={styles.orderSummaryRow}>
                  <span>Subtotal</span>
                  <span>{formatMoney(detail.subtotalMinor, detail.currency)}</span>
                </div>
                <div className={styles.orderSummaryRow}>
                  <span>Discount</span>
                  <span>−{formatMoney(detail.discountMinor, detail.currency)}</span>
                </div>
                <div className={styles.orderSummaryRow}>
                  <span>Delivery fee</span>
                  <span>{formatMoney(detail.deliveryFeeMinor, detail.currency)}</span>
                </div>
                <div className={styles.orderSummaryTotal}>
                  <span>Total</span>
                  <span>{formatMoney(detail.totalMinor, detail.currency)}</span>
                </div>
              </Stack>
            </div>
          </Section>

          <Section title="Customer & shipping">
            <DescriptionList
              items={[
                { label: "Source", value: getOrderSourceLabel(detail) },
                { label: "Customer", value: detail.customerName },
                { label: "Phone", value: detail.customerPhone ?? "—" },
                { label: "Shipping address", value: detail.shippingAddress ?? "—" },
                { label: "Note", value: detail.note ?? "—" },
                { label: "Last updated", value: formatIsoDateTime(detail.updatedAt) },
              ]}
            />
          </Section>
        </Stack>
      ) : null}
    </Drawer>
  );
}
