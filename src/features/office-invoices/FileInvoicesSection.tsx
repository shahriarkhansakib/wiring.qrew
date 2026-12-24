"use client";

import Link from "next/link";
import React, { useState } from "react";
import { useInvoices } from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  EmptyState,
  Section,
  Skeleton,
  Stack,
  type DataTableColumn,
} from "@/components/ui";
import type { InvoiceListItemDto } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import { routes } from "@/lib/routes";
import { useEffectiveLabels } from "@/lib/terms";
import { CreateFileInvoiceModal, type InvoicedFile } from "./CreateFileInvoiceModal";
import { invoiceNumber, STATUS_LABELS, STATUS_VARIANTS } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";
import { useInvoiceAccess } from "./useInvoiceAccess";

const PAGE_SIZE = 20;

interface FileInvoicesSectionProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly file: InvoicedFile & { readonly lifecycle: string; readonly archivedAt: string | null };
}

/** The file page's invoices, and "Create invoice" for someone who may bill a file. */
export function FileInvoicesSection({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  file,
}: FileInvoicesSectionProps) {
  const access = useInvoiceAccess(tenantId, officeId);
  const { moduleLabels } = useEffectiveLabels();
  const title = moduleLabels?.invoices?.nav ?? "Invoices";
  const [creating, setCreating] = useState(false);
  const [page, setPage] = useState(1);
  const invoices = useInvoices(
    tenantId,
    officeId,
    { fileId: file.id, page, pageSize: PAGE_SIZE },
    { enabled: access.read },
  );
  // A completed file can still be billed; a cancelled or archived one cannot.
  const canCreate =
    access.file.create && file.lifecycle !== "cancelled" && file.archivedAt === null;

  if (!access.read && !canCreate) return null;

  const columns: DataTableColumn<InvoiceListItemDto>[] = [
    {
      key: "number",
      header: "Number",
      render: (row) => (
        <Link className={styles.mono} href={routes.officeInvoice(tenantSlug, officeSlug, row.id)}>
          {invoiceNumber(row)}
        </Link>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <Badge variant={STATUS_VARIANTS[row.status]}>{STATUS_LABELS[row.status]}</Badge>,
    },
    {
      key: "totalMinor",
      header: "Total",
      align: "right",
      render: (row) => <span className={styles.mono}>{formatMoney(row.totalMinor, row.currency)}</span>,
    },
  ];
  const meta = invoices.data?.meta;

  return (
    <Section
      title={title}
      actions={
        canCreate ? (
          <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
            Create invoice
          </Button>
        ) : undefined
      }
    >
      {!access.read ? null : invoices.isLoading ? (
        <Skeleton height="96px" />
      ) : invoices.error ? (
        <Alert
          variant="warning"
          title="Could not load invoices"
          description={invoices.error.message}
          action={
            <Button size="sm" variant="secondary" onClick={() => void invoices.refetch()}>
              Retry
            </Button>
          }
        />
      ) : !invoices.data || invoices.data.items.length === 0 ? (
        <EmptyState icon="invoice" title="No invoices yet" description="Invoices made for this record appear here." />
      ) : (
        <Stack gap="3">
          <div className={styles.tableWrap}>
            <DataTable columns={columns} rows={invoices.data.items} rowKey={(row) => row.id} ariaLabel={title} />
          </div>
          {meta && meta.totalPages > 1 ? (
            <div className={styles.pagination}>
              <span>
                Page {meta.page} of {meta.totalPages}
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
        </Stack>
      )}

      {creating ? (
        <CreateFileInvoiceModal
          tenantId={tenantId}
          officeId={officeId}
          tenantSlug={tenantSlug}
          officeSlug={officeSlug}
          file={file}
          clientsEnabled={access.clients}
          canOpenBuilder={access.readTemplates}
          onClose={() => setCreating(false)}
        />
      ) : null}
    </Section>
  );
}
