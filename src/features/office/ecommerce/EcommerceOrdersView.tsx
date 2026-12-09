"use client";

import React, { useState } from "react";
import {
  useEcommerceOrders,
  useEcommerceProducts,
  useOfficeConfig,
  useUpdateEcommerceOrderStatus,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Button,
  DataTable,
  Input,
  PageHeader,
  QrewIcon,
  Select,
  Stack,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import type { EcommerceOrderDto, EcommerceOrderStatus } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { buildConfiguredFieldColumns, OfficeQueryErrorAlert } from "../office-ui-helpers";
import { formatIsoDate, ORDER_STATUS_OPTIONS } from "./ecommerce-helpers";
import { EcommercePageSkeleton, OrderStatusBadge } from "./ecommerce-ui";
import { CreateOrderModal, OrderDetailsModal } from "./modals/OrderModals";
import styles from "./ecommerce.module.css";

const CORE_ORDER_KEYS = new Set([
  "customer",
  "email",
  "phone",
  "address",
  "shippingMethod",
  "paymentStatus",
  "status",
]);

export function EcommerceOrdersView({ officeId }: { officeId: string }) {
  const { showToast } = useUiFeedback();
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [detailsOrder, setDetailsOrder] = useState<EcommerceOrderDto | null>(null);

  const configQuery = useOfficeConfig(officeId);
  const ordersQuery = useEcommerceOrders(officeId, {
    ...(statusFilter ? { status: statusFilter as EcommerceOrderStatus } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    pageSize: 100,
  });
  const productsQuery = useEcommerceProducts(officeId, { lifecycleStatus: "active", pageSize: 100 });
  const statusMutation = useUpdateEcommerceOrderStatus(officeId);

  if (ordersQuery.isPending) return <EcommercePageSkeleton />;
  const firstError = ordersQuery.error ?? configQuery.error;
  if (firstError) {
    return (
      <Stack gap="4">
        <PageHeader title="Orders" />
        <OfficeQueryErrorAlert
          error={firstError}
          title="Could not load orders"
          onRetry={() => {
            void ordersQuery.refetch();
            void configQuery.refetch();
          }}
        />
      </Stack>
    );
  }

  const orders = ordersQuery.data?.items ?? [];
  const products = productsQuery.data?.items ?? [];
  const pageFields = configQuery.data?.pages.orders ?? [];

  const handleStatusChange = async (order: EcommerceOrderDto, nextStatus: EcommerceOrderStatus) => {
    try {
      await statusMutation.mutateAsync({ orderId: order.id, body: { status: nextStatus } });
      showToast(`${order.orderCode} updated to ${nextStatus}.`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update order status.", "danger");
    }
  };

  const configuredCols = buildConfiguredFieldColumns<EcommerceOrderDto>(
    pageFields.filter((f) => !CORE_ORDER_KEYS.has(f.key)),
    (o) => o.fields
  );

  const columns: DataTableColumn<EcommerceOrderDto>[] = [
    {
      key: "orderCode",
      header: "Order",
      render: (o) => (
        <Button variant="ghost" size="sm" onClick={() => setDetailsOrder(o)}>
          <span className={styles.mono}>{o.orderCode}</span>
        </Button>
      ),
    },
    { key: "customer", header: "Customer", render: (o) => o.customerName },
    { key: "date", header: "Date", render: (o) => formatIsoDate(o.createdAt) },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (o) => formatMoney(o.totalMinor, o.currency),
    },
    { key: "status", header: "Status", render: (o) => <OrderStatusBadge status={o.status} /> },
    ...configuredCols,
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (o) => (
        <Stack direction="horizontal" gap="2" justify="end" align="center">
          <Select
            aria-label={`Change status for ${o.orderCode}`}
            size="sm"
            value={o.status}
            options={ORDER_STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
            onChange={(e) => void handleStatusChange(o, e.target.value as EcommerceOrderStatus)}
          />
          <Button
            variant="ghost"
            size="sm"
            aria-label={`View ${o.orderCode}`}
            onClick={() => setDetailsOrder(o)}
          >
            <QrewIcon name="eye" size={15} />
          </Button>
        </Stack>
      ),
    },
  ];

  return (
    <Stack gap="4">
      <PageHeader
        title="Orders"
        actions={
          <Button disabled={!products.length} onClick={() => setCreateOpen(true)}>
            <QrewIcon name="plus" size={15} />
            <span>Create order</span>
          </Button>
        }
      />

      <Toolbar>
        <Input
          placeholder="Search order code, customer, or email"
          aria-label="Search orders"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          aria-label="Filter by order status"
          value={statusFilter}
          options={[
            { value: "", label: "All statuses" },
            ...ORDER_STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
          ]}
          onChange={(e) => setStatusFilter(e.target.value)}
        />
      </Toolbar>

      <DataTable
        columns={columns}
        rows={orders}
        rowKey={(o) => o.id}
        emptyTitle="No orders found"
        emptyDescription="Create an order or adjust your filters."
      />

      <CreateOrderModal
        key={createOpen ? "open" : "closed"}
        open={createOpen}
        officeId={officeId}
        products={products}
        pageFields={pageFields}
        onClose={() => setCreateOpen(false)}
      />

      <OrderDetailsModal
        key={detailsOrder?.id ?? "none"}
        open={Boolean(detailsOrder)}
        officeId={officeId}
        order={detailsOrder}
        pageFields={pageFields}
        onClose={() => setDetailsOrder(null)}
      />
    </Stack>
  );
}
