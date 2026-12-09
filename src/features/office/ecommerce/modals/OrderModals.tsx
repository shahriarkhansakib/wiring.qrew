"use client";

import React, { useState } from "react";
import {
  useCreateEcommerceOrder,
  useUpdateEcommerceOrderFields,
  useUpdateEcommerceOrderStatus,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  DescriptionList,
  Grid,
  Input,
  Modal,
  Select,
  Stack,
} from "@/components/ui";
import type {
  EcommerceOrderDto,
  EcommerceOrderStatus,
  EcommerceProductDto,
  OfficeConfiguredFields,
  OfficePageFieldConfigDto,
} from "@/contracts";
import { formatMoney } from "@/lib/money";
import { ConfiguredFieldsInputs, extractApiErrors } from "../../office-ui-helpers";
import { formatIsoDate, getAvailableUnits, ORDER_STATUS_OPTIONS } from "../ecommerce-helpers";
import { OrderStatusBadge } from "../ecommerce-ui";

const CORE_ORDER_KEYS = new Set([
  "customer",
  "email",
  "phone",
  "address",
  "shippingMethod",
  "paymentStatus",
  "status",
]);

export function OrderDetailsModal({
  open,
  officeId,
  order,
  pageFields,
  onClose,
}: {
  open: boolean;
  officeId: string;
  order: EcommerceOrderDto | null;
  pageFields: readonly OfficePageFieldConfigDto[];
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const statusMutation = useUpdateEcommerceOrderStatus(officeId);
  const fieldsMutation = useUpdateEcommerceOrderFields(officeId);
  const [status, setStatus] = useState<EcommerceOrderStatus>(order?.status ?? "Pending");
  const [fields, setFields] = useState<OfficeConfiguredFields>(order?.fields ?? {});

  if (!order) return null;

  const { fieldErrors, formError } = extractApiErrors(
    statusMutation.error ?? fieldsMutation.error
  );

  const handleSaveStatus = async () => {
    try {
      await statusMutation.mutateAsync({ orderId: order.id, body: { status } });
      showToast(`${order.orderCode} status updated to ${status}.`, "success");
    } catch {
      // surfaced via formError
    }
  };

  const handleSaveFields = async () => {
    try {
      await fieldsMutation.mutateAsync({ orderId: order.id, body: { fields } });
      showToast(`${order.orderCode} fields saved.`, "success");
    } catch {
      // surfaced via formError
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Order ${order.orderCode}`}
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <Stack gap="4">
        {formError ? <Alert variant="danger" title={formError} /> : null}

        <Stack direction="horizontal" justify="between" align="center" gap="3">
          <OrderStatusBadge status={order.status} />
          <Stack direction="horizontal" align="end" gap="2">
            <Select
              label="Order status"
              value={status}
              options={ORDER_STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
              onChange={(e) => setStatus(e.target.value as EcommerceOrderStatus)}
            />
            <Button
              size="sm"
              loading={statusMutation.isPending}
              disabled={status === order.status}
              onClick={() => void handleSaveStatus()}
            >
              Update status
            </Button>
          </Stack>
        </Stack>

        <DescriptionList
          items={[
            { label: "Customer", value: order.customerName },
            { label: "Email", value: order.email || "—" },
            { label: "Phone", value: order.phone || "—" },
            { label: "Address", value: order.address || "—" },
            { label: "Placed", value: formatIsoDate(order.createdAt) },
            { label: "Total", value: formatMoney(order.totalMinor, order.currency) },
            { label: "Payment", value: `${order.paymentStatus} (${order.paymentReference})` },
            { label: "Shipping", value: `${order.shippingMethod} · ${order.shippingReference}` },
            {
              label: "Items",
              value: order.items
                .map(
                  (i) =>
                    `${i.productName} × ${i.quantity} (${formatMoney(i.unitPriceMinor * i.quantity, order.currency)})`
                )
                .join(", "),
            },
          ]}
        />

        <ConfiguredFieldsInputs
          fieldConfigs={pageFields.filter((f) => !CORE_ORDER_KEYS.has(f.key))}
          values={fields}
          onChange={(key, value) => setFields((prev) => ({ ...prev, [key]: value }))}
          fieldErrors={fieldErrors}
        />

        {pageFields.some((f) => !f.isSystem && !CORE_ORDER_KEYS.has(f.key) && f.showInForm) ? (
          <Stack direction="horizontal" justify="end">
            <Button
              size="sm"
              loading={fieldsMutation.isPending}
              onClick={() => void handleSaveFields()}
            >
              Save custom fields
            </Button>
          </Stack>
        ) : null}
      </Stack>
    </Modal>
  );
}

export function CreateOrderModal({
  open,
  officeId,
  products,
  pageFields,
  onClose,
}: {
  open: boolean;
  officeId: string;
  products: readonly EcommerceProductDto[];
  pageFields: readonly OfficePageFieldConfigDto[];
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const createMutation = useCreateEcommerceOrder(officeId);
  const activeProducts = products.filter((p) => p.lifecycleStatus === "active");

  const [customerName, setCustomerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [productId, setProductId] = useState(activeProducts[0]?.id ?? "");
  const [quantity, setQuantity] = useState("1");
  const [status, setStatus] = useState<EcommerceOrderStatus>("Pending");
  const [shippingMethod, setShippingMethod] = useState("Standard courier");
  const [fields, setFields] = useState<OfficeConfiguredFields>({});

  const { fieldErrors, formError } = extractApiErrors(createMutation.error);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Number.parseInt(quantity, 10) || 1);
    try {
      const created = await createMutation.mutateAsync({
        customerName: customerName.trim(),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(address.trim() ? { address: address.trim() } : {}),
        productId,
        quantity: qty,
        status,
        shippingMethod,
        ...(Object.keys(fields).length > 0 ? { fields } : {}),
      });
      showToast(`Order ${created.orderCode} created.`, "success");
      onClose();
    } catch {
      // surfaced via extractApiErrors
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create order"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={createMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="ec-create-order-form" loading={createMutation.isPending}>
            Create order
          </Button>
        </>
      }
    >
      <form id="ec-create-order-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {formError ? <Alert variant="danger" title={formError} /> : null}
          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Input
              label="Customer name"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              error={fieldErrors.customerName}
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />
            <Input
              label="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Shipping address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <Select
              label="Product"
              required
              value={productId}
              options={activeProducts.map((p) => ({
                value: p.id,
                label: `${p.name} (${formatMoney(p.priceMinor, p.currency)} · ${getAvailableUnits(p)} avail)`,
              }))}
              onChange={(e) => setProductId(e.target.value)}
              error={fieldErrors.productId}
            />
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
              label="Initial status"
              value={status}
              options={ORDER_STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
              onChange={(e) => setStatus(e.target.value as EcommerceOrderStatus)}
            />
            <Input
              label="Shipping method"
              value={shippingMethod}
              onChange={(e) => setShippingMethod(e.target.value)}
            />
          </Grid>

          <ConfiguredFieldsInputs
            fieldConfigs={pageFields.filter((f) => !CORE_ORDER_KEYS.has(f.key))}
            values={fields}
            onChange={(key, value) => setFields((prev) => ({ ...prev, [key]: value }))}
            fieldErrors={fieldErrors}
          />
        </Stack>
      </form>
    </Modal>
  );
}
