"use client";

import Link from "next/link";
import React, { useEffect, useState } from "react";
import {
  isApiError,
  useInvoice,
  useInvoiceTemplateChoices,
  useMyOffices,
  useTenantWorkspaceOffices,
} from "@/api";
import { whenDocumentSaved } from "@/components/invoice-document/useDocumentAutosave";
import { InvoicePaper, type InvoicePaperMeta } from "@/components/invoice-paper";
import { Alert, Badge, Button, EmptyState, PageHeader, Skeleton, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { invoiceNumber, STATUS_LABELS, STATUS_VARIANTS } from "./invoice-helpers";
import { InvoiceDraftEditor } from "./InvoiceDraftEditor";
import styles from "./OfficeInvoices.module.css";
import { useInvoiceAccess } from "./useInvoiceAccess";

interface InvoiceDetailViewProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly invoiceId: string;
}

export function InvoiceDetailView({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  invoiceId,
}: InvoiceDetailViewProps) {
  const access = useInvoiceAccess(tenantId, officeId);
  const query = useInvoice(tenantId, officeId, invoiceId, { enabled: access.read });
  const mine = useMyOffices(tenantId);
  const myOffice = mine.data?.find((o) => o.id === officeId);
  // Someone who is not assigned here (the organization's admin) reads the name from the full list.
  const all = useTenantWorkspaceOffices(mine.data && !myOffice ? tenantId : "");
  const officeName = (myOffice ?? all.data?.find((o) => o.id === officeId))?.name ?? "";
  const templates = useInvoiceTemplateChoices(tenantId, officeId, { enabled: access.create });
  const [revision, setRevision] = useState(0);
  // The editor is seeded only from a fetch made after any just-left editor finished saving.
  const [freshId, setFreshId] = useState<string | null>(null);
  const { refetch } = query;
  useEffect(() => {
    if (!access.read) return;
    let current = true;
    void whenDocumentSaved(invoiceId)
      .then(() => refetch())
      .then((result) => {
        if (current && result.isSuccess) setFreshId(invoiceId);
      });
    return () => {
      current = false;
    };
  }, [access.read, invoiceId, refetch]);
  const reload = () =>
    refetch().then((result) => {
      if (!result.isSuccess) return false;
      setFreshId(invoiceId);
      setRevision((r) => r + 1);
      return true;
    });

  const back = <Link href={routes.office(tenantSlug as TenantSlug, officeSlug as OfficeSlug, "invoices")}>Back to the list</Link>;
  const error = query.error;
  const status = isApiError(error) ? error.status : null;

  if (!access.read || status === 403) {
    return <Alert variant="danger" title="Access denied" description="You do not have permission to view this invoice." />;
  }
  if (query.isLoading || (freshId !== invoiceId && !error)) return <Skeleton height="320px" />;
  // An id that is not a UUIDv7 answers 422; to the person it is the same "no such invoice".
  if (status === 404 || status === 422) {
    return <EmptyState icon="invoice" title="Invoice not found" description="It may not exist in this list." action={back} />;
  }
  const invoice = query.data;
  if (!invoice || freshId !== invoiceId) {
    return (
      <Alert
        variant="danger"
        title="Could not load this invoice"
        description={error?.message}
        action={
          <Button size="sm" variant="secondary" onClick={() => void reload()}>
            Retry
          </Button>
        }
      />
    );
  }

  const paperMeta: InvoicePaperMeta = {
    officeName,
    templateName: templates.data?.items.find((t) => t.id === invoice.templateId)?.name ?? "",
    invoiceNumber: invoiceNumber(invoice),
    status: invoice.status,
    revision: invoice.revisionNo,
    voidReason: invoice.voidReason,
  };

  return (
    <Stack gap="4" className={styles.page}>
      <PageHeader
        title={invoiceNumber(invoice)}
        description={invoice.billedTo ?? "No recipient yet"}
        actions={
          <>
            <Badge variant={STATUS_VARIANTS[invoice.status]}>{STATUS_LABELS[invoice.status]}</Badge>
            {back}
          </>
        }
      />
      {invoice.status === "draft" && access.update ? (
        <InvoiceDraftEditor
          key={`${invoice.id}-${revision}`}
          tenantId={tenantId}
          officeId={officeId}
          invoice={invoice}
          access={access}
          paperMeta={paperMeta}
          onReload={reload}
        />
      ) : invoice.computed ? (
        <InvoicePaper invoice={invoice.computed} meta={paperMeta} />
      ) : (
        <Alert variant="warning" title="This invoice has formula errors and cannot be shown yet" />
      )}
    </Stack>
  );
}
