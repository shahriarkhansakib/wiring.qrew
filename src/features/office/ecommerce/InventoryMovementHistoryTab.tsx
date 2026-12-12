"use client";

import React, { useState } from "react";
import { useCommerceStockMovements } from "@/api";
import {
  Badge,
  Button,
  DataTable,
  Select,
  Skeleton,
  Stack,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import type { StockMovementDto, StockMovementReason } from "@/contracts";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import { formatMovementReason, formatStockDelta } from "./commerce-stock-helpers";
import { formatIsoDateTime } from "./ecommerce-helpers";
import styles from "./ecommerce.module.css";

const PAGE_SIZE = 20;

interface InventoryMovementHistoryTabProps {
  readonly tenantId: string;
  readonly officeId: string;
}

export function InventoryMovementHistoryTab({
  tenantId,
  officeId,
}: InventoryMovementHistoryTabProps) {
  const [reason, setReason] = useState<"" | StockMovementReason>("");
  const [page, setPage] = useState(1);

  const movementsQuery = useCommerceStockMovements(tenantId, officeId, {
    page,
    pageSize: PAGE_SIZE,
    ...(reason ? { reason } : {}),
  });

  if (movementsQuery.isPending) {
    return (
      <Stack gap="2">
        <Skeleton height="2.5rem" />
        <Skeleton height="2.5rem" />
        <Skeleton height="2.5rem" />
      </Stack>
    );
  }

  if (movementsQuery.error) {
    return (
      <OfficeQueryErrorAlert
        error={movementsQuery.error}
        title="Could not load movement history"
        onRetry={() => void movementsQuery.refetch()}
      />
    );
  }

  const movements = movementsQuery.data?.items ?? [];
  const meta = movementsQuery.data?.meta ?? {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: movements.length,
    totalPages: 1,
  };

  const columns: DataTableColumn<StockMovementDto>[] = [
    { key: "date", header: "Date", render: (m) => formatIsoDateTime(m.createdAt) },
    { key: "sku", header: "SKU", render: (m) => <span className={styles.mono}>{m.sku}</span> },
    {
      key: "reason",
      header: "Reason",
      render: (m) => <Badge variant="neutral">{formatMovementReason(m.reason)}</Badge>,
    },
    {
      key: "delta",
      header: "Delta",
      align: "right",
      render: (m) => formatStockDelta(m.delta),
    },
    {
      key: "after",
      header: "Stock after",
      align: "right",
      render: (m) => String(m.stockAfter),
    },
    { key: "note", header: "Note", render: (m) => m.note ?? "—" },
  ];

  return (
    <>
      <Toolbar>
        <Select
          aria-label="Filter movements by reason"
          value={reason}
          options={[
            { value: "", label: "All reasons" },
            { value: "opening", label: "Opening" },
            { value: "receive", label: "Receive" },
            { value: "adjust", label: "Adjust" },
            { value: "order", label: "Order" },
            { value: "order_cancel", label: "Order cancel" },
          ]}
          onChange={(e) => {
            setReason(e.target.value as "" | StockMovementReason);
            setPage(1);
          }}
        />
      </Toolbar>

      <DataTable
        columns={columns}
        rows={movements}
        rowKey={(m) => m.id}
        emptyTitle="No stock movements"
        emptyDescription="Opening stock, receipts, adjustments, and order movements will appear here."
      />

      {meta.totalPages > 1 ? (
        <Stack direction="horizontal" justify="between" align="center">
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.totalItems} movements)
          </span>
          <Stack direction="horizontal" gap="2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
            >
              Next
            </Button>
          </Stack>
        </Stack>
      ) : null}
    </>
  );
}
