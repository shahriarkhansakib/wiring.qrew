"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { isApiError, useInvoices, useInvoiceTemplates, useOpsFiles } from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Input,
  PageHeader,
  Select,
  Stack,
  useServerTable,
  type DataTableColumn,
  type ServerTableSpec,
} from "@/components/ui";
import type { InvoiceListItemDto, ListInvoicesQuery } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import { routes } from "@/lib/routes";
import { useEffectiveLabels } from "@/lib/terms";
import { CreateInvoiceModal } from "./CreateInvoiceModal";
import { DraftTotal } from "./DraftTotal";
import { invoiceNumber, STATUS_LABELS, STATUS_VARIANTS } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";
import { useInvoiceAccess } from "./useInvoiceAccess";

const PAGE_SIZE = 20;

/** What `GET /invoices` sorts and filters by, per column. */
export const INVOICE_LIST: ServerTableSpec<ListInvoicesQuery> = {
  sort: { number: "number", issueDate: "issueDate", dueDate: "dueDate", totalMinor: "total" },
  filters: {
    kind: (fileId) => ({ fileId }),
    templateId: (templateId) => ({ templateId }),
    status: (status) => ({ status: status as InvoiceListItemDto["status"] }),
  },
};

interface OfficeInvoicesViewProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
}

