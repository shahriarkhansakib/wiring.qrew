"use client";

import React, { useState } from "react";
import {
  useArchiveEcommerceCustomer,
  useEcommerceCustomers,
  useOfficeConfig,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Button,
  ConfirmDialog,
  DataTable,
  Input,
  PageHeader,
  QrewIcon,
  Stack,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import type { EcommerceCustomerDto } from "@/contracts";
import { buildConfiguredFieldColumns, OfficeQueryErrorAlert } from "../office-ui-helpers";
import { EcommercePageSkeleton } from "./ecommerce-ui";
import { CustomerFormModal, RecordDetailsModal } from "./modals/CustomerAndSupplierModals";

const CORE_CUSTOMER_KEYS = new Set(["name", "email", "phone", "address"]);

export function EcommerceCustomersView({ officeId }: { officeId: string }) {
  const { showToast } = useUiFeedback();
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EcommerceCustomerDto | null>(null);
  const [details, setDetails] = useState<EcommerceCustomerDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<EcommerceCustomerDto | null>(null);

  const configQuery = useOfficeConfig(officeId);
  const customersQuery = useEcommerceCustomers(officeId, {
    lifecycleStatus: showArchived ? "archived" : "active",
    ...(search.trim() ? { search: search.trim() } : {}),
    pageSize: 100,
  });
  const archiveMutation = useArchiveEcommerceCustomer(officeId);

  if (customersQuery.isPending) return <EcommercePageSkeleton />;
  const firstError = customersQuery.error ?? configQuery.error;
  if (firstError) {
    return (
      <Stack gap="4">
        <PageHeader title="Customers" />
        <OfficeQueryErrorAlert
          error={firstError}
          title="Could not load customers"
          onRetry={() => {
            void customersQuery.refetch();
            void configQuery.refetch();
          }}
        />
      </Stack>
    );
  }

  const customers = customersQuery.data?.items ?? [];
  const pageFields = configQuery.data?.pages.customers ?? [];

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    const nextArchived = archiveTarget.lifecycleStatus !== "archived";
    try {
      await archiveMutation.mutateAsync({
        customerId: archiveTarget.id,
        body: { archived: nextArchived },
      });
      showToast(
        nextArchived ? `${archiveTarget.name} archived.` : `${archiveTarget.name} restored.`,
        "success"
      );
      setArchiveTarget(null);
    } catch {
      showToast("Could not update customer archive status.", "danger");
    }
  };

  const configuredCols = buildConfiguredFieldColumns<EcommerceCustomerDto>(
    pageFields.filter((f) => !CORE_CUSTOMER_KEYS.has(f.key)),
    (c) => c.fields
  );

  const columns: DataTableColumn<EcommerceCustomerDto>[] = [
    {
      key: "name",
      header: "Customer",
      render: (c) => (
        <Button variant="ghost" size="sm" onClick={() => setDetails(c)}>
          {c.name}
        </Button>
      ),
    },
    { key: "email", header: "Email", render: (c) => c.email || "—" },
    { key: "phone", header: "Phone", render: (c) => c.phone || "—" },
    { key: "address", header: "Address", render: (c) => c.address || "—" },
    ...configuredCols,
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (c) => (
        <Stack direction="horizontal" gap="1" justify="end">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`View ${c.name}`}
            onClick={() => setDetails(c)}
          >
            <QrewIcon name="eye" size={15} />
          </Button>
          {c.lifecycleStatus === "active" ? (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Edit ${c.name}`}
              onClick={() => {
                setEditing(c);
                setFormOpen(true);
              }}
            >
              <QrewIcon name="edit" size={15} />
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            aria-label={c.lifecycleStatus === "archived" ? `Restore ${c.name}` : `Archive ${c.name}`}
            onClick={() => setArchiveTarget(c)}
          >
            <QrewIcon
              name={c.lifecycleStatus === "archived" ? "refresh" : "archive"}
              size={15}
            />
          </Button>
        </Stack>
      ),
    },
  ];

  return (
    <Stack gap="4">
      <PageHeader
        title="Customers"
        actions={
          <Stack direction="horizontal" gap="2">
            <Button
              variant={showArchived ? "primary" : "secondary"}
              onClick={() => setShowArchived((v) => !v)}
            >
              <QrewIcon name="archive" size={15} />
              <span>{showArchived ? "Active customers" : "Archived"}</span>
            </Button>
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <QrewIcon name="plus" size={15} />
              <span>Add customer</span>
            </Button>
          </Stack>
        }
      />

      <Toolbar>
        <Input
          placeholder="Search name, email, or phone"
          aria-label="Search customers"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Toolbar>

      <DataTable
        columns={columns}
        rows={customers}
        rowKey={(c) => c.id}
        emptyTitle={showArchived ? "No archived customers" : "No customers yet"}
        emptyDescription="Add customers to track orders and contact records."
      />

      <CustomerFormModal
        key={editing?.id ?? (formOpen ? "new" : "closed")}
        open={formOpen}
        officeId={officeId}
        customer={editing}
        pageFields={pageFields}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
      />

      <RecordDetailsModal
        open={Boolean(details)}
        title={details?.name ?? "Customer details"}
        items={
          details
            ? [
                { label: "Email", value: details.email || "—" },
                { label: "Phone", value: details.phone || "—" },
                { label: "Address", value: details.address || "—" },
                { label: "Status", value: details.lifecycleStatus },
              ]
            : []
        }
        onClose={() => setDetails(null)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={archiveTarget?.lifecycleStatus === "archived" ? "Restore customer" : "Archive customer"}
        description={
          archiveTarget?.lifecycleStatus === "archived"
            ? `Restore ${archiveTarget?.name} to active customers?`
            : `Archive ${archiveTarget?.name}? Archived customers become read-only while preserving order history.`
        }
        confirmLabel={archiveTarget?.lifecycleStatus === "archived" ? "Restore" : "Archive"}
        variant={archiveTarget?.lifecycleStatus === "archived" ? "default" : "danger"}
        loading={archiveMutation.isPending}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchive()}
      />
    </Stack>
  );
}
