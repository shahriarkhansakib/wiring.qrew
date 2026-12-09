"use client";

import React, { useState } from "react";
import {
  useArchiveEcommerceSupplier,
  useEcommerceSuppliers,
  useOfficeConfig,
  useUpdateEcommerceSupplier,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Input,
  PageHeader,
  QrewIcon,
  Select,
  Stack,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import type { EcommerceSupplierDto, EcommerceSupplierStatus } from "@/contracts";
import { buildConfiguredFieldColumns, OfficeQueryErrorAlert } from "../office-ui-helpers";
import { EcommercePageSkeleton } from "./ecommerce-ui";
import { RecordDetailsModal, SupplierFormModal } from "./modals/CustomerAndSupplierModals";

const CORE_SUPPLIER_KEYS = new Set([
  "name",
  "contactPerson",
  "email",
  "phone",
  "address",
  "website",
  "notes",
  "status",
]);

export function EcommerceSuppliersView({ officeId }: { officeId: string }) {
  const { showToast } = useUiFeedback();
  const [showArchived, setShowArchived] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EcommerceSupplierDto | null>(null);
  const [details, setDetails] = useState<EcommerceSupplierDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<EcommerceSupplierDto | null>(null);

  const configQuery = useOfficeConfig(officeId);
  const suppliersQuery = useEcommerceSuppliers(officeId, {
    lifecycleStatus: showArchived ? "archived" : "active",
    ...(statusFilter ? { status: statusFilter as EcommerceSupplierStatus } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    pageSize: 100,
  });
  const updateMutation = useUpdateEcommerceSupplier(officeId);
  const archiveMutation = useArchiveEcommerceSupplier(officeId);

  if (suppliersQuery.isPending) return <EcommercePageSkeleton />;
  const firstError = suppliersQuery.error ?? configQuery.error;
  if (firstError) {
    return (
      <Stack gap="4">
        <PageHeader title="Suppliers" />
        <OfficeQueryErrorAlert
          error={firstError}
          title="Could not load suppliers"
          onRetry={() => {
            void suppliersQuery.refetch();
            void configQuery.refetch();
          }}
        />
      </Stack>
    );
  }

  const suppliers = suppliersQuery.data?.items ?? [];
  const pageFields = configQuery.data?.pages.suppliers ?? [];

  const handleToggleStatus = async (s: EcommerceSupplierDto) => {
    const nextStatus: EcommerceSupplierStatus = s.status === "Active" ? "Inactive" : "Active";
    try {
      await updateMutation.mutateAsync({ supplierId: s.id, body: { status: nextStatus } });
      showToast(`${s.name} marked ${nextStatus}.`, "success");
    } catch {
      showToast("Could not update supplier status.", "danger");
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    const nextArchived = archiveTarget.lifecycleStatus !== "archived";
    try {
      await archiveMutation.mutateAsync({
        supplierId: archiveTarget.id,
        body: { archived: nextArchived },
      });
      showToast(
        nextArchived ? `${archiveTarget.name} archived.` : `${archiveTarget.name} restored.`,
        "success"
      );
      setArchiveTarget(null);
    } catch {
      showToast("Could not update supplier archive status.", "danger");
    }
  };

  const configuredCols = buildConfiguredFieldColumns<EcommerceSupplierDto>(
    pageFields.filter((f) => !CORE_SUPPLIER_KEYS.has(f.key)),
    (s) => s.fields
  );

  const columns: DataTableColumn<EcommerceSupplierDto>[] = [
    {
      key: "name",
      header: "Supplier",
      render: (s) => (
        <Button variant="ghost" size="sm" onClick={() => setDetails(s)}>
          {s.name}
        </Button>
      ),
    },
    { key: "contact", header: "Contact", render: (s) => s.contactPerson || "—" },
    { key: "email", header: "Email", render: (s) => s.email || "—" },
    { key: "phone", header: "Phone", render: (s) => s.phone || "—" },
    {
      key: "status",
      header: "Status",
      render: (s) => (
        <Badge variant={s.status === "Active" ? "success" : "neutral"}>{s.status}</Badge>
      ),
    },
    ...configuredCols,
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (s) => (
        <Stack direction="horizontal" gap="1" justify="end">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`View ${s.name}`}
            onClick={() => setDetails(s)}
          >
            <QrewIcon name="eye" size={15} />
          </Button>
          {s.lifecycleStatus === "active" ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Edit ${s.name}`}
                onClick={() => {
                  setEditing(s);
                  setFormOpen(true);
                }}
              >
                <QrewIcon name="edit" size={15} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Toggle status for ${s.name}`}
                onClick={() => void handleToggleStatus(s)}
              >
                <QrewIcon name="power" size={15} />
              </Button>
            </>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            aria-label={s.lifecycleStatus === "archived" ? `Restore ${s.name}` : `Archive ${s.name}`}
            onClick={() => setArchiveTarget(s)}
          >
            <QrewIcon
              name={s.lifecycleStatus === "archived" ? "refresh" : "archive"}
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
        title="Suppliers"
        actions={
          <Stack direction="horizontal" gap="2">
            <Button
              variant={showArchived ? "primary" : "secondary"}
              onClick={() => setShowArchived((v) => !v)}
            >
              <QrewIcon name="archive" size={15} />
              <span>{showArchived ? "Active suppliers" : "Archived"}</span>
            </Button>
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <QrewIcon name="plus" size={15} />
              <span>Add supplier</span>
            </Button>
          </Stack>
        }
      />

      <Toolbar>
        <Input
          placeholder="Search supplier name, contact, or email"
          aria-label="Search suppliers"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          aria-label="Filter by supplier status"
          value={statusFilter}
          options={[
            { value: "", label: "All statuses" },
            { value: "Active", label: "Active" },
            { value: "Inactive", label: "Inactive" },
          ]}
          onChange={(e) => setStatusFilter(e.target.value)}
        />
      </Toolbar>

      <DataTable
        columns={columns}
        rows={suppliers}
        rowKey={(s) => s.id}
        emptyTitle={showArchived ? "No archived suppliers" : "No suppliers yet"}
        emptyDescription="Add suppliers to track stock purchases and vendor contacts."
      />

      <SupplierFormModal
        key={editing?.id ?? (formOpen ? "new" : "closed")}
        open={formOpen}
        officeId={officeId}
        supplier={editing}
        pageFields={pageFields}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
      />

      <RecordDetailsModal
        open={Boolean(details)}
        title={details?.name ?? "Supplier details"}
        items={
          details
            ? [
                { label: "Contact person", value: details.contactPerson || "—" },
                { label: "Email", value: details.email || "—" },
                { label: "Phone", value: details.phone || "—" },
                { label: "Address", value: details.address || "—" },
                { label: "Website", value: details.website || "—" },
                { label: "Notes", value: details.notes || "—" },
                { label: "Status", value: details.status },
              ]
            : []
        }
        onClose={() => setDetails(null)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={archiveTarget?.lifecycleStatus === "archived" ? "Restore supplier" : "Archive supplier"}
        description={
          archiveTarget?.lifecycleStatus === "archived"
            ? `Restore ${archiveTarget?.name} to active suppliers?`
            : `Archive ${archiveTarget?.name}? Archived suppliers become read-only while preserving purchase history.`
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