export function OfficeInvoicesView({ tenantId, officeId, tenantSlug, officeSlug }: OfficeInvoicesViewProps) {
  const router = useRouter();
  const access = useInvoiceAccess(tenantId, officeId);
  const { moduleLabels } = useEffectiveLabels();
  const title = moduleLabels?.invoices?.nav ?? "Invoices";

  const list = useServerTable(INVOICE_LIST);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [creating, setCreating] = useState(false);

  const invoices = useInvoices(
    tenantId,
    officeId,
    {
      ...list.query,
      pageSize: PAGE_SIZE,
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    },
    { enabled: access.read },
  );
  // Names only: the list carries template ids.
  const canCreateAny = access.create || access.file.create;
  const templates = useInvoiceTemplates(canCreateAny || access.readTemplates ? tenantId : "", officeId);
  const files = useOpsFiles(tenantId, officeId, { pageSize: 100 }, { enabled: access.readFiles });
  const byId = (id: string, label: string | undefined) => (id && label ? { value: id, label } : null);
  const templateName = (id: string) => templates.data?.items.find((t) => t.id === id)?.name;
  /** Also lists the file a cell filters by when it is not among the newest files loaded here. */
  const fileOptions = (files.data?.items ?? []).map((f) => ({
    value: f.id,
    label: `${f.displayNumber} · ${f.title}`,
  }));
  const clickedFile = list.filters.kind;
  if (clickedFile && !fileOptions.some((option) => option.value === clickedFile.value)) {
    fileOptions.push(clickedFile);
  }

  const forbidden = !access.read || (isApiError(invoices.error) && invoices.error.status === 403);
  if (forbidden) {
    return (
      <Stack gap="4">
        <PageHeader title={title} />
        <Alert variant="danger" title="Access denied" description="You do not have permission to view invoices." />
      </Stack>
    );
  }

  const columns: DataTableColumn<InvoiceListItemDto>[] = [
    {
      key: "number",
      header: "Number",
      render: (row) => (
        <Link
          className={styles.mono}
          href={routes.officeInvoice(tenantSlug, officeSlug, row.id)}
          onClick={(e) => e.stopPropagation()}
        >
          {invoiceNumber(row)}
        </Link>
      ),
    },
    { key: "billedTo", header: "Recipient", render: (row) => row.billedTo ?? "—" },
    {
      key: "kind",
      header: "Kind",
      cellFilter: (row) =>
        row.kind === "file" && row.fileId
          ? { value: row.fileId, label: row.fileNumber ? `File ${row.fileNumber}` : "File" }
          : null,
      render: (row) =>
        row.kind === "file" ? (
          <Badge variant="info">{row.fileNumber ? `File ${row.fileNumber}` : "File"}</Badge>
        ) : (
          "General"
        ),
    },
    {
      key: "templateId",
      header: "Template",
      cellFilter: (row) => byId(row.templateId, templateName(row.templateId)),
      render: (row) => templateName(row.templateId) ?? "—",
    },
    { key: "issueDate", header: "Issue date", render: (row) => row.issueDate ?? "—" },
    { key: "dueDate", header: "Due date", render: (row) => row.dueDate ?? "—" },
    {
      key: "totalMinor",
      header: "Total",
      align: "right",
      render: (row) =>
        row.status === "draft" && row.totalMinor === 0 ? (
          <DraftTotal tenantId={tenantId} officeId={officeId} invoice={row} />
        ) : (
          <span className={styles.mono}>{formatMoney(row.totalMinor, row.currency)}</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      cellFilter: (row) => ({ value: row.status, label: STATUS_LABELS[row.status] }),
      render: (row) => <Badge variant={STATUS_VARIANTS[row.status]}>{STATUS_LABELS[row.status]}</Badge>,
    },
  ];

  const meta = invoices.data?.meta;

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title={title}
        actions={
          access.create ? (
            <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
              New invoice
            </Button>
          ) : null
        }
      />

      <div className={styles.toolbar}>
        <Select
          label="Status"
          value={list.filterValue("status")}
          options={[
            { value: "", label: "All" },
            { value: "draft", label: STATUS_LABELS.draft },
            { value: "issued", label: STATUS_LABELS.issued },
            { value: "void", label: STATUS_LABELS.void },
          ]}
          onChange={(e) => {
            const status = e.target.value as InvoiceListItemDto["status"] | "";
            list.setFilter("status", status ? { value: status, label: STATUS_LABELS[status] } : null);
          }}
        />
        {templates.data ? (
          <Select
            label="Template"
            value={list.filterValue("templateId")}
            options={[
              { value: "", label: "All" },
              ...templates.data.items.map((t) => ({ value: t.id, label: t.name })),
            ]}
            onChange={(e) =>
              list.setFilter("templateId", byId(e.target.value, templateName(e.target.value)))
            }
          />
        ) : null}
        {files.data ? (
          <Select
            label="File"
            value={list.filterValue("kind")}
            options={[
              { value: "", label: "All" },
              ...fileOptions,
            ]}
            onChange={(e) => {
              const file = files.data?.items.find((f) => f.id === e.target.value);
              list.setFilter("kind", byId(e.target.value, file && `File ${file.displayNumber}`));
            }}
          />
        ) : null}
        <Input
          type="date"
          label="Issued from"
          value={from}
          max={to || undefined}
          onChange={(e) => {
            setFrom(e.target.value);
            list.setPage(1);
          }}
        />
        <Input
          type="date"
          label="Issued to"
          value={to}
          min={from || undefined}
          onChange={(e) => {
            setTo(e.target.value);
            list.setPage(1);
          }}
        />
      </div>

      <DataTable
        ariaLabel={title}
        enableToolbar
        server={list.server}
        totalItems={meta?.totalItems}
        onResetFilters={() => {
          setFrom("");
          setTo("");
        }}
        searchPlaceholder="Search number or recipient"
        columns={columns}
        rows={invoices.data?.items ?? []}
        rowKey={(row) => row.id}
        isLoading={invoices.isPending}
        onRowClick={(row) => router.push(routes.officeInvoice(tenantSlug, officeSlug, row.id))}
        emptyTitle="No invoices"
        emptyDescription="Created invoices appear here."
        hasOtherFilters={Boolean(from || to)}
        error={
          invoices.error ? (
            <Alert
              variant="danger"
              title="Could not load invoices"
              description={invoices.error.message}
              action={
                <Button size="sm" variant="secondary" onClick={() => void invoices.refetch()}>
                  Retry
                </Button>
              }
            />
          ) : undefined
        }
      />

      {meta && meta.totalPages > 1 ? (
        <div className={styles.pagination}>
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.totalItems} invoices)
          </span>
          <Button size="sm" variant="secondary" disabled={list.page <= 1} onClick={() => list.setPage(list.page - 1)}>
            Previous
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={list.page >= meta.totalPages}
            onClick={() => list.setPage(list.page + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}

      {creating ? (
        <CreateInvoiceModal
          tenantId={tenantId}
          officeId={officeId}
          tenantSlug={tenantSlug}
          officeSlug={officeSlug}
          clientsEnabled={access.clients}
          canOpenBuilder={access.readTemplates}
          onClose={() => setCreating(false)}
        />
      ) : null}
    </Stack>
  );
}
