"use client";

import React, { useMemo, useState } from "react";
import {
  useArchiveCommerceCustomer,
  useCommerceCustomers,
  useCommerceFieldDefinitions,
  useCommerceOfficeSettings,
} from "@/api";
import { Can, useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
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
import type { CatalogStatus, CustomerDto } from "@/contracts";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import { areFieldDefinitionsUnavailable } from "./commerce-field-definitions-helpers";
import {
  formatCustomerCustomFieldValue,
  getCustomerActionAccess,
} from "./commerce-customers-helpers";
import { mapCommerceApiErrors } from "./commerce-products-helpers";
import { CustomerDetailDrawer } from "./CustomerDetailDrawer";
import { CustomFieldsUnavailable } from "./CustomFieldsUnavailable";
import { EcommercePageSkeleton } from "./ecommerce-ui";
import { CustomerEditorModal } from "./modals/CustomerEditorModal";
import { useModuleLabel, useTerms } from "@/lib/terms";

const PAGE_SIZE = 20;

export function EcommerceCustomersView({
  tenantId,
  officeId,
}: {
  readonly tenantId: string;
  readonly officeId: string;
}) {
  const terms = useTerms();
  const clientsLabel = useModuleLabel("clients");
  const singularLower = clientsLabel.singular.toLowerCase();
  const pluralLower = clientsLabel.plural.toLowerCase();
  const { showToast } = useUiFeedback();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  const canUpdatePerm = useCan("office.client.update", officeScope).allowed;
  const canArchivePerm = useCan("office.client.archive", officeScope).allowed;

  const [status, setStatus] = useState<CatalogStatus>("active");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerDto | null>(null);
  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CustomerDto | null>(null);

  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const fieldsQuery = useCommerceFieldDefinitions(tenantId, officeId, "customer");
  const customersQuery = useCommerceCustomers(tenantId, officeId, {
    page,
    pageSize: PAGE_SIZE,
    status,
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const archiveMutation = useArchiveCommerceCustomer(tenantId, officeId);

  const customerFields = useMemo(() => fieldsQuery.data ?? [], [fieldsQuery.data]);
  const tableFieldDefs = useMemo(
    () =>
      customerFields
        .filter((d) => d.retiredAt === null)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .slice(0, 2),
    [customerFields]
  );

  if (customersQuery.isPending) return <EcommercePageSkeleton />;

  if (customersQuery.error) {
    return (
      <Stack gap="4">
        <PageHeader title={clientsLabel.nav} />
        <OfficeQueryErrorAlert
          error={customersQuery.error}
          title={`Could not load ${pluralLower}`}
          onRetry={() => void customersQuery.refetch()}
        />
      </Stack>
    );
  }

  const fieldsUnavailable = areFieldDefinitionsUnavailable(fieldsQuery);
  const customers = customersQuery.data?.items ?? [];
  const meta = customersQuery.data?.meta ?? {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: customers.length,
    totalPages: 1,
  };
  const currency = settingsQuery.data?.currency ?? null;

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    try {
      await archiveMutation.mutateAsync(archiveTarget.id);
      showToast(`${archiveTarget.name} archived.`, "success");
      setArchiveTarget(null);
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, `Could not archive ${singularLower}.`, {
        renderedFields: [],
      });
      if (mapped.isUnauthorized) return;
      showToast(mapped.formError ?? `Could not archive ${singularLower}.`, "danger");
    }
  }

  const customColumns: DataTableColumn<CustomerDto>[] = tableFieldDefs.map((def) => ({
    key: `field_${def.key}`,
    header: def.label,
    render: (c) => formatCustomerCustomFieldValue(c.fields[def.key], def),
  }));

  const columns: DataTableColumn<CustomerDto>[] = [
    {
      key: "name",
      header: clientsLabel.singular,
      render: (c) => (
        <Button variant="ghost" size="sm" onClick={() => setDetailCustomerId(c.id)}>
          {c.name}
        </Button>
      ),
    },
    { key: "phone", header: "Phone", render: (c) => c.phone ?? "—" },
    { key: "email", header: "Email", render: (c) => c.email ?? "—" },
    ...customColumns,
    {
      key: "status",
      header: "Status",
      render: (c) => (
        <Badge variant={c.status === "active" ? "success" : "neutral"}>{c.status}</Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (c) => {
        const access = getCustomerActionAccess({
          status: c.status,
          canUpdatePerm,
          canArchivePerm,
        });
        return (
          <Stack direction="horizontal" gap="1" justify="end">
            <Button
              variant="ghost"
              size="sm"
              aria-label={`View ${c.name}`}
              onClick={() => setDetailCustomerId(c.id)}
            >
              <QrewIcon name="eye" size={15} />
            </Button>
            {access.canEdit ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Edit ${c.name}`}
                onClick={() => {
                  setEditing(c);
                  setEditorOpen(true);
                }}
              >
                <QrewIcon name="edit" size={15} />
              </Button>
            ) : null}
            {access.canArchive ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Archive ${c.name}`}
                onClick={() => setArchiveTarget(c)}
              >
                <QrewIcon name="archive" size={15} />
              </Button>
            ) : null}
          </Stack>
        );
      },
    },
  ];

  return (
    <Stack gap="4">
      <PageHeader
        title={clientsLabel.nav}
        description={`Manage ${terms.office} ${singularLower} profiles, contact numbers, and custom attributes.`}
        actions={
          <Can permission="office.client.create" scope={officeScope}>
            <Button
              onClick={() => {
                setEditing(null);
                setEditorOpen(true);
              }}
              data-testid="add-customer-btn"
            >
              <QrewIcon name="plus" size={15} />
              <span>{`Add ${singularLower}`}</span>
            </Button>
          </Can>
        }
      />

      {settingsQuery.isError ? (
        <Alert
          variant="warning"
          title={`${terms.Office} currency unavailable`}
          description={`Could not load ${terms.office} currency settings. ${clientsLabel.singular} totals will use order currency or neutral formatting.`}
          action={
            <Button size="sm" variant="secondary" onClick={() => void settingsQuery.refetch()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {fieldsUnavailable ? (
        <CustomFieldsUnavailable onRetry={() => void fieldsQuery.refetch()} />
      ) : null}

      <Toolbar>
        <Input
          placeholder="Search name, phone, or email"
          aria-label={`Search ${pluralLower}`}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          aria-label="Filter by status"
          value={status}
          options={[
            { value: "active", label: "Active" },
            { value: "archived", label: "Archived" },
          ]}
          onChange={(e) => {
            setStatus(e.target.value as CatalogStatus);
            setPage(1);
          }}
        />
      </Toolbar>

      <DataTable
        columns={columns}
        rows={customers}
        rowKey={(c) => c.id}
        emptyTitle={status === "archived" ? `No archived ${pluralLower}` : `No ${pluralLower} yet`}
        emptyDescription={
          status === "archived"
            ? `Archived ${pluralLower} remain readable for past orders.`
            : `Add ${pluralLower} to track orders and contact records.`
        }
      />

      {meta.totalPages > 1 ? (
        <Stack direction="horizontal" justify="between" align="center">
          <span>
            {`Page ${meta.page} of ${meta.totalPages} (${meta.totalItems} ${pluralLower})`}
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

      <CustomerEditorModal
        key={editing?.id ?? (editorOpen ? "new" : "closed")}
        open={editorOpen}
        tenantId={tenantId}
        officeId={officeId}
        customer={editing}
        customerFields={customerFields}
        customerFieldsUnavailable={fieldsUnavailable}
        onClose={() => {
          setEditorOpen(false);
          setEditing(null);
        }}
      />

      <CustomerDetailDrawer
        open={Boolean(detailCustomerId)}
        tenantId={tenantId}
        officeId={officeId}
        customerId={detailCustomerId}
        currency={currency}
        customerFields={customerFields}
        customerFieldsUnavailable={fieldsUnavailable}
        onClose={() => setDetailCustomerId(null)}
        onEdit={(customer) => {
          setEditing(customer);
          setEditorOpen(true);
        }}
        onArchive={(customer) => setArchiveTarget(customer)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={`Archive ${singularLower}`}
        description={`Archive ${archiveTarget?.name ?? ""}? Archived ${pluralLower} cannot be edited or picked for new orders while preserving order history.`}
        confirmLabel="Archive"
        variant="danger"
        loading={archiveMutation.isPending}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchive()}
      />
    </Stack>
  );
}
