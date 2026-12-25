"use client";

import React, { useState } from "react";
import { useCommerceStockMovements } from "@/api";
import {
  Badge,
  Button,
  DataTable,
  Drawer,
  Select,
  Skeleton,
  Stack,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import type { StockMovementDto, StockMovementReason } from "@/contracts";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import {
  formatMovementReason,
  formatStockDelta,
  formatVariantOptions,
  type InventoryVariantRow,
} from "./commerce-stock-helpers";
import { formatIsoDateTime } from "./ecommerce-helpers";

const PAGE_SIZE = 10;

interface VariantMovementsDrawerProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly variant: InventoryVariantRow | null;
  readonly onClose: () => void;
}

export function VariantMovementsDrawer({
  open,
  tenantId,
  officeId,
  variant,
  onClose,
}: VariantMovementsDrawerProps) {
  const [reason, setReason] = useState<"" | StockMovementReason>("");
  const [page, setPage] = useState(1);

  const movementsQuery = useCommerceStockMovements(
    tenantId,
    officeId,
    {
      page,
      pageSize: PAGE_SIZE,
      ...(variant ? { variantId: variant.id } : {}),
      ...(reason ? { reason } : {}),
    },
    { enabled: open && Boolean(variant) }
  );

  const movements = movementsQuery.data?.items ?? [];
  const meta = movementsQuery.data?.meta ?? {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: movements.length,
    totalPages: 1,
  };

  const columns: DataTableColumn<StockMovementDto>[] = [
    { key: "date", header: "Date", render: (m) => formatIsoDateTime(m.createdAt) },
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
      header: "After",
      align: "right",
      render: (m) => String(m.stockAfter),
    },
    {
      key: "note",
      header: "Note",
      render: (m) => m.note ?? "—",
    },
  ];

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={variant ? `Stock movements — ${variant.sku}` : "Stock movements"}
      description={
        variant
          ? `${variant.productName} · ${formatVariantOptions(variant.options)} · On hand: ${variant.stockOnHand}`
          : undefined
      }
      side="right"
      size="lg"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <Stack gap="4">
        <Toolbar>
          <Select
            aria-label="Filter variant movements by reason"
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

        {movementsQuery.isPending ? (
          <Stack gap="2">
            <Skeleton height="2.5rem" />
            <Skeleton height="2.5rem" />
            <Skeleton height="2.5rem" />
          </Stack>
        ) : movementsQuery.error ? (
          <OfficeQueryErrorAlert
            error={movementsQuery.error}
            title="Could not load movements"
            onRetry={() => void movementsQuery.refetch()}
          />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={movements}
              rowKey={(m) => m.id}
              emptyTitle="No movements recorded"
              emptyDescription="Opening stock, receipts, adjustments, and orders will appear here."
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
        )}
      </Stack>
    </Drawer>
  );
}
