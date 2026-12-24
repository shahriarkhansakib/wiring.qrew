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
  EmptyState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Stack,
  type DataTableColumn,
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

const SORTS = [
  { value: "created", label: "Created" },
  { value: "number", label: "Number" },
  { value: "issueDate", label: "Issue date" },
  { value: "dueDate", label: "Due date" },
  { value: "total", label: "Total" },
];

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

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"" | NonNullable<ListInvoicesQuery["status"]>>("");
  const [sort, setSort] = useState<ListInvoicesQuery["sort"]>("created");
  const [order, setOrder] = useState<ListInvoicesQuery["order"]>("desc");
  const [page, setPage] = useState(1);
  const [templateId, setTemplateId] = useState("");
  const [fileId, setFileId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [creating, setCreating] = useState(false);

  const invoices = useInvoices(
    tenantId,
    officeId,
    {
      page,
      pageSize: PAGE_SIZE,
      sort,
      order,
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(status ? { status } : {}),
      ...(templateId ? { templateId } : {}),
      ...(fileId ? { fileId } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    },
    { enabled: access.read },
  );
  // Names only: the list carries template ids.
  const canCreateAny = access.create || access.file.create;
  const templates = useInvoiceTemplates(canCreateAny || access.readTemplates ? tenantId : "", officeId);
  const files = useOpsFiles(tenantId, officeId, { pageSize: 100 }, { enabled: access.readFiles });
  const templateName = (id: string) => templates.data?.items.find((t) => t.id === id)?.name ?? "—";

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
      render: (row) =>
        row.kind === "file" ? (
          <Badge variant="info">{row.fileNumber ? `File ${row.fileNumber}` : "File"}</Badge>
        ) : (
          "General"
        ),
    },
    { key: "templateId", header: "Template", render: (row) => templateName(row.templateId) },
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
      render: (row) => <Badge variant={STATUS_VARIANTS[row.status]}>{STATUS_LABELS[row.status]}</Badge>,
    },
  ];

  const meta = invoices.data?.meta;
  const filtered = Boolean(search.trim() || status || templateId || fileId || from || to);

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
        <Input
          label="Search"
          value={search}
          maxLength={100}
          placeholder="Number or recipient"
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Status"
          value={status}
          options={[
            { value: "", label: "All" },
            { value: "draft", label: STATUS_LABELS.draft },
            { value: "issued", label: STATUS_LABELS.issued },
            { value: "void", label: STATUS_LABELS.void },
          ]}
          onChange={(e) => {
            setStatus(e.target.value as typeof status);
            setPage(1);
          }}
        />
        {templates.data ? (
          <Select
            label="Template"
            value={templateId}
            options={[
              { value: "", label: "All" },
              ...templates.data.items.map((t) => ({ value: t.id, label: t.name })),
            ]}
            onChange={(e) => {
              setTemplateId(e.target.value);
              setPage(1);
            }}
          />
        ) : null}
        {files.data ? (
          <Select
            label="File"
            value={fileId}
            options={[
              { value: "", label: "All" },
              ...files.data.items.map((f) => ({ value: f.id, label: `${f.displayNumber} · ${f.title}` })),
            ]}
            onChange={(e) => {
              setFileId(e.target.value);
              setPage(1);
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
            setPage(1);
          }}
        />
        <Input
          type="date"
          label="Issued to"
          value={to}
          min={from || undefined}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Sort by"
          value={sort}
          options={SORTS}
          onChange={(e) => {
            setSort(e.target.value as ListInvoicesQuery["sort"]);
            setPage(1);
          }}
        />
        <Select
          label="Order"
          value={order}
          options={[
            { value: "desc", label: "Descending" },
            { value: "asc", label: "Ascending" },
          ]}
          onChange={(e) => {
            setOrder(e.target.value === "asc" ? "asc" : "desc");
            setPage(1);
          }}
        />
      </div>

      {invoices.isLoading ? (
        <Skeleton height="220px" />
      ) : invoices.error ? (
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
      ) : !invoices.data || invoices.data.items.length === 0 ? (
        <EmptyState
          icon="invoice"
          title="No invoices"
          description={filtered ? "No invoice matches these filters." : "Created invoices appear here."}
        />
      ) : (
        <div className={styles.tableWrap}>
          <DataTable
            columns={columns}
            rows={invoices.data.items}
            rowKey={(row) => row.id}
            onRowClick={(row) => router.push(routes.officeInvoice(tenantSlug, officeSlug, row.id))}
            ariaLabel={title}
          />
        </div>
      )}

      {meta && meta.totalPages > 1 ? (
        <div className={styles.pagination}>
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.totalItems} invoices)
          </span>
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={page >= meta.totalPages}
            onClick={() => setPage(page + 1)}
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
